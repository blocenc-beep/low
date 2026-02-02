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

    // Get user from auth header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userId = user.id;
    const body = await req.json();
    const { action, token_id, amount, count } = body;

    console.log(`[Token Admin] Action: ${action}, Token: ${token_id}, User: ${userId}`);

    // Verify user owns this token
    const { data: tokenData, error: tokenError } = await supabase
      .from('tokens')
      .select('*')
      .eq('id', token_id)
      .single();

    if (tokenError || !tokenData) {
      return new Response(JSON.stringify({ error: 'Token not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (tokenData.creator_id !== userId) {
      return new Response(JSON.stringify({ error: 'Not authorized - you are not the token owner' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get or create bot pool
    let { data: pool } = await supabase
      .from('bot_pools')
      .select('*')
      .eq('token_id', token_id)
      .single();

    if (!pool) {
      const { data: newPool, error: createError } = await supabase
        .from('bot_pools')
        .insert({ token_id, usdt_balance: 0 })
        .select()
        .single();
      
      if (createError) throw createError;
      pool = newPool;
    }

    switch (action) {
      case 'deposit_pool': {
        if (!amount || amount <= 0) {
          return new Response(JSON.stringify({ error: 'Invalid amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Get user balance
        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .single();

        if (!profile || profile.balance < amount) {
          return new Response(JSON.stringify({ error: 'Insufficient balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Deduct from user
        await supabase
          .from('profiles')
          .update({ balance: profile.balance - amount })
          .eq('id', userId);

        // Add to pool
        await supabase
          .from('bot_pools')
          .update({ 
            usdt_balance: pool.usdt_balance + amount,
            total_deposited: (pool.total_deposited || 0) + amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'deposit',
            amount,
            description: `Deposited by owner`
          });

        console.log(`[Token Admin] Deposited $${amount} to pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, deposited: amount }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'withdraw_pool': {
        if (!amount || amount <= 0) {
          return new Response(JSON.stringify({ error: 'Invalid amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (pool.usdt_balance < amount) {
          return new Response(JSON.stringify({ error: 'Insufficient pool balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Get user profile
        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .single();

        // Add to user
        await supabase
          .from('profiles')
          .update({ balance: (profile?.balance || 0) + amount })
          .eq('id', userId);

        // Deduct from pool
        await supabase
          .from('bot_pools')
          .update({ 
            usdt_balance: pool.usdt_balance - amount,
            total_withdrawn: (pool.total_withdrawn || 0) + amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'withdraw',
            amount,
            description: `Withdrawn by owner`
          });

        console.log(`[Token Admin] Withdrew $${amount} from pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, withdrawn: amount }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'add_bots': {
        const botCount = Math.min(Math.max(count || 1, 1), 10); // 1-10 bots

        // Get current max bot index
        const { data: existingBots } = await supabase
          .from('market_maker_bots')
          .select('bot_index')
          .eq('token_id', token_id)
          .order('bot_index', { ascending: false })
          .limit(1);

        const startIndex = (existingBots?.[0]?.bot_index || 0) + 1;

        // Calculate initial allocation from pool
        const allocationPerBot = Math.min(pool.usdt_balance / botCount / 2, 500); // Max $500 per bot
        const tokenPrice = tokenData.current_price || 1;
        const tokenAllocationPerBot = allocationPerBot / tokenPrice;

        const newBots = [];
        for (let i = 0; i < botCount; i++) {
          newBots.push({
            token_id,
            bot_index: startIndex + i,
            pool_id: pool.id,
            token_balance: tokenAllocationPerBot,
            usdt_balance: allocationPerBot,
            status: 'active',
            auto_funding_enabled: true,
            min_usdt_threshold: 100,
            max_funding_request: 500,
          });
        }

        const { error: insertError } = await supabase
          .from('market_maker_bots')
          .insert(newBots);

        if (insertError) throw insertError;

        // Deduct from pool
        const totalDeducted = allocationPerBot * botCount * 2;
        if (totalDeducted > 0 && totalDeducted <= pool.usdt_balance) {
          await supabase
            .from('bot_pools')
            .update({ 
              usdt_balance: pool.usdt_balance - totalDeducted,
              updated_at: new Date().toISOString()
            })
            .eq('id', pool.id);

          await supabase
            .from('bot_pool_transactions')
            .insert({
              pool_id: pool.id,
              transaction_type: 'bot_usage',
              amount: totalDeducted,
              description: `Initial allocation for ${botCount} new bot(s)`
            });
        }

        console.log(`[Token Admin] Added ${botCount} bots for token ${token_id}`);

        return new Response(JSON.stringify({ success: true, bots_added: botCount }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'fund_bot': {
        // Auto-funding logic - called by smart market maker
        const { bot_id, requested_amount } = body;

        if (!bot_id || !requested_amount) {
          return new Response(JSON.stringify({ error: 'Missing bot_id or requested_amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Get bot
        const { data: bot } = await supabase
          .from('market_maker_bots')
          .select('*')
          .eq('id', bot_id)
          .single();

        if (!bot || !bot.auto_funding_enabled) {
          return new Response(JSON.stringify({ error: 'Bot not found or auto-funding disabled' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Check if bot needs funding
        if (bot.usdt_balance >= bot.min_usdt_threshold) {
          return new Response(JSON.stringify({ error: 'Bot does not need funding' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Calculate funding amount (min of requested, max allowed, and pool balance)
        const fundingAmount = Math.min(
          requested_amount,
          bot.max_funding_request,
          pool.usdt_balance
        );

        if (fundingAmount <= 0) {
          return new Response(JSON.stringify({ error: 'Insufficient pool balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Fund the bot
        await supabase
          .from('market_maker_bots')
          .update({ usdt_balance: bot.usdt_balance + fundingAmount })
          .eq('id', bot_id);

        // Deduct from pool
        await supabase
          .from('bot_pools')
          .update({ 
            usdt_balance: pool.usdt_balance - fundingAmount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'bot_usage',
            amount: fundingAmount,
            description: `Auto-funded Bot #${bot.bot_index}`,
            bot_id: bot_id
          });

        console.log(`[Token Admin] Auto-funded Bot #${bot.bot_index} with $${fundingAmount}`);

        return new Response(JSON.stringify({ success: true, funded: fundingAmount }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'deposit_token': {
        if (!amount || amount <= 0) {
          return new Response(JSON.stringify({ error: 'Invalid amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Get user's token holding
        const { data: holding } = await supabase
          .from('holdings')
          .select('amount')
          .eq('user_id', userId)
          .eq('token_id', token_id)
          .single();

        if (!holding || holding.amount < amount) {
          return new Response(JSON.stringify({ error: 'Insufficient token balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Deduct from holdings
        await supabase
          .from('holdings')
          .update({ amount: holding.amount - amount })
          .eq('user_id', userId)
          .eq('token_id', token_id);

        // Add to pool
        await supabase
          .from('bot_pools')
          .update({ 
            token_balance: (pool.token_balance || 0) + amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'token_deposit',
            amount,
            asset_type: 'token',
            description: 'Token deposited by owner'
          });

        console.log(`[Token Admin] Deposited ${amount} tokens to pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, deposited_tokens: amount }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'withdraw_token': {
        if (!amount || amount <= 0 || amount > (pool.token_balance || 0)) {
          return new Response(JSON.stringify({ error: 'Invalid amount or insufficient pool token balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Get or create holding
        let { data: holding } = await supabase
          .from('holdings')
          .select('*')
          .eq('user_id', userId)
          .eq('token_id', token_id)
          .maybeSingle();

        if (!holding) {
          // Create new holding
          const { error: insertError } = await supabase.from('holdings').insert({
            user_id: userId,
            token_id: token_id,
            amount: 0,
            buy_price: tokenData.current_price || 0
          });
          if (insertError) throw insertError;
          holding = { amount: 0 };
        }

        // Add to holdings
        await supabase
          .from('holdings')
          .update({ amount: (holding.amount || 0) + amount })
          .eq('user_id', userId)
          .eq('token_id', token_id);

        // Deduct from pool
        await supabase
          .from('bot_pools')
          .update({ 
            token_balance: (pool.token_balance || 0) - amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'token_withdraw',
            amount,
            asset_type: 'token',
            description: 'Token withdrawn by owner'
          });

        console.log(`[Token Admin] Withdrew ${amount} tokens from pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, withdrawn_tokens: amount }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        return new Response(JSON.stringify({ error: 'Unknown action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
  } catch (error: unknown) {
    console.error('[Token Admin] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
