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

// ============== KUCOIN-STYLE REALISTIC WICK GENERATOR ==============
// Creates natural-looking wicks like real exchanges (KuCoin, Binance)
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
  
  // TIMEFRAME-BASED WICK SCALING (KuCoin-style)
  // Real exchanges show varied wicks based on volatility and timeframe
  const timeframeConfig: Record<string, { baseWick: number; variance: number; probability: number }> = {
    '1m': { baseWick: 0.0008, variance: 0.0012, probability: 0.85 },   // 0.08% - 0.2% wicks
    '5m': { baseWick: 0.0012, variance: 0.0018, probability: 0.80 },   // 0.12% - 0.3% wicks
    '15m': { baseWick: 0.0015, variance: 0.0025, probability: 0.75 },  // 0.15% - 0.4% wicks
    '1h': { baseWick: 0.0020, variance: 0.0035, probability: 0.70 },   // 0.2% - 0.55% wicks
    '4h': { baseWick: 0.0030, variance: 0.0050, probability: 0.65 },   // 0.3% - 0.8% wicks
    '1D': { baseWick: 0.0050, variance: 0.0080, probability: 0.60 },   // 0.5% - 1.3% wicks
  };
  const config = timeframeConfig[timeframe] || timeframeConfig['1m'];
  
  // REALISTIC WICK PROBABILITY
  // Upper wick more likely on bearish candles, lower wick more likely on bullish
  const upperWickProb = isBullish ? 0.6 : 0.85;
  const lowerWickProb = isBullish ? 0.85 : 0.6;
  
  const shouldHaveUpperWick = Math.random() < upperWickProb;
  const shouldHaveLowerWick = Math.random() < lowerWickProb;
  
  // GAUSSIAN-DISTRIBUTED WICK SIZE for natural variation
  const gaussianRandom = () => {
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
  
  // Calculate wick sizes with natural variance
  const upperWickPercent = shouldHaveUpperWick 
    ? Math.abs(config.baseWick + gaussianRandom() * config.variance * 0.5)
    : 0;
  const lowerWickPercent = shouldHaveLowerWick 
    ? Math.abs(config.baseWick + gaussianRandom() * config.variance * 0.5)
    : 0;
  
  // ASYMMETRIC WICKS (like real markets)
  // Sometimes one wick is much longer than the other
  let upperMultiplier = 1;
  let lowerMultiplier = 1;
  
  if (Math.random() < 0.25) {
    // 25% chance of asymmetric wicks
    if (Math.random() < 0.5) {
      upperMultiplier = 1.5 + Math.random() * 1.5; // 1.5x - 3x upper wick
      lowerMultiplier = 0.3 + Math.random() * 0.4; // 0.3x - 0.7x lower wick
    } else {
      lowerMultiplier = 1.5 + Math.random() * 1.5;
      upperMultiplier = 0.3 + Math.random() * 0.4;
    }
  }
  
  // Calculate final wick extensions
  const upperWickExtension = candleHigh * upperWickPercent * upperMultiplier;
  const lowerWickExtension = candleLow * lowerWickPercent * lowerMultiplier;
  
  // SPECIAL PATTERNS (occasional dramatic wicks like rejection candles)
  let specialUpperExtension = 0;
  let specialLowerExtension = 0;
  
  if (Math.random() < 0.08) {
    // 8% chance of a long rejection wick (hammer/shooting star)
    if (isBullish && Math.random() < 0.6) {
      // Bullish hammer - long lower wick
      specialLowerExtension = candleLow * (0.002 + Math.random() * 0.003);
    } else if (!isBullish && Math.random() < 0.6) {
      // Bearish shooting star - long upper wick
      specialUpperExtension = candleHigh * (0.002 + Math.random() * 0.003);
    }
  }
  
  // DOJI CANDLES: Very small body = prominent equal wicks
  const bodyRatio = bodySize / openPrice;
  if (bodyRatio < 0.0002) {
    const dojiWick = openPrice * (0.0005 + Math.random() * 0.001);
    specialUpperExtension = Math.max(specialUpperExtension, dojiWick);
    specialLowerExtension = Math.max(specialLowerExtension, dojiWick);
  }
  
  // Calculate new high/low with wicks
  let newHigh = candleHigh + upperWickExtension + specialUpperExtension;
  let newLow = candleLow - lowerWickExtension - specialLowerExtension;
  
  // Combine with existing high/low to maintain OHLC integrity
  const highPrice = Math.max(existingHigh, newHigh, closePrice, openPrice);
  const lowPrice = Math.min(existingLow, newLow, closePrice, openPrice);
  
  // SAFETY: Cap maximum wick at 0.5% from body (prevent extreme spikes)
  const maxWickFromBody = openPrice * 0.005;
  const safeHigh = Math.min(highPrice, candleHigh + maxWickFromBody);
  const safeLow = Math.max(lowPrice, candleLow - maxWickFromBody);
  
  return { 
    highPrice: Math.max(safeHigh, existingHigh, candleHigh), 
    lowPrice: Math.min(safeLow, existingLow, candleLow) 
  };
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
