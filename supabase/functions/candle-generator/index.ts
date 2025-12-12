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
    const { data: tokens } = await supabaseClient.from('tokens').select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ error: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    const timeframes = ['1m', '5m', '15m', '1h', '4h', '1D'];
    
    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price));
      
      if (!currentPrice || currentPrice <= 0) {
        console.log(`[Candle Generator] Skipping token ${token.symbol} - no valid price`);
        continue;
      }
      
      // Small random price movement for heartbeat
      const volatility = 0.001; // 0.1% volatility per heartbeat
      const priceChange = currentPrice * volatility * (Math.random() * 2 - 1);
      const newPrice = Math.max(0.00000001, currentPrice + priceChange);
      
      const volume = Math.random() * 500 + 50;
      
      for (const timeframe of timeframes) {
        const now = new Date();
        let timestamp = now;
        
        // Round timestamp based on timeframe
        switch (timeframe) {
          case '1m':
            timestamp = new Date(Math.floor(now.getTime() / 60000) * 60000);
            break;
          case '5m':
            timestamp = new Date(Math.floor(now.getTime() / 300000) * 300000);
            break;
          case '15m':
            timestamp = new Date(Math.floor(now.getTime() / 900000) * 900000);
            break;
          case '1h':
            timestamp = new Date(Math.floor(now.getTime() / 3600000) * 3600000);
            break;
          case '4h':
            timestamp = new Date(Math.floor(now.getTime() / 14400000) * 14400000);
            break;
          case '1D':
            timestamp = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            break;
        }

        // Check if candle exists for UPSERT
        const { data: existingCandle } = await supabaseClient
          .from('candles')
          .select('*')
          .eq('token_id', token.id)
          .eq('timeframe', timeframe)
          .eq('timestamp', timestamp.toISOString())
          .maybeSingle();

        if (existingCandle) {
          // Update existing candle with current price
          const highPrice = Math.max(parseFloat(String(existingCandle.high_price)), newPrice);
          const lowPrice = Math.min(parseFloat(String(existingCandle.low_price)), newPrice);
          
          await supabaseClient
            .from('candles')
            .update({
              close_price: newPrice,
              high_price: highPrice,
              low_price: lowPrice,
              volume: parseFloat(String(existingCandle.volume)) + volume,
            })
            .eq('id', existingCandle.id);
            
          console.log(`[Candle Generator] Updated ${timeframe} candle for ${token.symbol} @ $${newPrice.toFixed(8)}`);
        } else {
          // Get the previous candle's close price for continuity
          const { data: prevCandle } = await supabaseClient
            .from('candles')
            .select('close_price')
            .eq('token_id', token.id)
            .eq('timeframe', timeframe)
            .order('timestamp', { ascending: false })
            .limit(1)
            .maybeSingle();
          
          const openPrice = prevCandle ? parseFloat(String(prevCandle.close_price)) : currentPrice;
          
          // Create new candle
          await supabaseClient.from('candles').insert({
            token_id: token.id,
            timeframe,
            open_price: openPrice,
            high_price: Math.max(openPrice, newPrice),
            low_price: Math.min(openPrice, newPrice),
            close_price: newPrice,
            volume,
            timestamp: timestamp.toISOString(),
          });
          
          console.log(`[Candle Generator] Created new ${timeframe} candle for ${token.symbol} @ $${newPrice.toFixed(8)}`);
        }
      }

      // Update token price
      await supabaseClient
        .from('tokens')
        .update({ 
          current_price: newPrice,
        })
        .eq('id', token.id);

      // Delete old candles (keep only last 500 per token per timeframe)
      for (const timeframe of timeframes) {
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

    return new Response(JSON.stringify({ success: true, timestamp: new Date().toISOString() }), {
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
