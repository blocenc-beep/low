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
    const { action, token_id, bot_id, usd_amount, token_amount } = body;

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

    // Get user's current balance and holdings
    const { data: profile } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', userId)
      .single();
    
    const userBalance = profile?.balance || 0;

    const { data: holding } = await supabase
      .from('holdings')
      .select('amount')
      .eq('user_id', userId)
      .eq('token_id', token_id)
      .maybeSingle();
    
    const userTokenHolding = holding?.amount || 0;

    // Get or create bot pool
    let { data: pool } = await supabase
      .from('bot_pools')
      .select('*')
      .eq('token_id', token_id)
      .maybeSingle();

    if (!pool) {
      const { data: newPool, error: createError } = await supabase
        .from('bot_pools')
        .insert({ token_id, usdt_balance: 0, token_balance: 0 })
        .select()
        .single();
      
      if (createError) throw createError;
      pool = newPool;
    }

    switch (action) {
      // Fund ALL bots equally from owner's balance
      case 'fund_all_bots': {
        const usdAmt = parseFloat(usd_amount) || 0;
        const tokenAmt = parseFloat(token_amount) || 0;

        if (usdAmt <= 0 && tokenAmt <= 0) {
          return new Response(JSON.stringify({ error: 'Must provide USD or token amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (usdAmt > userBalance) {
          return new Response(JSON.stringify({ error: 'Insufficient USD balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (tokenAmt > userTokenHolding) {
          return new Response(JSON.stringify({ error: 'Insufficient token balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Get all bots for this token
        const { data: allBots } = await supabase
          .from('market_maker_bots')
          .select('id, bot_index, usdt_balance, token_balance')
          .eq('token_id', token_id);

        if (!allBots || allBots.length === 0) {
          return new Response(JSON.stringify({ error: 'No bots found for this token' }), {
            status: 404,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const botCount = allBots.length;
        const usdPerBot = usdAmt / botCount;
        const tokenPerBot = tokenAmt / botCount;

        // Deduct from owner's USD balance
        if (usdAmt > 0) {
          await supabase
            .from('profiles')
            .update({ balance: userBalance - usdAmt })
            .eq('id', userId);
        }

        // Deduct from owner's token holding
        if (tokenAmt > 0) {
          const newHolding = userTokenHolding - tokenAmt;
          if (newHolding <= 0.00000001) {
            await supabase
              .from('holdings')
              .delete()
              .eq('user_id', userId)
              .eq('token_id', token_id);
          } else {
            await supabase
              .from('holdings')
              .update({ amount: newHolding })
              .eq('user_id', userId)
              .eq('token_id', token_id);
          }
        }

        // Fund each bot equally
        for (const bot of allBots) {
          await supabase
            .from('market_maker_bots')
            .update({
              usdt_balance: (bot.usdt_balance || 0) + usdPerBot,
              token_balance: (bot.token_balance || 0) + tokenPerBot,
              status: 'active'
            })
            .eq('id', bot.id);
        }

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'owner_fund_all',
            amount: usdAmt,
            asset_type: 'mixed',
            description: `Owner funded ALL ${botCount} bots: $${usdPerBot.toFixed(2)} USD + ${tokenPerBot.toFixed(4)} tokens each`
          });

        console.log(`[Token Admin] Funded ALL ${botCount} bots: $${usdPerBot.toFixed(2)} USD + ${tokenPerBot.toFixed(4)} tokens each`);

        return new Response(JSON.stringify({ 
          success: true, 
          bots_funded: botCount,
          usd_per_bot: usdPerBot,
          token_per_bot: tokenPerBot
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Fund existing bot from owner's balance
      case 'fund_bot_from_owner': {
        const usdAmt = parseFloat(usd_amount) || 0;
        const tokenAmt = parseFloat(token_amount) || 0;

        if (usdAmt <= 0 && tokenAmt <= 0) {
          return new Response(JSON.stringify({ error: 'Must provide USD or token amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (usdAmt > userBalance) {
          return new Response(JSON.stringify({ error: 'Insufficient USD balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (tokenAmt > userTokenHolding) {
          return new Response(JSON.stringify({ error: 'Insufficient token balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Get the bot
        const { data: bot } = await supabase
          .from('market_maker_bots')
          .select('*')
          .eq('id', bot_id)
          .eq('token_id', token_id)
          .single();

        if (!bot) {
          return new Response(JSON.stringify({ error: 'Bot not found' }), {
            status: 404,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Deduct from owner's USD balance
        if (usdAmt > 0) {
          await supabase
            .from('profiles')
            .update({ balance: userBalance - usdAmt })
            .eq('id', userId);
        }

        // Deduct from owner's token holding
        if (tokenAmt > 0) {
          const newHolding = userTokenHolding - tokenAmt;
          if (newHolding <= 0.00000001) {
            await supabase
              .from('holdings')
              .delete()
              .eq('user_id', userId)
              .eq('token_id', token_id);
          } else {
            await supabase
              .from('holdings')
              .update({ amount: newHolding })
              .eq('user_id', userId)
              .eq('token_id', token_id);
          }
        }

        // Add to bot's balance (gradual release - bot will use slowly)
        await supabase
          .from('market_maker_bots')
          .update({
            usdt_balance: (bot.usdt_balance || 0) + usdAmt,
            token_balance: (bot.token_balance || 0) + tokenAmt,
            status: 'active'
          })
          .eq('id', bot_id);

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'owner_fund',
            amount: usdAmt,
            asset_type: 'mixed',
            description: `Owner funded Bot #${bot.bot_index}: $${usdAmt.toFixed(2)} USD + ${tokenAmt} tokens`
          });

        console.log(`[Token Admin] Funded Bot #${bot.bot_index}: $${usdAmt} USD, ${tokenAmt} tokens`);

        return new Response(JSON.stringify({ 
          success: true, 
          funded_usd: usdAmt,
          funded_token: tokenAmt
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Create new bot with initial liquidity from owner
      case 'create_bot_with_liquidity': {
        const usdAmt = parseFloat(usd_amount) || 0;
        const tokenAmt = parseFloat(token_amount) || 0;

        if (usdAmt <= 0 && tokenAmt <= 0) {
          return new Response(JSON.stringify({ error: 'Must provide USD or token amount' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (usdAmt > userBalance) {
          return new Response(JSON.stringify({ error: 'Insufficient USD balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (tokenAmt > userTokenHolding) {
          return new Response(JSON.stringify({ error: 'Insufficient token balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

      // Get next bot index - use MAX to avoid race conditions
      const { data: maxBot } = await supabase
        .from('market_maker_bots')
        .select('bot_index')
        .eq('token_id', token_id)
        .order('bot_index', { ascending: false })
        .limit(1);

      const nextIndex = (maxBot?.[0]?.bot_index || 0) + 1;
      
      // Check if bot with this index already exists
      const { data: existingBot } = await supabase
        .from('market_maker_bots')
        .select('id')
        .eq('token_id', token_id)
        .eq('bot_index', nextIndex)
        .maybeSingle();
      
      if (existingBot) {
        return new Response(JSON.stringify({ error: 'Bot already exists, try again' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

        // Deduct from owner's USD balance
        if (usdAmt > 0) {
          await supabase
            .from('profiles')
            .update({ balance: userBalance - usdAmt })
            .eq('id', userId);
        }

        // Deduct from owner's token holding
        if (tokenAmt > 0) {
          const newHolding = userTokenHolding - tokenAmt;
          if (newHolding <= 0.00000001) {
            await supabase
              .from('holdings')
              .delete()
              .eq('user_id', userId)
              .eq('token_id', token_id);
          } else {
            await supabase
              .from('holdings')
              .update({ amount: newHolding })
              .eq('user_id', userId)
              .eq('token_id', token_id);
          }
        }

        // Create new bot with liquidity
        const { data: newBot, error: botError } = await supabase
          .from('market_maker_bots')
          .insert({
            token_id,
            bot_index: nextIndex,
            pool_id: pool.id,
            token_balance: tokenAmt,
            usdt_balance: usdAmt,
            status: 'active',
            // Smart settings - bot will trade gradually
            auto_funding_enabled: false, // Owner manually funds
            min_usdt_threshold: 10,
            max_funding_request: 100,
            defensive_mode: true, // Prevents large trades
            trades_last_minute: 0
          })
          .select()
          .single();

        if (botError) throw botError;

        // Log transaction
        await supabase
          .from('bot_pool_transactions')
          .insert({
            pool_id: pool.id,
            transaction_type: 'bot_created',
            amount: usdAmt,
            asset_type: 'mixed',
            description: `Created Bot #${nextIndex}: $${usdAmt.toFixed(2)} USD + ${tokenAmt} tokens`,
            bot_id: newBot.id
          });

        console.log(`[Token Admin] Created Bot #${nextIndex} with $${usdAmt} USD, ${tokenAmt} tokens`);

        return new Response(JSON.stringify({ 
          success: true, 
          bot_id: newBot.id,
          bot_index: nextIndex,
          funded_usd: usdAmt,
          funded_token: tokenAmt
        }), {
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
    
    // Better error extraction
    let message = 'Unknown error';
    if (error instanceof Error) {
      message = error.message;
    } else if (typeof error === 'object' && error !== null) {
      // Supabase errors are objects with message property
      const errObj = error as { message?: string; details?: string; code?: string };
      message = errObj.message || errObj.details || JSON.stringify(error);
    } else if (typeof error === 'string') {
      message = error;
    }
    
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
