import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    const start = Date.now();
    console.log('[Init Trading] Tick start');

    // ============== TRADING ENGINE PIPELINE ==============
    // Order matters for proper market simulation:
    // 1) Smart Market Maker: GBM price updates, dense order book, inventory management
    // 2) Trading Engine: Match orders with flash crash protection
    // 3) AI Traders: Human-like trading behavior (personality-based)
    // 4) Candle Generator: Sync candles to latest price (doesn't move price)
    //
    // NOTE: Coin Flip runs on separate endpoint - no interference with trading
    const pipeline = [
      'smart-market-maker',  // GBM + Gap Filling + Inventory Skewing
      'trading-engine',       // Best Execution + Price Band Protection
      'ai-traders',           // Human-like trading personalities
      'candle-generator',     // OHLC candle sync
    ];

    const results: Record<string, any> = {};

    for (const funcName of pipeline) {
      const t0 = Date.now();
      try {
        const { data, error } = await supabaseAdmin.functions.invoke(funcName, {
          body: { source: 'init-trading' },
        });

        if (error) {
          console.error(`[Init Trading] ${funcName} error:`, error);
          results[funcName] = { ok: false, error: String(error), ms: Date.now() - t0 };
        } else {
          results[funcName] = { ok: true, ms: Date.now() - t0, data };
        }
      } catch (funcError) {
        console.error(`[Init Trading] ${funcName} exception:`, funcError);
        results[funcName] = { ok: false, error: String(funcError), ms: Date.now() - t0 };
      }
    }

    console.log(`[Init Trading] Tick complete in ${Date.now() - start}ms`);

    return new Response(JSON.stringify({
      success: true,
      pipeline,
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error initializing trading:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
