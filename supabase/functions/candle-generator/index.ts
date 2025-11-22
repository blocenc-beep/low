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
      
      // Generate price movement
      const volatility = 0.002; // 0.2% volatility
      const priceChange = currentPrice * volatility * (Math.random() * 2 - 1);
      const newPrice = currentPrice + priceChange;
      
      const volume = Math.random() * 1000 + 100;
      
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
          // Update existing candle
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
        } else {
          // Create new candle
          await supabaseClient.from('candles').insert({
            token_id: token.id,
            timeframe,
            open_price: currentPrice,
            high_price: Math.max(currentPrice, newPrice),
            low_price: Math.min(currentPrice, newPrice),
            close_price: newPrice,
            volume,
            timestamp: timestamp.toISOString(),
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

      // Update token price
      await supabaseClient
        .from('tokens')
        .update({ 
          current_price: newPrice,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + volume,
        })
        .eq('id', token.id);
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
