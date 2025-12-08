import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Human-like bot names
const BOT_NAMES = [
  'alex_69', 'moonboy420', 'crypto_king', 'jessica_trades', 'whale_hunter',
  'diamond_hands', 'lambo_soon', 'degen_trader', 'btc_maxi', 'eth_lover',
  'pump_master', 'hodl_gang', 'ape_strong', 'to_the_moon', 'buy_high_sell_low',
  'rekt_again', 'paper_hands', 'fomo_buyer', 'chad_trades', 'wojak_sad',
  'pepe_holder', 'shib_army', 'doge_fan', 'nft_flipper', 'defi_degen',
  'yield_farmer', 'liquidity_pro', 'gas_saver', 'rug_detector', 'early_bird',
  'late_fomo', 'swing_king', 'scalper_pro', 'whale_watcher', 'smart_money',
  'retail_andy', 'institution_larry', 'hedge_fund_henry', 'quant_queen', 'algo_master',
  'sarah_crypto', 'mike_trades', 'john_hodl', 'emma_defi', 'david_nft',
  'lisa_moon', 'chris_pump', 'anna_degen', 'tom_whale', 'kate_diamond'
];

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[AI Traders] Starting cycle...');

    // Get ALL tokens (listed and launch_pool)
    const { data: tokens } = await supabaseClient
      .from('tokens')
      .select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] Found ${tokens.length} tokens`);

    // Create bot traders if they don't exist - 600 bots
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%');

    let botUsers = existingBots || [];
    
    if (botUsers.length < 600) {
      console.log(`[AI Traders] Creating bots, current: ${botUsers.length}`);
      const botsToCreate = [];
      for (let i = botUsers.length; i < 600; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: Math.random() * 199200 + 800, // $800-$200k per bot
        });
      }
      
      if (botsToCreate.length > 0) {
        await supabaseClient.from('users').insert(botsToCreate);
        
        // Reload bots
        const { data: newBots } = await supabaseClient
          .from('users')
          .select('id, wallet_address, balance')
          .like('wallet_address', 'bot-%');
        botUsers = newBots || [];
      }
    }

    if (botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] ${botUsers.length} bots active`);

    // Batch operations
    const tradesInserts: any[] = [];
    const orderInserts: any[] = [];
    const orderCancels: string[] = [];
    const tokenUpdates: any[] = [];
    const holdingsUpdates: any[] = [];
    const balanceUpdates: any[] = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || token.market_price || 0.01));
      const isLaunchPool = token.status === 'launch_pool' && token.launch_pool_active;
      
      console.log(`[AI Traders] Processing ${token.symbol} (${token.status}), price: ${currentPrice}`);

      // Get existing open orders for this token
      const { data: existingOrders } = await supabaseClient
        .from('orders')
        .select('id, user_id, price, amount, side, is_bot')
        .eq('token_id', token.id)
        .eq('status', 'open');

      const botOrderCount = existingOrders?.filter(o => o.is_bot).length || 0;

      // ALWAYS create initial orders if less than 80
      if (botOrderCount < 80) {
        const ordersToCreate = Math.min(100, 150 - botOrderCount);
        console.log(`[AI Traders] Creating ${ordersToCreate} orders for ${token.symbol}`);
        
        for (let i = 0; i < ordersToCreate; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const side = Math.random() > 0.5 ? 'buy' : 'sell';
          
          // Spread: 70% tight (0.2-1%), 30% wider (1.5-4%)
          const spreadType = Math.random() < 0.7 ? 'tight' : 'wide';
          const spread = spreadType === 'tight' 
            ? Math.random() * 0.008 + 0.002
            : Math.random() * 0.025 + 0.015;
          
          const orderPrice = side === 'buy' 
            ? currentPrice * (1 - spread)
            : currentPrice * (1 + spread);
          
          // Minimum $100 USD value for bot orders
          const minTokens = 100 / orderPrice;
          const amount = minTokens + (Math.random() * minTokens * 2);

          orderInserts.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side,
            price: orderPrice,
            amount,
            is_bot: true,
            status: 'open',
          });
        }
      }

      // Cancel some random old orders (5% chance)
      if (existingOrders && existingOrders.length > 50 && Math.random() < 0.05) {
        const botOrders = existingOrders.filter(o => o.is_bot);
        const toCancel = botOrders.slice(0, Math.floor(Math.random() * 10) + 5);
        orderCancels.push(...toCancel.map(o => o.id));
      }

      // Get bot holdings for this token
      const { data: botHoldings } = await supabaseClient
        .from('holdings')
        .select('*')
        .eq('token_id', token.id)
        .in('user_id', botUsers.map(b => b.id));

      const holdingsMap = new Map();
      if (botHoldings) {
        botHoldings.forEach(h => {
          holdingsMap.set(h.user_id, {
            amount: parseFloat(String(h.amount)),
            buy_price: parseFloat(String(h.buy_price || 0)),
            id: h.id,
          });
        });
      }

      // Execute 3-12 trades per token per cycle
      const numTrades = Math.floor(Math.random() * 10) + 3;
      
      for (let t = 0; t < numTrades; t++) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const botBalance = parseFloat(String(bot.balance || 0));
        const holding = holdingsMap.get(bot.id);
        
        const canSell = holding && holding.amount > 0;
        const canBuy = botBalance > currentPrice * 10; // At least $10 worth
        
        if (!canBuy && !canSell) continue;
        
        // Determine side based on bot behavior
        let side: 'buy' | 'sell';
        if (canSell && canBuy) {
          if (holding) {
            const profitPercent = ((currentPrice - holding.buy_price) / (holding.buy_price || 1)) * 100;
            // Take profit > 15%, cut loss < -10%
            if (profitPercent > 15) {
              side = Math.random() > 0.3 ? 'sell' : 'buy'; // 70% sell
            } else if (profitPercent < -10) {
              side = Math.random() > 0.4 ? 'sell' : 'buy'; // 60% panic sell
            } else {
              side = Math.random() > 0.5 ? 'buy' : 'sell';
            }
          } else {
            side = Math.random() > 0.5 ? 'buy' : 'sell';
          }
        } else if (canBuy) {
          side = 'buy';
        } else {
          side = 'sell';
        }

        // Price movement (0.1% - 0.5%)
        const priceChange = Math.random() * 0.004 + 0.001;
        const newPrice = side === 'buy' 
          ? currentPrice * (1 + priceChange)
          : currentPrice * (1 - priceChange);
        
        // Amount: minimum $100 USD for bots
        const minAmount = 100 / newPrice;
        const maxAmount = side === 'sell' && holding 
          ? Math.min(holding.amount * 0.3, 500 / newPrice) // Sell max 30% of holdings
          : Math.min(botBalance * 0.1 / newPrice, 500 / newPrice); // Buy max 10% of balance
        
        const amount = Math.max(minAmount, Math.random() * maxAmount);
        const total = newPrice * amount;

        // Validate trade
        if (side === 'buy' && botBalance < total) continue;
        if (side === 'sell' && (!holding || holding.amount < amount)) continue;
        if (amount < minAmount) continue;

        tradesInserts.push({
          token_id: token.id,
          buyer_id: side === 'buy' ? bot.id : null,
          seller_id: side === 'sell' ? bot.id : null,
          price: newPrice,
          amount,
          total,
        });

        // Update holdings
        if (side === 'buy') {
          const newAmount = (holding?.amount || 0) + amount;
          const newAvgPrice = holding 
            ? ((holding.amount * holding.buy_price) + (amount * newPrice)) / newAmount
            : newPrice;
          
          holdingsUpdates.push({
            user_id: bot.id,
            token_id: token.id,
            amount: newAmount,
            buy_price: newAvgPrice,
            existing_id: holding?.id,
          });
          
          // Update bot balance (deduct)
          balanceUpdates.push({
            id: bot.id,
            change: -total,
          });
          
          // Update local ref
          holdingsMap.set(bot.id, {
            amount: newAmount,
            buy_price: newAvgPrice,
            id: holding?.id,
          });
        } else {
          const newAmount = (holding?.amount || 0) - amount;
          if (newAmount > 0.00000001) {
            holdingsUpdates.push({
              user_id: bot.id,
              token_id: token.id,
              amount: newAmount,
              buy_price: holding?.buy_price || newPrice,
              existing_id: holding?.id,
            });
            holdingsMap.set(bot.id, {
              amount: newAmount,
              buy_price: holding?.buy_price,
              id: holding?.id,
            });
          } else if (holding?.id) {
            holdingsUpdates.push({ delete_id: holding.id });
            holdingsMap.delete(bot.id);
          }
          
          // Update bot balance (add)
          balanceUpdates.push({
            id: bot.id,
            change: total,
          });
        }

        // Update token price
        const totalSupply = parseFloat(String(token.total_supply || 0));
        const marketCap = newPrice * totalSupply;

        tokenUpdates.push({
          id: token.id,
          current_price: newPrice,
          market_cap: marketCap,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
        });
      }
    }

    // EXECUTE ALL BATCHED OPERATIONS
    console.log(`[AI Traders] Executing: ${tradesInserts.length} trades, ${orderInserts.length} orders, ${orderCancels.length} cancels`);

    if (orderCancels.length > 0) {
      await supabaseClient.from('orders').delete().in('id', orderCancels);
    }

    if (orderInserts.length > 0) {
      // Insert in batches of 50
      for (let i = 0; i < orderInserts.length; i += 50) {
        const batch = orderInserts.slice(i, i + 50);
        await supabaseClient.from('orders').insert(batch);
      }
    }

    if (tradesInserts.length > 0) {
      await supabaseClient.from('trades').insert(tradesInserts);
    }

    // Group token updates by id and take latest
    const latestTokenUpdates = new Map();
    tokenUpdates.forEach(update => {
      const existing = latestTokenUpdates.get(update.id);
      if (!existing || update.current_price) {
        latestTokenUpdates.set(update.id, {
          ...existing,
          ...update,
          volume_24h: (existing?.volume_24h || 0) + (update.volume_24h - (existing?.volume_24h || 0)),
        });
      }
    });

    for (const [id, update] of latestTokenUpdates) {
      await supabaseClient
        .from('tokens')
        .update({
          current_price: update.current_price,
          market_cap: update.market_cap,
          volume_24h: update.volume_24h,
        })
        .eq('id', id);
    }

    // Process holdings updates
    const processedHoldings = new Map();
    for (const update of holdingsUpdates) {
      if (update.delete_id) {
        await supabaseClient.from('holdings').delete().eq('id', update.delete_id);
      } else {
        const key = `${update.user_id}-${update.token_id}`;
        processedHoldings.set(key, update);
      }
    }

    for (const [, update] of processedHoldings) {
      if (update.existing_id) {
        await supabaseClient
          .from('holdings')
          .update({ amount: update.amount, buy_price: update.buy_price })
          .eq('id', update.existing_id);
      } else {
        await supabaseClient.from('holdings').upsert({
          user_id: update.user_id,
          token_id: update.token_id,
          amount: update.amount,
          buy_price: update.buy_price,
        }, { onConflict: 'user_id,token_id' });
      }
    }

    // Process balance updates - group by bot id
    const balanceChanges = new Map<string, number>();
    balanceUpdates.forEach(update => {
      const current = balanceChanges.get(update.id) || 0;
      balanceChanges.set(update.id, current + update.change);
    });

    for (const [botId, change] of balanceChanges) {
      const bot = botUsers.find(b => b.id === botId);
      if (bot) {
        const newBalance = Math.max(0, parseFloat(String(bot.balance || 0)) + change);
        await supabaseClient.from('users').update({ balance: newBalance }).eq('id', botId);
      }
    }

    console.log(`[AI Traders] Cycle complete`);

    return new Response(
      JSON.stringify({ 
        success: true,
        trades: tradesInserts.length,
        orders: orderInserts.length,
        cancelled: orderCancels.length,
      }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('[AI Traders] Error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});