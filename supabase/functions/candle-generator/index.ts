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

// ============== PROFESSIONAL REALISTIC WICK GENERATOR ==============
// Creates natural-looking wicks that match real exchange charts (10-50% of body size)
function generateRealisticWicks(
  openPrice: number,
  closePrice: number,
  existingHigh: number,
  existingLow: number,
  timeframe: string
): { highPrice: number; lowPrice: number } {
  // Candle body
  const candleHigh = Math.max(openPrice, closePrice);
  const candleLow = Math.min(openPrice, closePrice);
  const bodySize = Math.abs(closePrice - openPrice);
  
  // Candle direction
  const isBullish = closePrice >= openPrice;
  
  // TIMEFRAME-BASED WICK SCALING
  // Shorter timeframes = smaller wicks, longer = slightly larger
  const timeframeMultiplier: Record<string, number> = {
    '1m': 0.3,
    '5m': 0.5,
    '15m': 0.7,
    '1h': 1.0,
    '4h': 1.2,
    '1D': 1.5,
  };
  const tfMult = timeframeMultiplier[timeframe] || 1.0;
  
  // REALISTIC WICK: 10% - 50% of body size (visible on charts)
  const wickRatio = 0.1 + Math.random() * 0.4;
  const wickSize = bodySize * wickRatio * tfMult;
  
  // PROBABILISTIC WICK GENERATION (direction-aware)
  // Bullish: more lower wicks (buying pressure), less upper wicks
  // Bearish: more upper wicks (selling pressure), less lower wicks
  const upperWickProbability = isBullish ? 0.3 : 0.6;
  const lowerWickProbability = isBullish ? 0.6 : 0.3;
  
  let upperWick = candleHigh;
  let lowerWick = candleLow;
  
  // Upper wick calculation
  if (Math.random() < upperWickProbability) {
    upperWick = candleHigh + wickSize * Math.random();
  }
  
  // Lower wick calculation
  if (Math.random() < lowerWickProbability) {
    lowerWick = candleLow - wickSize * Math.random();
  }
  
  // DOJI CANDLES: Very small body = more pronounced wicks (indecision)
  if (bodySize < openPrice * 0.0001) {
    const dojiWickBase = openPrice * 0.001 * tfMult; // 0.1% wicks for doji
    upperWick = candleHigh + dojiWickBase * (0.5 + Math.random() * 0.5);
    lowerWick = candleLow - dojiWickBase * (0.5 + Math.random() * 0.5);
  }
  
  // Cap wicks at 1% of candle price (prevents extreme spikes)
  const maxWick = openPrice * 0.01;
  upperWick = Math.min(upperWick, candleHigh + maxWick);
  lowerWick = Math.max(lowerWick, candleLow - maxWick);
  
  // Combine with existing high/low to maintain OHLC integrity
  const highPrice = Math.max(existingHigh, upperWick, candleHigh);
  const lowPrice = Math.min(existingLow, lowerWick, candleLow);
  
  return { highPrice, lowPrice };
}

// ============== REAL VOLUME CALCULATOR ==============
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

    // Get all active tokens (both 'listed' and 'active' status)
    const { data: tokens, error: tokensError } = await supabaseClient
      .from('tokens')
      .select('id, symbol, current_price')
      .in('status', ['listed', 'active']);
    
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

      const newPrice = currentPrice;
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
          
          // Check for existing candle
          const { data: existingCandle } = await supabaseClient
            .from('candles')
            .select('*')
            .eq('token_id', token.id)
            .eq('timeframe', timeframe)
            .eq('timestamp', roundedTimestamp.toISOString())
            .maybeSingle();

          if (existingCandle) {
            // UPDATE existing candle with realistic wicks
            const existingHigh = parseFloat(String(existingCandle.high_price));
            const existingLow = parseFloat(String(existingCandle.low_price));
            const existingVolume = parseFloat(String(existingCandle.volume));
            const openPrice = parseFloat(String(existingCandle.open_price));
            
            // Generate realistic wicks based on timeframe
            const { highPrice, lowPrice } = generateRealisticWicks(
              openPrice,
              newPrice,
              existingHigh,
              existingLow,
              timeframe
            );
            
            const { error } = await supabaseClient
              .from('candles')
              .update({
                close_price: newPrice,
                high_price: highPrice,
                low_price: lowPrice,
                volume: existingVolume + realVolume,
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
            
            // Generate realistic wicks for new candle
            const { highPrice, lowPrice } = generateRealisticWicks(
              openPrice,
              newPrice,
              Math.max(openPrice, newPrice),
              Math.min(openPrice, newPrice),
              timeframe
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
