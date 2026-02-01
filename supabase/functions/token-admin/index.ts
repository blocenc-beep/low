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
        .insert({ 
          token_id, 
          usdt_balance: 0,
          token_balance: 0,
          max_usdt_per_trade: 100,
          max_token_per_trade: 500,
        })
        .select()
        .single();
      
      if (createError) throw createError;
      pool = newPool;
    }

    switch (action) {
      // ============== USDT DEPOSIT ==============
      case 'deposit_pool': {
        if (!amount || amount <= 0) {
          return new Response(JSON.stringify({ error: 'Invalid amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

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

        await supabase
          .from('profiles')
          .update({ balance: profile.balance - amount })
          .eq('id', userId);

        await supabase
          .from('bot_pools')
          .update({ 
            usdt_balance: pool.usdt_balance + amount,
            total_deposited: (pool.total_deposited || 0) + amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'deposit',
            amount,
            asset_type: 'usdt',
            description: `USDT deposited by owner`
          });

        console.log(`[Token Admin] Deposited $${amount} USDT to pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, deposited: amount, asset: 'usdt' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ============== USDT WITHDRAW ==============
      case 'withdraw_pool': {
        if (!amount || amount <= 0) {
          return new Response(JSON.stringify({ error: 'Invalid amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (pool.usdt_balance < amount) {
          return new Response(JSON.stringify({ error: 'Insufficient pool USDT balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .single();

        await supabase
          .from('profiles')
          .update({ balance: (profile?.balance || 0) + amount })
          .eq('id', userId);

        await supabase
          .from('bot_pools')
          .update({ 
            usdt_balance: pool.usdt_balance - amount,
            total_withdrawn: (pool.total_withdrawn || 0) + amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'withdraw',
            amount,
            asset_type: 'usdt',
            description: `USDT withdrawn by owner`
          });

        console.log(`[Token Admin] Withdrew $${amount} USDT from pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, withdrawn: amount, asset: 'usdt' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ============== TOKEN DEPOSIT (NEW) ==============
      case 'deposit_token': {
        if (!amount || amount <= 0) {
          return new Response(JSON.stringify({ error: 'Invalid amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Check owner_reserve
        const ownerReserve = parseFloat(String(tokenData.owner_reserve || 0));
        if (ownerReserve < amount) {
          return new Response(JSON.stringify({ error: 'Insufficient owner reserve' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Deduct from owner_reserve
        await supabase
          .from('tokens')
          .update({ owner_reserve: ownerReserve - amount })
          .eq('id', token_id);

        // Add to pool token_balance
        await supabase
          .from('bot_pools')
          .update({ 
            token_balance: (pool.token_balance || 0) + amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'deposit',
            amount,
            asset_type: 'token',
            description: `${amount.toFixed(2)} tokens deposited from owner reserve`
          });

        console.log(`[Token Admin] Deposited ${amount} tokens to pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, deposited: amount, asset: 'token' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ============== TOKEN WITHDRAW (NEW) ==============
      case 'withdraw_token': {
        if (!amount || amount <= 0) {
          return new Response(JSON.stringify({ error: 'Invalid amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const poolTokenBalance = pool.token_balance || 0;
        if (poolTokenBalance < amount) {
          return new Response(JSON.stringify({ error: 'Insufficient pool token balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Deduct from pool
        await supabase
          .from('bot_pools')
          .update({ 
            token_balance: poolTokenBalance - amount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        // Add to owner_reserve
        const ownerReserve = parseFloat(String(tokenData.owner_reserve || 0));
        await supabase
          .from('tokens')
          .update({ owner_reserve: ownerReserve + amount })
          .eq('id', token_id);

        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'withdraw',
            amount,
            asset_type: 'token',
            description: `${amount.toFixed(2)} tokens withdrawn to owner reserve`
          });

        console.log(`[Token Admin] Withdrew ${amount} tokens from pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, withdrawn: amount, asset: 'token' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ============== SET TRADE LIMITS (NEW) ==============
      case 'set_trade_limits': {
        const { max_usdt_per_trade, max_token_per_trade } = body;
        
        const updates: any = { updated_at: new Date().toISOString() };
        
        if (max_usdt_per_trade !== undefined && max_usdt_per_trade > 0) {
          updates.max_usdt_per_trade = max_usdt_per_trade;
        }
        if (max_token_per_trade !== undefined && max_token_per_trade > 0) {
          updates.max_token_per_trade = max_token_per_trade;
        }

        await supabase
          .from('bot_pools')
          .update(updates)
          .eq('id', pool.id);

        console.log(`[Token Admin] Updated trade limits for pool ${pool.id}`);

        return new Response(JSON.stringify({ success: true, updated: updates }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ============== SET PREMARKET (NEW) ==============
      case 'set_premarket': {
        const { premarket_price, premarket_amount, premarket_end_date, activate } = body;
        
        const updates: Record<string, unknown> = {};
        
        if (premarket_price !== undefined && premarket_price > 0) {
          updates.premarket_price = premarket_price;
        }
        if (premarket_amount !== undefined && premarket_amount > 0) {
          updates.premarket_amount = premarket_amount;
        }
        if (premarket_end_date !== undefined) {
          updates.premarket_end_date = premarket_end_date;
        }
        if (activate !== undefined) {
          updates.status = activate ? 'active' : 'premarket';
          if (activate && tokenData.premarket_price) {
            updates.current_price = tokenData.premarket_price;
            updates.market_cap = parseFloat(String(tokenData.premarket_price || 0)) * parseFloat(String(tokenData.total_supply || 0));
          }
        }

        if (Object.keys(updates).length > 0) {
          await supabase
            .from('tokens')
            .update(updates)
            .eq('id', token_id);

          console.log(`[Token Admin] Updated pre-market settings for token ${token_id}:`, updates);
        }

        return new Response(JSON.stringify({ success: true, updated: updates }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ============== ADD BOTS ==============
      case 'add_bots': {
        const botCount = Math.min(Math.max(count || 1, 1), 10);

        const { data: existingBots } = await supabase
          .from('market_maker_bots')
          .select('bot_index')
          .eq('token_id', token_id)
          .order('bot_index', { ascending: false })
          .limit(1);

        const startIndex = (existingBots?.[0]?.bot_index || 0) + 1;

        const allocationPerBot = Math.min(pool.usdt_balance / botCount / 2, 500);
        const tokenPrice = tokenData.current_price || 1;
        const tokenAllocationPerBot = Math.min((pool.token_balance || 0) / botCount / 2, allocationPerBot / tokenPrice);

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

        console.log(`[Token Admin] Added ${botCount} bots for token ${token_id}`);

        return new Response(JSON.stringify({ success: true, bots_added: botCount }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ============== FUND BOT ==============
      case 'fund_bot': {
        const { bot_id, requested_amount } = body;

        if (!bot_id || !requested_amount) {
          return new Response(JSON.stringify({ error: 'Missing bot_id or requested_amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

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

        if (bot.usdt_balance >= bot.min_usdt_threshold) {
          return new Response(JSON.stringify({ error: 'Bot does not need funding' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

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

        await supabase
          .from('market_maker_bots')
          .update({ usdt_balance: bot.usdt_balance + fundingAmount })
          .eq('id', bot_id);

        await supabase
          .from('bot_pools')
          .update({ 
            usdt_balance: pool.usdt_balance - fundingAmount,
            updated_at: new Date().toISOString()
          })
          .eq('id', pool.id);

        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'bot_usage',
            amount: fundingAmount,
            asset_type: 'usdt',
            description: `Auto-funded Bot #${bot.bot_index}`,
            bot_id: bot_id
          });

        console.log(`[Token Admin] Auto-funded Bot #${bot.bot_index} with $${fundingAmount}`);

        return new Response(JSON.stringify({ success: true, funded: fundingAmount }), {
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
