import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/**
 * CANDLE GENERATOR
 * 
 * This function generates candles ONLY from the trades table.
 * It does NOT update prices independently - prices come from actual trades.
 * 
 * Flow:
 * 1. Bot places orders → trading-engine matches → trade created → candle updated
 * 2. This function reads recent trades and updates candles accordingly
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
    console.log('[Candle Generator] Starting trade-based candle generation...');
    
    const { data: tokens } = await supabase.from('tokens').select('id, symbol, current_price');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const timeframes = ['1m', '5m', '15m', '1h', '4h', '1D'];
    let candlesUpdated = 0;
    
    for (const token of tokens) {
      // Get the latest trade for this token (SINGLE SOURCE OF TRUTH FOR PRICE)
      const { data: latestTrade } = await supabase
        .from('trades')
        .select('price, amount, created_at')
        .eq('token_id', token.id)
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      // Use latest trade price, fallback to token.current_price
      const lastTradePrice = latestTrade ? parseFloat(String(latestTrade.price)) : null;
      const currentPrice = lastTradePrice || parseFloat(String(token.current_price)) || 0.01;
      
      if (currentPrice <= 0) {
        console.log(`[Candle Generator] Skipping ${token.symbol} - no valid price`);
        continue;
      }

      // Get recent trades for volume calculation (last 5 minutes)
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const { data: recentTrades } = await supabase
        .from('trades')
        .select('price, amount, total, created_at')
        .eq('token_id', token.id)
        .gte('created_at', fiveMinutesAgo)
        .order('created_at', { ascending: true });

      // Calculate OHLCV from recent trades
      let recentHigh = currentPrice;
      let recentLow = currentPrice;
      let recentVolume = 0;
      
      if (recentTrades && recentTrades.length > 0) {
        recentHigh = Math.max(...recentTrades.map(t => parseFloat(String(t.price))));
        recentLow = Math.min(...recentTrades.map(t => parseFloat(String(t.price))));
        recentVolume = recentTrades.reduce((sum, t) => sum + parseFloat(String(t.total || 0)), 0);
      }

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
        const { data: existingCandle } = await supabase
          .from('candles')
          .select('*')
          .eq('token_id', token.id)
          .eq('timeframe', timeframe)
          .eq('timestamp', timestamp.toISOString())
          .maybeSingle();

        if (existingCandle) {
          // Update existing candle with trade data
          const highPrice = Math.max(parseFloat(String(existingCandle.high_price)), recentHigh);
          const lowPrice = Math.min(parseFloat(String(existingCandle.low_price)), recentLow);
          
          await supabase
            .from('candles')
            .update({
              close_price: currentPrice,
              high_price: highPrice,
              low_price: lowPrice,
              volume: parseFloat(String(existingCandle.volume)) + recentVolume,
            })
            .eq('id', existingCandle.id);
          
          candlesUpdated++;
        } else {
          // Get the previous candle's close price for continuity
          const { data: prevCandle } = await supabase
            .from('candles')
            .select('close_price')
            .eq('token_id', token.id)
            .eq('timeframe', timeframe)
            .order('timestamp', { ascending: false })
            .limit(1)
            .maybeSingle();
          
          const openPrice = prevCandle ? parseFloat(String(prevCandle.close_price)) : currentPrice;
          
          // Create new candle
          await supabase.from('candles').insert({
            token_id: token.id,
            timeframe,
            open_price: openPrice,
            high_price: Math.max(openPrice, currentPrice, recentHigh),
            low_price: Math.min(openPrice, currentPrice, recentLow),
            close_price: currentPrice,
            volume: recentVolume,
            timestamp: timestamp.toISOString(),
          });
          
          candlesUpdated++;
        }
      }

      // Cleanup old candles (keep only last 500 per token per timeframe)
      for (const timeframe of timeframes) {
        const { data: oldCandles } = await supabase
          .from('candles')
          .select('id')
          .eq('token_id', token.id)
          .eq('timeframe', timeframe)
          .order('timestamp', { ascending: false })
          .range(500, 1000);

        if (oldCandles && oldCandles.length > 0) {
          await supabase.from('candles').delete().in('id', oldCandles.map(c => c.id));
        }
      }
    }

    console.log(`[Candle Generator] Updated ${candlesUpdated} candles from trades`);

    return new Response(JSON.stringify({ 
      success: true, 
      candles_updated: candlesUpdated,
      timestamp: new Date().toISOString() 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Candle Generator] Error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
