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
    const orderUpdates: any[] = [];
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
        .select('id, user_id, price, amount, side, is_bot, filled_amount')
        .eq('token_id', token.id)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(100);

      const botOrders = existingOrders?.filter(o => o.is_bot) || [];
      const buyOrders = botOrders.filter(o => o.side === 'buy').slice(0, 10);
      const sellOrders = botOrders.filter(o => o.side === 'sell').slice(0, 10);

      // If we have less than 20 bot orders (10 buy + 10 sell), create new ones
      if (buyOrders.length < 10 || sellOrders.length < 10) {
        const neededBuys = 10 - buyOrders.length;
        const neededSells = 10 - sellOrders.length;
        
        console.log(`[AI Traders] Creating ${neededBuys} buy + ${neededSells} sell orders`);
        
        const ordersToCreate = [];
        
        // Create buy orders at different price levels
        for (let i = 0; i < neededBuys; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const spread = 0.002 + (i * 0.003) + (Math.random() * 0.002);
          const orderPrice = currentPrice * (1 - spread);
          const minTokens = 100 / orderPrice;
          const amount = minTokens + (Math.random() * minTokens * 2);

          ordersToCreate.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side: 'buy',
            price: orderPrice,
            amount,
            is_bot: true,
            status: 'open',
          });
        }
        
        // Create sell orders at different price levels
        for (let i = 0; i < neededSells; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const spread = 0.002 + (i * 0.003) + (Math.random() * 0.002);
          const orderPrice = currentPrice * (1 + spread);
          const minTokens = 100 / orderPrice;
          const amount = minTokens + (Math.random() * minTokens * 2);

          ordersToCreate.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side: 'sell',
            price: orderPrice,
            amount,
            is_bot: true,
            status: 'open',
          });
        }
        
        if (ordersToCreate.length > 0) {
          await supabaseClient.from('orders').insert(ordersToCreate);
        }
      }

      // Update existing orders with new prices (edit-in-place to save rows)
      const ordersToUpdate = botOrders.slice(0, 20);
      for (let i = 0; i < ordersToUpdate.length; i++) {
        const order = ordersToUpdate[i];
        const isAsk = order.side === 'sell';
        const spreadIndex = i % 10;
        const spread = 0.002 + (spreadIndex * 0.003) + (Math.random() * 0.001);
        const newPrice = isAsk 
          ? currentPrice * (1 + spread)
          : currentPrice * (1 - spread);
        
        orderUpdates.push({
          id: order.id,
          price: newPrice,
        });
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

      // Execute 3-12 trades per token per cycle - bots trade with each other
      const numTrades = Math.floor(Math.random() * 10) + 3;
      
      for (let t = 0; t < numTrades; t++) {
        // Pick random buyer and seller bots
        const buyerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const sellerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        
        if (buyerBot.id === sellerBot.id) continue;
        
        const buyerBalance = parseFloat(String(buyerBot.balance || 0));
        const sellerHolding = holdingsMap.get(sellerBot.id);
        
        // Check if seller has tokens to sell
        const canSell = sellerHolding && sellerHolding.amount > 0;
        const canBuy = buyerBalance > currentPrice * 10;
        
        if (!canBuy || !canSell) continue;
        
        // Price movement (0.05% - 0.3%)
        const direction = Math.random() > 0.5 ? 1 : -1;
        const priceChange = (Math.random() * 0.0025 + 0.0005) * direction;
        const tradePrice = currentPrice * (1 + priceChange);
        
        // Amount: minimum $100 USD
        const minAmount = 100 / tradePrice;
        const maxAmount = Math.min(
          sellerHolding.amount * 0.2, // Max 20% of holdings per trade
          buyerBalance * 0.05 / tradePrice, // Max 5% of balance
          300 / tradePrice // Max $300 per trade
        );
        
        if (maxAmount < minAmount) continue;
        
        const amount = minAmount + Math.random() * (maxAmount - minAmount);
        const total = tradePrice * amount;

        if (buyerBalance < total) continue;
        if (sellerHolding.amount < amount) continue;

        tradesInserts.push({
          token_id: token.id,
          buyer_id: buyerBot.id,
          seller_id: sellerBot.id,
          price: tradePrice,
          amount,
          total,
        });

        // Update buyer holdings
        const buyerHolding = holdingsMap.get(buyerBot.id);
        const buyerNewAmount = (buyerHolding?.amount || 0) + amount;
        const buyerNewAvgPrice = buyerHolding 
          ? ((buyerHolding.amount * buyerHolding.buy_price) + (amount * tradePrice)) / buyerNewAmount
          : tradePrice;
        
        holdingsUpdates.push({
          user_id: buyerBot.id,
          token_id: token.id,
          amount: buyerNewAmount,
          buy_price: buyerNewAvgPrice,
          existing_id: buyerHolding?.id,
        });
        
        holdingsMap.set(buyerBot.id, {
          amount: buyerNewAmount,
          buy_price: buyerNewAvgPrice,
          id: buyerHolding?.id,
        });

        // Update seller holdings
        const sellerNewAmount = sellerHolding.amount - amount;
        if (sellerNewAmount > 0.00000001) {
          holdingsUpdates.push({
            user_id: sellerBot.id,
            token_id: token.id,
            amount: sellerNewAmount,
            buy_price: sellerHolding.buy_price,
            existing_id: sellerHolding.id,
          });
          holdingsMap.set(sellerBot.id, {
            amount: sellerNewAmount,
            buy_price: sellerHolding.buy_price,
            id: sellerHolding.id,
          });
        } else {
          holdingsUpdates.push({ delete_id: sellerHolding.id });
          holdingsMap.delete(sellerBot.id);
        }
        
        // Update balances
        balanceUpdates.push({ id: buyerBot.id, change: -total });
        balanceUpdates.push({ id: sellerBot.id, change: total });

        // Update token price with last trade
        const totalSupply = parseFloat(String(token.total_supply || 0));
        const marketCap = tradePrice * totalSupply;

        tokenUpdates.push({
          id: token.id,
          current_price: tradePrice,
          market_cap: marketCap,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
        });
      }
    }

    // EXECUTE ALL BATCHED OPERATIONS
    console.log(`[AI Traders] Executing: ${tradesInserts.length} trades, ${orderUpdates.length} order updates`);

    // Update order prices (edit in place)
    for (const update of orderUpdates) {
      await supabaseClient.from('orders').update({ price: update.price }).eq('id', update.id);
    }

    // Insert trades
    if (tradesInserts.length > 0) {
      await supabaseClient.from('trades').insert(tradesInserts);
    }

    // Clean up old trades - keep only last 20 per token
    for (const token of tokens) {
      const { data: allTrades } = await supabaseClient
        .from('trades')
        .select('id')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false });
      
      if (allTrades && allTrades.length > 20) {
        const idsToDelete = allTrades.slice(20).map(t => t.id);
        await supabaseClient.from('trades').delete().in('id', idsToDelete);
      }
    }

    // Group token updates by id and take latest
    const latestTokenUpdates = new Map();
    tokenUpdates.forEach(update => {
      const existing = latestTokenUpdates.get(update.id);
      if (!existing || update.current_price) {
        latestTokenUpdates.set(update.id, {
          ...existing,
          ...update,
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
        orderUpdates: orderUpdates.length,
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
