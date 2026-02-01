import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// All timeframes to generate together
const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D'];

// Timestamp rounding per timeframe (UTC-based for global consistency)
// All users see exact same candle boundaries regardless of timezone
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
      // UTC midnight - 86400000ms = 24 hours
      return new Date(Math.floor(utcMs / 86400000) * 86400000);
    default:
      return new Date(Math.floor(utcMs / 60000) * 60000);
  }
};

// ============== SUBTLE WICK GENERATOR ==============
// Creates minimal, natural-looking upper/lower shadows
function generateRealisticWicks(
  openPrice: number,
  closePrice: number,
  existingHigh: number,
  existingLow: number
): { highPrice: number; lowPrice: number } {
  // Much smaller wick range: 0.002% - 0.01% of price (reduced from 0.01%-0.05%)
  const wickPercent = 0.00002 + Math.random() * 0.00008;
  
  // Only generate wicks sometimes (60% chance) for more variation
  const shouldHaveUpperWick = Math.random() < 0.6;
  const shouldHaveLowerWick = Math.random() < 0.6;
  
  // Determine candle direction
  const candleHigh = Math.max(openPrice, closePrice);
  const candleLow = Math.min(openPrice, closePrice);
  
  // Upper wick - very subtle
  const upperWick = shouldHaveUpperWick 
    ? candleHigh * (1 + wickPercent * Math.random())
    : candleHigh;
  
  // Lower wick - very subtle
  const lowerWick = shouldHaveLowerWick
    ? candleLow * (1 - wickPercent * Math.random())
    : candleLow;
  
  // Combine with existing high/low to maintain OHLC integrity
  const highPrice = Math.max(existingHigh, upperWick, closePrice, openPrice);
  const lowPrice = Math.min(existingLow, lowerWick, closePrice, openPrice);
  
  return { highPrice, lowPrice };
}

// ============== REAL VOLUME CALCULATOR ==============
// Fetches actual trade volume from trades table
async function calculateRealVolume(
  supabase: any,
  tokenId: string,
  startTime: string
): Promise<number> {
  try {
    const { data: trades, error } = await supabase
      .from('trades')
      .select('amount, price')
      .eq('token_id', tokenId)
      .gte('created_at', startTime);
    
    if (error || !trades || trades.length === 0) {
      return 0;
    }
    
    // Volume = sum of (amount × price) for all trades
    const volume = trades.reduce((sum: number, trade: any) => {
      const amount = parseFloat(String(trade.amount || 0));
      const price = parseFloat(String(trade.price || 0));
      return sum + (amount * price);
    }, 0);
    
    return volume;
  } catch (e) {
    console.error('[Candle Generator] Volume calculation error:', e);
    return 0;
  }
}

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

      // Candle close price = current token price
      const newPrice = currentPrice;

      // Process ALL timeframes together
      const candleResults: any[] = [];

      for (const timeframe of TIMEFRAMES) {
        const roundedTimestamp = getRoundedTimestamp(timeframe, now);
        
        try {
          // Calculate real volume from trades
          const realVolume = await calculateRealVolume(
            supabaseClient,
            token.id,
            roundedTimestamp.toISOString()
          );
          
          // Check for existing candle at this timestamp
          const { data: existingCandle } = await supabaseClient
            .from('candles')
            .select('*')
            .eq('token_id', token.id)
            .eq('timeframe', timeframe)
            .eq('timestamp', roundedTimestamp.toISOString())
            .maybeSingle();

          if (existingCandle) {
            // UPDATE existing candle - OHLCV logic with realistic wicks
            const existingHigh = parseFloat(String(existingCandle.high_price));
            const existingLow = parseFloat(String(existingCandle.low_price));
            const existingVolume = parseFloat(String(existingCandle.volume));
            const openPrice = parseFloat(String(existingCandle.open_price));
            
            // Generate realistic wicks
            const { highPrice, lowPrice } = generateRealisticWicks(
              openPrice,
              newPrice,
              existingHigh,
              existingLow
            );
            
            const { error } = await supabaseClient
              .from('candles')
              .update({
                close_price: newPrice,           // Always update close
                high_price: highPrice,           // Update with wick
                low_price: lowPrice,             // Update with wick
                volume: existingVolume + realVolume, // Add real volume
              })
              .eq('id', existingCandle.id);
            
            if (error) {
              console.error(`[Candle Generator] Error updating ${timeframe}:`, error);
            } else {
              candleResults.push({ 
                timeframe, 
                action: 'updated',
                volume: (existingVolume + realVolume).toFixed(2)
              });
            }
          } else {
            // CREATE new candle
            // Get previous candle's close price for continuity
            const { data: previousCandle } = await supabaseClient
              .from('candles')
              .select('close_price')
              .eq('token_id', token.id)
              .eq('timeframe', timeframe)
              .order('timestamp', { ascending: false })
              .limit(1)
              .maybeSingle();
            
            // Previous close = new open (continuity)
            const openPrice = previousCandle 
              ? parseFloat(String(previousCandle.close_price)) 
              : currentPrice;
            
            // Generate realistic wicks for new candle
            const { highPrice, lowPrice } = generateRealisticWicks(
              openPrice,
              newPrice,
              Math.max(openPrice, newPrice),
              Math.min(openPrice, newPrice)
            );
            
            const { error } = await supabaseClient.from('candles').insert({
              token_id: token.id,
              timeframe,
              timestamp: roundedTimestamp.toISOString(),
              open_price: openPrice,
              high_price: highPrice,
              low_price: lowPrice,
              close_price: newPrice,
              volume: realVolume,
            });
            
            if (error) {
              console.error(`[Candle Generator] Error creating ${timeframe}:`, error);
            } else {
              candleResults.push({ 
                timeframe, 
                action: 'created',
                volume: realVolume.toFixed(2)
              });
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
