import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// All timeframes to generate together
const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D'];

// Timestamp rounding per timeframe (UTC-based for global consistency)
const getRoundedTimestamp = (timeframe: string, now: Date): Date => {
  const utcMs = now.getTime();
  
  switch (timeframe) {
    case '1m':
      return new Date(Math.floor(utcMs / 60000) * 60000);
    case '5m':
      return new Date(Math.floor(utcMs / 300000) * 300000);
    case '15m':
      return new Date(Math.floor(utcMs / 900000) * 900000);
    case '1h':
      return new Date(Math.floor(utcMs / 3600000) * 3600000);
    case '4h':
      return new Date(Math.floor(utcMs / 14400000) * 14400000);
    case '1D':
      return new Date(Math.floor(utcMs / 86400000) * 86400000);
    default:
      return new Date(Math.floor(utcMs / 60000) * 60000);
  }
};

// Get timeframe duration in milliseconds
const getTimeframeDurationMs = (timeframe: string): number => {
  switch (timeframe) {
    case '1m': return 60000;
    case '5m': return 300000;
    case '15m': return 900000;
    case '1h': return 3600000;
    case '4h': return 14400000;
    case '1D': return 86400000;
    default: return 60000;
  }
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
    const now = new Date();
    console.log(`[Candle Generator] Starting at ${now.toISOString()}`);

    // Get all active tokens
    const { data: tokens, error: tokensError } = await supabaseClient
      .from('tokens')
      .select('id, symbol, current_price')
      .eq('status', 'listed');
    
    if (tokensError) throw tokensError;
    
    if (!tokens || tokens.length === 0) {
      console.log('[Candle Generator] No tokens found');
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const results: unknown[] = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0));
      
      if (currentPrice <= 0) {
        console.log(`[Candle Generator] Skipping ${token.symbol} - no valid price`);
        continue;
      }

      const candleResults: unknown[] = [];

      for (const timeframe of TIMEFRAMES) {
        const roundedTimestamp = getRoundedTimestamp(timeframe, now);
        const timeframeDurationMs = getTimeframeDurationMs(timeframe);
        
        try {
          // ============== FETCH TRADES FOR ACCURATE OHLC ==============
          // Get all trades since the candle start for this timeframe
          const { data: trades } = await supabaseClient
            .from('trades')
            .select('price, total, created_at')
            .eq('token_id', token.id)
            .gte('created_at', roundedTimestamp.toISOString())
            .order('created_at', { ascending: true });

          // Calculate OHLC from actual trades
          let tradeOpen: number | null = null;
          let tradeHigh = currentPrice;
          let tradeLow = currentPrice;
          let tradeClose = currentPrice;
          let tradeVolume = 0;

          if (trades && trades.length > 0) {
            const prices = trades.map(t => parseFloat(String(t.price)));
            tradeOpen = prices[0];
            tradeHigh = Math.max(...prices);
            tradeLow = Math.min(...prices);
            tradeClose = prices[prices.length - 1];
            tradeVolume = trades.reduce((sum, t) => sum + parseFloat(String(t.total || 0)), 0);
          }

          // Check for existing candle at this timestamp
          const { data: existingCandle } = await supabaseClient
            .from('candles')
            .select('*')
            .eq('token_id', token.id)
            .eq('timeframe', timeframe)
            .eq('timestamp', roundedTimestamp.toISOString())
            .maybeSingle();

          if (existingCandle) {
            // UPDATE existing candle with real OHLC from trades
            const existingHigh = parseFloat(String(existingCandle.high_price));
            const existingLow = parseFloat(String(existingCandle.low_price));
            const existingVolume = parseFloat(String(existingCandle.volume));
            
            // Merge existing with new data
            const highPrice = Math.max(existingHigh, tradeHigh);
            const lowPrice = Math.min(existingLow, tradeLow);
            const closePrice = tradeClose; // Always use latest price
            
            const { error } = await supabaseClient
              .from('candles')
              .update({
                close_price: closePrice,
                high_price: highPrice,
                low_price: lowPrice,
                volume: existingVolume + tradeVolume,
              })
              .eq('id', existingCandle.id);
            
            if (error) {
              console.error(`[Candle Generator] Error updating ${timeframe}:`, error);
            } else {
              candleResults.push({ timeframe, action: 'updated', volume: tradeVolume });
            }
          } else {
            // CREATE new candle
            // Get previous candle's close price for open continuity
            const { data: previousCandle } = await supabaseClient
              .from('candles')
              .select('close_price')
              .eq('token_id', token.id)
              .eq('timeframe', timeframe)
              .order('timestamp', { ascending: false })
              .limit(1)
              .maybeSingle();
            
            // Open = previous close OR first trade price OR current price
            const openPrice = tradeOpen 
              || (previousCandle ? parseFloat(String(previousCandle.close_price)) : currentPrice);
            
            const { error } = await supabaseClient.from('candles').insert({
              token_id: token.id,
              timeframe,
              timestamp: roundedTimestamp.toISOString(),
              open_price: openPrice,
              high_price: Math.max(openPrice, tradeHigh),
              low_price: Math.min(openPrice, tradeLow),
              close_price: tradeClose,
              volume: tradeVolume,
            });
            
            if (error) {
              console.error(`[Candle Generator] Error creating ${timeframe}:`, error);
            } else {
              candleResults.push({ timeframe, action: 'created', volume: tradeVolume });
            }
          }
        } catch (err) {
          console.error(`[Candle Generator] Error processing ${timeframe}:`, err);
        }
      }

      results.push({
        token: token.symbol,
        price: currentPrice.toFixed(8),
        candles: candleResults,
      });

      console.log(`[Candle Generator] ${token.symbol}: synced ${candleResults.length} candles @ $${currentPrice.toFixed(8)}`);
    }

    // Cleanup old candles (keep last 500 per token per timeframe)
    for (const token of tokens) {
      for (const timeframe of TIMEFRAMES) {
        const { data: oldCandles } = await supabaseClient
          .from('candles')
          .select('id')
          .eq('token_id', token.id)
          .eq('timeframe', timeframe)
          .order('timestamp', { ascending: false })
          .range(500, 1000);

        if (oldCandles && oldCandles.length > 0) {
          await supabaseClient
            .from('candles')
            .delete()
            .in('id', oldCandles.map(c => c.id));
          console.log(`[Candle Generator] Cleaned ${oldCandles.length} old ${timeframe} candles for ${token.symbol}`);
        }
      }
    }

    console.log(`[Candle Generator] Completed. Processed ${results.length} tokens, all ${TIMEFRAMES.length} timeframes each`);

    return new Response(JSON.stringify({ 
      success: true, 
      timestamp: now.toISOString(),
      timeframes: TIMEFRAMES,
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Candle Generator] Error:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
