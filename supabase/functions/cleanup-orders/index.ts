import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[Cleanup] Starting aggressive cleanup...');

    // 1. Delete ALL filled/cancelled orders immediately (no time limit)
    const { data: deletedOrders, error: deleteError } = await supabaseClient
      .from('orders')
      .delete()
      .in('status', ['filled', 'cancelled'])
      .select('id');

    if (deleteError) {
      console.error('Error deleting completed orders:', deleteError);
    } else {
      console.log(`[Cleanup] Deleted ${deletedOrders?.length || 0} completed orders`);
    }

    // 2. For each token, keep only last 150 open orders per side
    const { data: tokens } = await supabaseClient.from('tokens').select('id');
    
    if (tokens) {
      for (const token of tokens) {
        // Cleanup excess buy orders
        const { data: buyOrders } = await supabaseClient
          .from('orders')
          .select('id')
          .eq('token_id', token.id)
          .eq('side', 'buy')
          .eq('status', 'open')
          .order('created_at', { ascending: false });

        if (buyOrders && buyOrders.length > 150) {
          const idsToDelete = buyOrders.slice(150).map(o => o.id);
          await supabaseClient.from('orders').delete().in('id', idsToDelete);
          console.log(`[Cleanup] Deleted ${idsToDelete.length} excess buy orders for token ${token.id}`);
        }

        // Cleanup excess sell orders
        const { data: sellOrders } = await supabaseClient
          .from('orders')
          .select('id')
          .eq('token_id', token.id)
          .eq('side', 'sell')
          .eq('status', 'open')
          .order('created_at', { ascending: false });

        if (sellOrders && sellOrders.length > 150) {
          const idsToDelete = sellOrders.slice(150).map(o => o.id);
          await supabaseClient.from('orders').delete().in('id', idsToDelete);
          console.log(`[Cleanup] Deleted ${idsToDelete.length} excess sell orders for token ${token.id}`);
        }

        // 3. Cleanup old trades - keep only last 300 per token
        const { data: trades } = await supabaseClient
          .from('trades')
          .select('id')
          .eq('token_id', token.id)
          .order('created_at', { ascending: false });

        if (trades && trades.length > 300) {
          const tradeIdsToDelete = trades.slice(300).map(t => t.id);
          await supabaseClient.from('trades').delete().in('id', tradeIdsToDelete);
          console.log(`[Cleanup] Deleted ${tradeIdsToDelete.length} old trades for token ${token.id}`);
        }
      }
    }

    // 4. Cleanup old candles (keep last 2000 per token per timeframe)
    const timeframes = ['1m', '5m', '15m', '1h', '4h', '1D'];
    if (tokens) {
      for (const token of tokens) {
        for (const tf of timeframes) {
          const { data: candles } = await supabaseClient
            .from('candles')
            .select('id')
            .eq('token_id', token.id)
            .eq('timeframe', tf)
            .order('timestamp', { ascending: false });

          if (candles && candles.length > 2000) {
            const idsToDelete = candles.slice(2000).map(c => c.id);
            await supabaseClient.from('candles').delete().in('id', idsToDelete);
          }
        }
      }
    }

    console.log('[Cleanup] Completed successfully');

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error cleaning orders:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
