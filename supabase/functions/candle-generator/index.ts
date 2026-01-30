import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// All timeframes to generate together
const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D'];

// Timestamp rounding per timeframe
const getRoundedTimestamp = (timeframe: string, now: Date): Date => {
  const timestamp = new Date(now);
  
  switch (timeframe) {
    case '1m':
      return new Date(Math.floor(timestamp.getTime() / 60000) * 60000);
    case '5m':
      return new Date(Math.floor(timestamp.getTime() / 300000) * 300000);
    case '15m':
      return new Date(Math.floor(timestamp.getTime() / 900000) * 900000);
    case '1h':
      return new Date(Math.floor(timestamp.getTime() / 3600000) * 3600000);
    case '4h':
      return new Date(Math.floor(timestamp.getTime() / 14400000) * 14400000);
    case '1D':
      timestamp.setUTCHours(0, 0, 0, 0);
      return timestamp;
    default:
      return new Date(Math.floor(timestamp.getTime() / 60000) * 60000);
  }
};

// Get timeframe duration in milliseconds
const getTimeframeDuration = (timeframe: string): number => {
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

    const results: any[] = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0));
      
      if (currentPrice <= 0) {
        console.log(`[Candle Generator] Skipping ${token.symbol} - no valid price`);
        continue;
      }

      const candleResults: any[] = [];

      for (const timeframe of TIMEFRAMES) {
        const roundedTimestamp = getRoundedTimestamp(timeframe, now);
        const timeframeDuration = getTimeframeDuration(timeframe);
        
        // Get trades within this candle's timeframe
        const candleStart = roundedTimestamp.toISOString();
        const candleEnd = new Date(roundedTimestamp.getTime() + timeframeDuration).toISOString();
        
        const { data: trades } = await supabaseClient
          .from('trades')
          .select('price, amount, total, created_at')
          .eq('token_id', token.id)
          .gte('created_at', candleStart)
          .lt('created_at', candleEnd)
          .order('created_at', { ascending: true });
        
        try {
          // Check for existing candle at this timestamp
          const { data: existingCandle } = await supabaseClient
            .from('candles')
            .select('*')
            .eq('token_id', token.id)
            .eq('timeframe', timeframe)
            .eq('timestamp', roundedTimestamp.toISOString())
            .maybeSingle();

          if (trades && trades.length > 0) {
            // ===== BUILD CANDLE FROM ACTUAL TRADES (PROPER OHLC) =====
            const tradePrices = trades.map(t => parseFloat(String(t.price)));
            const tradeVolumes = trades.map(t => parseFloat(String(t.total || 0)));
            
            const openPrice = tradePrices[0];                          // First trade = Open
            const closePrice = tradePrices[tradePrices.length - 1];    // Last trade = Close
            const highPrice = Math.max(...tradePrices);                // Highest trade = High
            const lowPrice = Math.min(...tradePrices);                 // Lowest trade = Low
            const volume = tradeVolumes.reduce((sum, v) => sum + v, 0); // Sum of all trades
            
            if (existingCandle) {
              // UPDATE existing candle with actual trade data
              const existingOpen = parseFloat(String(existingCandle.open_price));
              const existingHigh = parseFloat(String(existingCandle.high_price));
              const existingLow = parseFloat(String(existingCandle.low_price));
              const existingVol = parseFloat(String(existingCandle.volume));
              
              // Keep original open, update high/low/close/volume
              const { error } = await supabaseClient
                .from('candles')
                .update({
                  high_price: Math.max(existingHigh, highPrice),
                  low_price: Math.min(existingLow, lowPrice),
                  close_price: closePrice,
                  volume: existingVol + volume,
                })
                .eq('id', existingCandle.id);
              
              if (!error) {
                candleResults.push({ timeframe, action: 'updated_with_trades', tradeCount: trades.length });
              }
            } else {
              // CREATE new candle from trades
              const { error } = await supabaseClient.from('candles').insert({
                token_id: token.id,
                timeframe,
                timestamp: roundedTimestamp.toISOString(),
                open_price: openPrice,
                high_price: highPrice,
                low_price: lowPrice,
                close_price: closePrice,
                volume: volume,
              });
              
              if (!error) {
                candleResults.push({ timeframe, action: 'created_from_trades', tradeCount: trades.length });
              }
            }
          } else {
            // ===== NO TRADES IN THIS PERIOD - SYNC WITH CURRENT PRICE =====
            if (existingCandle) {
              // Just update close price to current market price
              const existingHigh = parseFloat(String(existingCandle.high_price));
              const existingLow = parseFloat(String(existingCandle.low_price));
              
              const { error } = await supabaseClient
                .from('candles')
                .update({
                  close_price: currentPrice,
                  high_price: Math.max(existingHigh, currentPrice),
                  low_price: Math.min(existingLow, currentPrice),
                })
                .eq('id', existingCandle.id);
              
              if (!error) {
                candleResults.push({ timeframe, action: 'synced' });
              }
            } else {
              // Get previous candle's close price for continuity
              const { data: previousCandle } = await supabaseClient
                .from('candles')
                .select('close_price')
                .eq('token_id', token.id)
                .eq('timeframe', timeframe)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle();
              
              const openPrice = previousCandle 
                ? parseFloat(String(previousCandle.close_price)) 
                : currentPrice;
              
              const { error } = await supabaseClient.from('candles').insert({
                token_id: token.id,
                timeframe,
                timestamp: roundedTimestamp.toISOString(),
                open_price: openPrice,
                high_price: Math.max(openPrice, currentPrice),
                low_price: Math.min(openPrice, currentPrice),
                close_price: currentPrice,
                volume: 0,
              });
              
              if (!error) {
                candleResults.push({ timeframe, action: 'created_empty' });
              }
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

      console.log(`[Candle Generator] ${token.symbol}: ${candleResults.length} candles processed @ $${currentPrice.toFixed(8)}`);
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

    console.log(`[Candle Generator] Completed. Processed ${results.length} tokens`);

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
