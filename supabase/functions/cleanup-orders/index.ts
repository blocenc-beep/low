import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/**
 * CLEANUP ORDERS
 * 
 * Auto-cleanup function to delete:
 * 1. All filled/cancelled orders (immediately)
 * 2. Old bot orders (keep only recent ones)
 * 3. Old trades (keep only last 300 per token)
 * 4. Old candles (keep only last 500 per timeframe)
 * 
 * Run via pg_cron every hour to keep database size minimal.
 */
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[Cleanup] Starting aggressive cleanup...');
    
    let deletedOrdersCount = 0;
    let deletedTradesCount = 0;
    let deletedCandlesCount = 0;

    // 1. Delete ALL filled/cancelled orders immediately
    const { data: deletedOrders, error: deleteError } = await supabase
      .from('orders')
      .delete()
      .in('status', ['filled', 'cancelled'])
      .select('id');

    if (!deleteError && deletedOrders) {
      deletedOrdersCount += deletedOrders.length;
      console.log(`[Cleanup] Deleted ${deletedOrders.length} filled/cancelled orders`);
    }

    // 2. Delete old bot orders (older than 10 minutes)
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: oldBotOrders } = await supabase
      .from('orders')
      .delete()
      .eq('is_bot', true)
      .lt('created_at', tenMinutesAgo)
      .select('id');
    
    if (oldBotOrders) {
      deletedOrdersCount += oldBotOrders.length;
      console.log(`[Cleanup] Deleted ${oldBotOrders.length} old bot orders`);
    }

    // 3. For each token, keep only last 100 open orders per side
    const { data: tokens } = await supabase.from('tokens').select('id');
    
    if (tokens) {
      for (const token of tokens) {
        // Cleanup excess buy orders
        const { data: buyOrders } = await supabase
          .from('orders')
          .select('id')
          .eq('token_id', token.id)
          .eq('side', 'buy')
          .in('status', ['open', 'partial'])
          .order('created_at', { ascending: false });

        if (buyOrders && buyOrders.length > 100) {
          const idsToDelete = buyOrders.slice(100).map(o => o.id);
          await supabase.from('orders').delete().in('id', idsToDelete);
          deletedOrdersCount += idsToDelete.length;
        }

        // Cleanup excess sell orders
        const { data: sellOrders } = await supabase
          .from('orders')
          .select('id')
          .eq('token_id', token.id)
          .eq('side', 'sell')
          .in('status', ['open', 'partial'])
          .order('created_at', { ascending: false });

        if (sellOrders && sellOrders.length > 100) {
          const idsToDelete = sellOrders.slice(100).map(o => o.id);
          await supabase.from('orders').delete().in('id', idsToDelete);
          deletedOrdersCount += idsToDelete.length;
        }

        // 4. Cleanup old trades - keep only last 300 per token
        const { data: trades } = await supabase
          .from('trades')
          .select('id')
          .eq('token_id', token.id)
          .order('id', { ascending: false });

        if (trades && trades.length > 300) {
          const tradeIdsToDelete = trades.slice(300).map(t => t.id);
          await supabase.from('trades').delete().in('id', tradeIdsToDelete);
          deletedTradesCount += tradeIdsToDelete.length;
        }

        // 5. Cleanup old candles (keep last 500 per token per timeframe)
        const timeframes = ['1m', '5m', '15m', '1h', '4h', '1D'];
        for (const tf of timeframes) {
          const { data: candles } = await supabase
            .from('candles')
            .select('id')
            .eq('token_id', token.id)
            .eq('timeframe', tf)
            .order('timestamp', { ascending: false });

          if (candles && candles.length > 500) {
            const idsToDelete = candles.slice(500).map(c => c.id);
            await supabase.from('candles').delete().in('id', idsToDelete);
            deletedCandlesCount += idsToDelete.length;
          }
        }
      }
    }

    console.log(`[Cleanup] Complete - Orders: ${deletedOrdersCount}, Trades: ${deletedTradesCount}, Candles: ${deletedCandlesCount}`);

    return new Response(JSON.stringify({ 
      success: true,
      deleted_orders: deletedOrdersCount,
      deleted_trades: deletedTradesCount,
      deleted_candles: deletedCandlesCount,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Cleanup] Error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
