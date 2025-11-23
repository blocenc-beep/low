import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const getTimeframeTimestamp = (date: Date, timeframe: string): string => {
  let timestamp = new Date(date);
  
  switch (timeframe) {
    case '1m':
      timestamp = new Date(Math.floor(date.getTime() / 60000) * 60000);
      break;
    case '5m':
      timestamp = new Date(Math.floor(date.getTime() / 300000) * 300000);
      break;
    case '15m':
      timestamp = new Date(Math.floor(date.getTime() / 900000) * 900000);
      break;
    case '1h':
      timestamp = new Date(Math.floor(date.getTime() / 3600000) * 3600000);
      break;
    case '4h':
      timestamp = new Date(Math.floor(date.getTime() / 14400000) * 14400000);
      break;
    case '1D':
      timestamp = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      break;
  }
  
  return timestamp.toISOString();
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  
  console.log('Candle generator started at:', new Date().toISOString());

  try {
    const { data: tokens } = await supabaseClient.from('tokens').select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ error: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    const timeframes = ['1m', '5m', '15m', '1h', '4h', '1D'];
    
    for (const token of tokens) {
      for (const timeframe of timeframes) {
        // IMMORTAL CANDLE HEARTBEAT: Always ensure current candle exists
        const now = new Date();
        const currentTimestamp = getTimeframeTimestamp(now, timeframe);
        
        console.log(`Processing ${token.symbol} ${timeframe} - current timestamp: ${currentTimestamp}`);
        
        // Get recent trades for this timeframe period
        const timeframeStart = new Date(currentTimestamp);
        const { data: recentTrades } = await supabaseClient
          .from('trades')
          .select('price, amount, created_at')
          .eq('token_id', token.id)
          .gte('created_at', timeframeStart.toISOString())
          .order('created_at', { ascending: true });

        const currentPrice = parseFloat(String(token.current_price));
        
        if (recentTrades && recentTrades.length > 0) {
          // Calculate OHLCV from real trades
          const prices = recentTrades.map(t => parseFloat(String(t.price)));
          const volumes = recentTrades.map(t => parseFloat(String(t.amount)) * parseFloat(String(t.price)));
          
          await supabaseClient.from('candles').upsert({
            token_id: token.id,
            timeframe,
            timestamp: currentTimestamp,
            open_price: prices[0],
            high_price: Math.max(...prices),
            low_price: Math.min(...prices),
            close_price: prices[prices.length - 1],
            volume: volumes.reduce((sum, v) => sum + v, 0),
          }, {
            onConflict: 'token_id,timeframe,timestamp',
          });
        } else {
          // No trades - create heartbeat candle with tiny natural drift
          const drift = (Math.random() - 0.5) * 0.00015 * currentPrice;
          const driftedPrice = currentPrice + drift;

          await supabaseClient.from('candles').upsert({
            token_id: token.id,
            timeframe,
            timestamp: currentTimestamp,
            open_price: driftedPrice,
            high_price: driftedPrice,
            low_price: driftedPrice,
            close_price: driftedPrice,
            volume: 0,
          }, {
            onConflict: 'token_id,timeframe,timestamp',
          });
        }

        // Delete old candles (keep only last 500 per token per timeframe)
        const { data: oldCandles } = await supabaseClient
          .from('candles')
          .select('id')
          .eq('token_id', token.id)
          .eq('timeframe', timeframe)
          .order('timestamp', { ascending: false })
          .range(500, 1000);

        if (oldCandles && oldCandles.length > 0) {
          const idsToDelete = oldCandles.map(c => c.id);
          await supabaseClient
            .from('candles')
            .delete()
            .in('id', idsToDelete);
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error generating candles:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
