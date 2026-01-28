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
      // floor(now / 60000) * 60000
      return new Date(Math.floor(timestamp.getTime() / 60000) * 60000);
    case '5m':
      // floor(now / 300000) * 300000
      return new Date(Math.floor(timestamp.getTime() / 300000) * 300000);
    case '15m':
      // floor(now / 900000) * 900000
      return new Date(Math.floor(timestamp.getTime() / 900000) * 900000);
    case '1h':
      // floor(now / 3600000) * 3600000
      return new Date(Math.floor(timestamp.getTime() / 3600000) * 3600000);
    case '4h':
      // floor(now / 14400000) * 14400000
      return new Date(Math.floor(timestamp.getTime() / 14400000) * 14400000);
    case '1D':
      // new Date(year, month, day) - midnight UTC
      timestamp.setUTCHours(0, 0, 0, 0);
      return timestamp;
    default:
      return new Date(Math.floor(timestamp.getTime() / 60000) * 60000);
  }
};

// Generate price movement based on token's unique algorithm
function generatePriceMovement(currentPrice: number, algorithmConfig: any): { newPrice: number; volume: number } {
  const config = algorithmConfig || {};
  
  // Extract algorithm parameters with defaults
  const volatilityFactor = config.volatility_factor ?? 1.0;
  const trendBias = config.trend_bias ?? 0;
  const momentumFactor = config.momentum_factor ?? 1.0;
  
  // Base volatility (0.1% - 0.3% per update)
  const baseVolatility = 0.002 * volatilityFactor;
  
  // Random walk with trend bias
  const randomWalk = (Math.random() - 0.5) * 2 * baseVolatility;
  const trendComponent = trendBias * baseVolatility * 0.3;
  const momentum = (Math.random() - 0.5) * baseVolatility * momentumFactor * 0.2;
  
  // Calculate price change
  const priceChange = currentPrice * (randomWalk + trendComponent + momentum);
  const newPrice = Math.max(0.00000001, currentPrice + priceChange);
  
  // Random volume
  const volume = Math.random() * 500 + 50;
  
  return { newPrice, volume };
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

    // Get all active tokens with their algorithm configs
    const { data: tokens, error: tokensError } = await supabaseClient
      .from('tokens')
      .select('id, symbol, current_price, algorithm_config, total_supply')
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

      // Generate price movement using token's unique algorithm
      const { newPrice, volume } = generatePriceMovement(currentPrice, token.algorithm_config);

      // Process ALL timeframes together
      const candleResults: any[] = [];

      for (const timeframe of TIMEFRAMES) {
        const roundedTimestamp = getRoundedTimestamp(timeframe, now);
        
        try {
          // Check for existing candle at this timestamp
          const { data: existingCandle } = await supabaseClient
            .from('candles')
            .select('*')
            .eq('token_id', token.id)
            .eq('timeframe', timeframe)
            .eq('timestamp', roundedTimestamp.toISOString())
            .maybeSingle();

          if (existingCandle) {
            // UPDATE existing candle - OHLCV logic
            const existingHigh = parseFloat(String(existingCandle.high_price));
            const existingLow = parseFloat(String(existingCandle.low_price));
            const existingVolume = parseFloat(String(existingCandle.volume));
            
            const highPrice = Math.max(existingHigh, newPrice);
            const lowPrice = Math.min(existingLow, newPrice);
            
            const { error } = await supabaseClient
              .from('candles')
              .update({
                close_price: newPrice,           // Always update close
                high_price: highPrice,           // Update if new high
                low_price: lowPrice,             // Update if new low
                volume: existingVolume + volume, // Accumulate volume
              })
              .eq('id', existingCandle.id);
            
            if (error) {
              console.error(`[Candle Generator] Error updating ${timeframe}:`, error);
            } else {
              candleResults.push({ timeframe, action: 'updated' });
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
            
            const { error } = await supabaseClient.from('candles').insert({
              token_id: token.id,
              timeframe,
              timestamp: roundedTimestamp.toISOString(),
              open_price: openPrice,
              high_price: Math.max(openPrice, newPrice),
              low_price: Math.min(openPrice, newPrice),
              close_price: newPrice,
              volume: volume,
            });
            
            if (error) {
              console.error(`[Candle Generator] Error creating ${timeframe}:`, error);
            } else {
              candleResults.push({ timeframe, action: 'created' });
            }
          }
        } catch (err) {
          console.error(`[Candle Generator] Error processing ${timeframe}:`, err);
        }
      }

      // Update token price
      const { error: priceError } = await supabaseClient
        .from('tokens')
        .update({ 
          current_price: newPrice,
          market_cap: newPrice * parseFloat(String(token.total_supply || 0)),
        })
        .eq('id', token.id);

      if (priceError) {
        console.error(`[Candle Generator] Error updating ${token.symbol} price:`, priceError);
      }

      results.push({
        token: token.symbol,
        oldPrice: currentPrice.toFixed(8),
        newPrice: newPrice.toFixed(8),
        candles: candleResults,
      });

      console.log(`[Candle Generator] ${token.symbol}: $${currentPrice.toFixed(8)} → $${newPrice.toFixed(8)} (${candleResults.length} timeframes)`);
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
