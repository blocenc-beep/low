import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// Minimum gap between runs (prevents double-ticks from cron or multiple sources)
const MIN_GAP_MS = 25000; // 25 seconds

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

    // ============== DOUBLE-TICK PROTECTION ==============
    // Prevents multiple concurrent runs (cron + any stale client calls)
    const lastRunKey = 'trading_last_run';
    
    const { data: lastRunData } = await supabaseAdmin
      .from('admin_settings')
      .select('setting_value, updated_at')
      .eq('setting_key', lastRunKey)
      .single();

    const now = Date.now();
    const lastRunTime = lastRunData?.setting_value?.timestamp || 0;

    if (now - lastRunTime < MIN_GAP_MS) {
      console.log(`[Init Trading] Skipped - last run ${now - lastRunTime}ms ago (min gap: ${MIN_GAP_MS}ms)`);
      return new Response(JSON.stringify({ 
        skipped: true, 
        reason: 'too_soon',
        lastRunMs: now - lastRunTime,
        minGapMs: MIN_GAP_MS
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Update last run timestamp (atomic via upsert)
    await supabaseAdmin
      .from('admin_settings')
      .upsert({ 
        setting_key: lastRunKey, 
        setting_value: { timestamp: now },
        description: 'Last trading tick timestamp for double-run protection'
      }, { onConflict: 'setting_key' });

    // ============== TRADING ENGINE PIPELINE ==============
    // Order matters for proper market simulation:
    // 1) Smart Market Maker: GBM price updates, dense order book, inventory management
    // 2) Trading Engine: Match orders with flash crash protection
    // 3) AI Traders: Human-like trading behavior (personality-based)
    // 4) Candle Generator: Sync candles to latest price (doesn't move price)
    const pipeline = [
      'smart-market-maker',
      'trading-engine',
      'ai-traders',
      'candle-generator',
    ];

    const results: Record<string, unknown> = {};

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
      durationMs: Date.now() - start,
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
