import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get admin from auth header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authToken = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(authToken);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check admin role
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .single();

    if (!roleData) {
      return new Response(JSON.stringify({ error: 'Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { requestId } = await req.json();

    console.log(`[Approve Token] Admin ${user.id} approving request ${requestId}`);

    // Get the pending request
    const { data: request, error: reqError } = await supabase
      .from('token_requests')
      .select('*')
      .eq('id', requestId)
      .eq('status', 'pending')
      .single();

    if (reqError || !request) {
      return new Response(JSON.stringify({ error: 'Request not found or already processed' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Calculate token values
    const totalSupply = request.total_supply;
    const marketCapValue = request.market_cap;
    const ownerPercent = request.owner_reserve_percent || 0;
    const botPercentValue = request.bot_percent || 0;
    const marketPrice = totalSupply > 0 ? marketCapValue / totalSupply : 0;
    
    const ownerTokens = (totalSupply * ownerPercent) / 100;
    const circulatingSupply = totalSupply - ownerTokens;
    const botTokens = (totalSupply * botPercentValue) / 100;
    const botUsdt = (marketCapValue * botPercentValue) / 100;

    // Create the token with default trending_growth personality
    const defaultAlgorithmConfig = {
      ...(request.algorithm_config || {}),
      default_personality: 'trending_growth',
      volatility_factor: 1.2,  // trending_growth volatility
      algorithm_version: 'v2-growth',
      market_state: {
        sentiment: 0.1,  // Slight bullish start
        trend: 0.1,
        volatility: 0.02,
        cumulativeGains: 0,
        consecutiveUp: 0,
        consecutiveDown: 0,
      }
    };

    const { data: newToken, error: tokenError } = await supabase
      .from('tokens')
      .insert({
        name: request.name,
        symbol: request.symbol,
        total_supply: totalSupply,
        circulating_supply: circulatingSupply,
        liquidity: 0,
        market_cap: marketCapValue,
        current_price: marketPrice,
        market_price: marketPrice,
        owner_reserve: ownerTokens,
        creator_id: request.user_id,
        status: 'listed',
        algorithm_config: defaultAlgorithmConfig,
        bot_token_allocation_percent: botPercentValue,
        bot_initial_liquidity_usdt: botUsdt,
        logo_url: request.logo_url,
      })
      .select()
      .single();

    if (tokenError) {
      console.error('[Approve Token] Error creating token:', tokenError);
      throw tokenError;
    }

    console.log(`[Approve Token] Token ${newToken.symbol} created with ID ${newToken.id}`);

    // Create holding for owner if they have reserve
    if (ownerTokens > 0) {
      await supabase
        .from('holdings')
        .insert({
          user_id: request.user_id,
          token_id: newToken.id,
          amount: ownerTokens,
          buy_price: marketPrice,
        });
      console.log(`[Approve Token] Created holding of ${ownerTokens} tokens for owner`);
    }

    // Initialize bot pool and market maker bots if bot % is set
    if (botPercentValue > 0) {
      try {
        const botCount = 8; // Standard 8 bots per token
        const tokenPerBot = botTokens / botCount;
        const usdtPerBot = botUsdt / botCount;

        // 1. Create bot_pools entry FIRST
        const { data: pool, error: poolError } = await supabase
          .from('bot_pools')
          .insert({
            token_id: newToken.id,
            usdt_balance: botUsdt,
            token_balance: botTokens,
            total_deposited: botUsdt,
            total_withdrawn: 0,
            max_usdt_per_trade: Math.min(500, usdtPerBot * 0.2),
            max_token_per_trade: Math.min(500, tokenPerBot * 0.2),
          })
          .select()
          .single();

        if (poolError) throw poolError;
        console.log(`[Approve Token] Created pool with $${botUsdt} USDT + ${botTokens} tokens`);

        // 2. Create market_maker_bots entries
        const botInserts = [];
        for (let i = 1; i <= botCount; i++) {
          botInserts.push({
            token_id: newToken.id,
            bot_index: i,
            token_balance: tokenPerBot,
            usdt_balance: usdtPerBot,
            inventory_ratio: 0.5,
            status: 'active',
            pool_id: pool.id,
            auto_funding_enabled: true,
            min_usdt_threshold: Math.max(10, usdtPerBot * 0.1),
            max_funding_request: Math.max(50, usdtPerBot * 0.5),
          });
        }

        const { error: botsError } = await supabase
          .from('market_maker_bots')
          .insert(botInserts);
        
        if (botsError) throw botsError;
        console.log(`[Approve Token] Created ${botCount} market maker bots linked to pool ${pool.id}`);
        
      } catch (botError) {
        console.error('[Approve Token] Error creating bot pool:', botError);
        // Continue anyway - can be set up later via Token Admin
      }
    }

    // Update request status to approved
    const { error: updateError } = await supabase
      .from('token_requests')
      .update({ 
        status: 'approved',
        reviewed_by: user.id,
        admin_notes: 'Approved by admin'
      })
      .eq('id', requestId);

    if (updateError) {
      console.error('[Approve Token] Error updating request status:', updateError);
    }

    // Log audit
    await supabase.from('admin_audit_logs').insert({
      admin_id: user.id,
      action_type: 'token_approval',
      target_table: 'token_requests',
      target_id: requestId,
      new_value: {
        token_id: newToken.id,
        symbol: newToken.symbol,
        market_cap: marketCapValue
      }
    });

    console.log(`[Approve Token] Successfully approved ${newToken.symbol}`);

    return new Response(JSON.stringify({ 
      success: true, 
      token_id: newToken.id,
      symbol: newToken.symbol
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    console.error('[Approve Token] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
