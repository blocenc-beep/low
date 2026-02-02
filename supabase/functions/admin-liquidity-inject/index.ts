import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get auth token
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get user from token
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify admin role
    const { data: adminRole, error: roleError } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .maybeSingle();

    if (roleError || !adminRole) {
      console.log(`[Admin Liquidity] Unauthorized attempt by user ${user.id}`);
      return new Response(
        JSON.stringify({ error: 'Unauthorized - Admin access required' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse request body
    const { token_id, usdt_amount, token_amount } = await req.json();

    if (!token_id) {
      return new Response(
        JSON.stringify({ error: 'Token ID is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const usdtToInject = parseFloat(usdt_amount) || 0;
    const tokenToInject = parseFloat(token_amount) || 0;

    if (usdtToInject <= 0 && tokenToInject <= 0) {
      return new Response(
        JSON.stringify({ error: 'At least one amount must be greater than 0' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[Admin Liquidity] Admin ${user.id} injecting $${usdtToInject} USDT + ${tokenToInject} tokens to token ${token_id}`);

    // Verify token exists
    const { data: tokenData, error: tokenError } = await supabase
      .from('tokens')
      .select('id, symbol, name')
      .eq('id', token_id)
      .single();

    if (tokenError || !tokenData) {
      return new Response(
        JSON.stringify({ error: 'Token not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get or create bot pool for this token
    let { data: pool, error: poolError } = await supabase
      .from('bot_pools')
      .select('*')
      .eq('token_id', token_id)
      .single();

    if (poolError || !pool) {
      // Create new pool
      const { data: newPool, error: createError } = await supabase
        .from('bot_pools')
        .insert({
          token_id: token_id,
          usdt_balance: 0,
          token_balance: 0,
          total_deposited: 0,
          total_withdrawn: 0
        })
        .select()
        .single();

      if (createError) {
        console.error('[Admin Liquidity] Failed to create pool:', createError);
        return new Response(
          JSON.stringify({ error: 'Failed to create bot pool' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      pool = newPool;
    }

    // Update pool balances
    const { error: poolUpdateError } = await supabase
      .from('bot_pools')
      .update({
        usdt_balance: (pool.usdt_balance || 0) + usdtToInject,
        token_balance: (pool.token_balance || 0) + tokenToInject,
        total_deposited: (pool.total_deposited || 0) + usdtToInject,
        updated_at: new Date().toISOString()
      })
      .eq('id', pool.id);

    if (poolUpdateError) {
      console.error('[Admin Liquidity] Failed to update pool:', poolUpdateError);
      return new Response(
        JSON.stringify({ error: 'Failed to update pool balance' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get all bots for this token
    const { data: bots, error: botsError } = await supabase
      .from('market_maker_bots')
      .select('*')
      .eq('token_id', token_id);

    if (botsError) {
      console.error('[Admin Liquidity] Failed to fetch bots:', botsError);
    }

    let botsFunded = 0;

    // Allocate equally among bots
    if (bots && bots.length > 0) {
      const usdtPerBot = usdtToInject / bots.length;
      const tokenPerBot = tokenToInject / bots.length;

      for (const bot of bots) {
        const { error: botUpdateError } = await supabase
          .from('market_maker_bots')
          .update({
            usdt_balance: (bot.usdt_balance || 0) + usdtPerBot,
            token_balance: (bot.token_balance || 0) + tokenPerBot
          })
          .eq('id', bot.id);

        if (!botUpdateError) {
          botsFunded++;
        } else {
          console.error(`[Admin Liquidity] Failed to update bot ${bot.id}:`, botUpdateError);
        }
      }

      console.log(`[Admin Liquidity] Funded ${botsFunded}/${bots.length} bots with $${usdtPerBot.toFixed(2)} USDT + ${tokenPerBot.toFixed(4)} tokens each`);
    }

    // Log transaction
    await supabase
      .from('bot_pool_transactions')
      .insert({
        pool_id: pool.id,
        transaction_type: 'admin_inject',
        amount: usdtToInject,
        asset_type: 'mixed',
        description: `Admin injected $${usdtToInject.toFixed(2)} USDT + ${tokenToInject.toFixed(4)} ${tokenData.symbol} tokens`
      });

    console.log(`[Admin Liquidity] SUCCESS: Injected $${usdtToInject} + ${tokenToInject} ${tokenData.symbol} to ${botsFunded} bots`);

    return new Response(
      JSON.stringify({
        success: true,
        injected_usdt: usdtToInject,
        injected_tokens: tokenToInject,
        token_symbol: tokenData.symbol,
        bots_funded: botsFunded,
        pool_id: pool.id
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[Admin Liquidity] Error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
