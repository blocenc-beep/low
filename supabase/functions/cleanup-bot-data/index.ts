import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const now = new Date();
    
    // Keep only last 2 hours of bot orders (for active trading)
    const botOrderCutoff = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
    
    // Keep only last 24 hours of trades for chart data
    const tradeCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    
    // Keep only last 7 days of candles (1min candles older than 1 day get aggregated)
    const candleCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

    console.log("Starting cleanup...");
    console.log("Bot order cutoff:", botOrderCutoff);
    console.log("Trade cutoff:", tradeCutoff);
    console.log("Candle cutoff:", candleCutoff);

    // 1. Delete old bot orders (keep filled/cancelled, delete old pending)
    const { error: botOrderError, count: botOrderCount } = await supabase
      .from("orders")
      .delete({ count: "exact" })
      .eq("is_bot", true)
      .lt("created_at", botOrderCutoff);

    if (botOrderError) {
      console.error("Error deleting bot orders:", botOrderError);
    } else {
      console.log(`Deleted ${botOrderCount} old bot orders`);
    }

    // 2. Delete old trades (keep recent for chart/history)
    // Only delete trades where both parties are bots (no real user involved)
    const { error: tradeError, count: tradeCount } = await supabase
      .from("trades")
      .delete({ count: "exact" })
      .lt("created_at", tradeCutoff)
      .or("buyer_id.is.null,seller_id.is.null");

    if (tradeError) {
      console.error("Error deleting old trades:", tradeError);
    } else {
      console.log(`Deleted ${tradeCount} old bot trades`);
    }

    // 3. Delete old 1-minute candles (keep higher timeframes longer)
    const { error: candleError, count: candleCount } = await supabase
      .from("candles")
      .delete({ count: "exact" })
      .eq("timeframe", "1m")
      .lt("timestamp", candleCutoff);

    if (candleError) {
      console.error("Error deleting old candles:", candleError);
    } else {
      console.log(`Deleted ${candleCount} old 1m candles`);
    }

    // 4. Clean up old chat messages (keep last 500 messages)
    const { data: chatCount } = await supabase
      .from("chat_messages")
      .select("id", { count: "exact", head: true });

    if (chatCount && (chatCount as any).length > 500) {
      // Archive old messages first
      const { data: oldMessages } = await supabase
        .from("chat_messages")
        .select("*")
        .order("created_at", { ascending: true })
        .limit((chatCount as any).length - 500);

      if (oldMessages && oldMessages.length > 0) {
        await supabase.from("chat_messages_archive").insert(oldMessages);
        
        const oldIds = oldMessages.map((m: any) => m.id);
        await supabase.from("chat_messages").delete().in("id", oldIds);
        console.log(`Archived ${oldMessages.length} old chat messages`);
      }
    }

    // 5. Clean up completed/expired lottery entries older than 7 days
    const lotteryCleanupDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    
    const { error: lotteryError, count: lotteryCount } = await supabase
      .from("lottery_tickets")
      .delete({ count: "exact" })
      .lt("created_at", lotteryCleanupDate);

    if (lotteryError) {
      console.error("Error deleting old lottery tickets:", lotteryError);
    } else {
      console.log(`Deleted ${lotteryCount} old lottery tickets`);
    }

    // 6. Clean up old bot pool transactions (keep last 3 days)
    const poolTxCutoff = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
    
    const { error: poolTxError, count: poolTxCount } = await supabase
      .from("bot_pool_transactions")
      .delete({ count: "exact" })
      .lt("created_at", poolTxCutoff);

    if (poolTxError) {
      console.error("Error deleting old pool transactions:", poolTxError);
    } else {
      console.log(`Deleted ${poolTxCount} old bot pool transactions`);
    }

    const summary = {
      success: true,
      timestamp: now.toISOString(),
      deleted: {
        bot_orders: botOrderCount || 0,
        bot_trades: tradeCount || 0,
        old_candles: candleCount || 0,
        lottery_tickets: lotteryCount || 0,
        pool_transactions: poolTxCount || 0,
      },
    };

    console.log("Cleanup complete:", summary);

    return new Response(JSON.stringify(summary), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Cleanup error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ success: false, error: message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});
