import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// All timeframes to generate together
const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D'];

const TIMEFRAME_MS: Record<string, number> = {
  '1m': 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
  '4h': 4 * 60 * 60_000,
  '1D': 24 * 60 * 60_000,
};

const PAGE_SIZE = 1000; // backend default max rows per request
const MAX_PAGES = 10;   // safety cap (up to 10k trades per candle bucket)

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
// IMPORTANT:
// Candle generator should NOT move the market price.
// Price should only move due to trades / matching engines.
// This function derives OHLCV from REAL trades so candles look correct.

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

      // Process ALL timeframes together
      const candleResults: any[] = [];

      for (const timeframe of TIMEFRAMES) {
        const bucketStart = getRoundedTimestamp(timeframe, now);
        const durationMs = TIMEFRAME_MS[timeframe] ?? TIMEFRAME_MS['1m'];
        const bucketEnd = new Date(bucketStart.getTime() + durationMs);

        try {
          // Pull trades inside this candle bucket and compute OHLCV (paged to avoid 1000-row cap)
          const startIso = bucketStart.toISOString();
          const endIso = bucketEnd.toISOString();

          let open: number | null = null;
          let close: number | null = null;
          let high = -Infinity;
          let low = Infinity;
          let volume = 0;
          let tradeCount = 0;
          let truncated = false;

          for (let page = 0; page < MAX_PAGES; page++) {
            const from = page * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;

            const { data: pageTrades, error: pageError } = await supabaseClient
              .from('trades')
              .select('price, total, created_at')
              .eq('token_id', token.id)
              .gte('created_at', startIso)
              .lt('created_at', endIso)
              .order('created_at', { ascending: true })
              .range(from, to);

            if (pageError) {
              console.error(`[Candle Generator] ${token.symbol} ${timeframe} trades page error:`, pageError);
              break;
            }

            if (!pageTrades || pageTrades.length === 0) break;

            tradeCount += pageTrades.length;
            for (const t of pageTrades) {
              const p = parseFloat(String(t.price || 0));
              if (!isFinite(p) || p <= 0) continue;
              if (open === null) open = p;
              close = p;
              if (p > high) high = p;
              if (p < low) low = p;
              volume += parseFloat(String(t.total || 0));
            }

            if (pageTrades.length < PAGE_SIZE) break;

            if (page === MAX_PAGES - 1) {
              truncated = true;
            }
          }

          if (open === null || close === null || !isFinite(high) || !isFinite(low)) {
            // No valid trades in bucket -> flat candle
            open = currentPrice;
            close = currentPrice;
            high = currentPrice;
            low = currentPrice;
            volume = 0;
            tradeCount = 0;
            truncated = false;
          }

          // Idempotent write: upsert prevents duplicate-key errors when multiple ticks overlap
          const payload = {
            token_id: token.id,
            timeframe,
            timestamp: bucketStart.toISOString(),
            open_price: open,
            high_price: high,
            low_price: low,
            close_price: close,
            volume,
          };

          const { error: upsertError } = await supabaseClient
            .from('candles')
            .upsert(payload, { onConflict: 'token_id,timeframe,timestamp' });

          if (upsertError) {
            console.error(`[Candle Generator] ${token.symbol} ${timeframe} upsert error:`, upsertError);
            continue;
          }

          candleResults.push({ timeframe, action: 'upserted', trades: tradeCount, truncated });
        } catch (err) {
          console.error(`[Candle Generator] ${token.symbol} ${timeframe} error:`, err);
        }
      }

      results.push({
        token: token.symbol,
        price: currentPrice,
        candles: candleResults,
      });

      console.log(`[Candle Generator] ${token.symbol}: upserted ${candleResults.length} candles (from trades)`);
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
