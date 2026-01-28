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

    // Keep this list small + deterministic to avoid "algo fights".
    // Order matters:
    // 1) Market maker refreshes depth + (optional) wash trade
    // 2) Matching engine matches any crossed orders
    // 3) Candle generator syncs candles to the latest price (does NOT move price)
    const pipeline = [
      'smart-market-maker',
      'trading-engine',
      'candle-generator',
    ];

    const results: Record<string, any> = {};

    for (const funcName of pipeline) {
      const t0 = Date.now();
      const { data, error } = await supabaseAdmin.functions.invoke(funcName, {
        body: { source: 'init-trading' },
      });

      if (error) {
        console.error(`[Init Trading] ${funcName} error:`, error);
        results[funcName] = { ok: false, error: String(error) };
      } else {
        results[funcName] = { ok: true, ms: Date.now() - t0, data };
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
