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

    // Create bot traders if they don't exist - 830 bots
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%');

    let botUsers = existingBots || [];
    
    if (botUsers.length < 830) {
      console.log(`[AI Traders] Creating bots, current: ${botUsers.length}`);
      const botsToCreate = [];
      for (let i = botUsers.length; i < 830; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: Math.random() * 49200 + 800, // $800-$50k per bot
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
        .limit(200);

      const botOrders = existingOrders?.filter(o => o.is_bot) || [];
      const buyOrders = botOrders.filter(o => o.side === 'buy');
      const sellOrders = botOrders.filter(o => o.side === 'sell');

      // Create many more orders for massive liquidity (80-150 per token)
      const targetBuyOrders = 40 + Math.floor(Math.random() * 35);
      const targetSellOrders = 40 + Math.floor(Math.random() * 35);
      
      const neededBuys = Math.max(0, targetBuyOrders - buyOrders.length);
      const neededSells = Math.max(0, targetSellOrders - sellOrders.length);
      
      if (neededBuys > 0 || neededSells > 0) {
        console.log(`[AI Traders] Creating ${neededBuys} buy + ${neededSells} sell orders`);
        
        const ordersToCreate = [];
        
        // Create buy orders at different price levels (±0.2% to ±8%)
        for (let i = 0; i < neededBuys; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const spread = 0.002 + (Math.random() * 0.078); // 0.2% to 8%
          const orderPrice = currentPrice * (1 - spread);
          const minTokens = 100 / orderPrice;
          const amount = minTokens + (Math.random() * minTokens * 4);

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
          const spread = 0.002 + (Math.random() * 0.078);
          const orderPrice = currentPrice * (1 + spread);
          const minTokens = 100 / orderPrice;
          const amount = minTokens + (Math.random() * minTokens * 4);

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

      // Update existing bot orders with new prices (edit-in-place)
      const ordersToUpdate = botOrders.slice(0, 40);
      for (let i = 0; i < ordersToUpdate.length; i++) {
        const order = ordersToUpdate[i];
        const isAsk = order.side === 'sell';
        const spread = 0.002 + (Math.random() * 0.04);
        const newPrice = isAsk 
          ? currentPrice * (1 + spread)
          : currentPrice * (1 - spread);
        
        await supabaseClient.from('orders').update({ price: newPrice }).eq('id', order.id);
      }

      // Get bot holdings for this token - give bots initial tokens if they don't have any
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

      // Give tokens to bots that don't have any (simulating they bought earlier)
      const botsWithoutTokens = botUsers.filter(b => !holdingsMap.has(b.id)).slice(0, 200);
      if (botsWithoutTokens.length > 0) {
        const holdingsToCreate = botsWithoutTokens.map(bot => ({
          user_id: bot.id,
          token_id: token.id,
          amount: (Math.random() * 1000 + 100) / currentPrice,
          buy_price: currentPrice * (0.5 + Math.random() * 1.5),
        }));
        
        await supabaseClient.from('holdings').insert(holdingsToCreate);
        
        // Update holdings map
        holdingsToCreate.forEach(h => {
          holdingsMap.set(h.user_id, {
            amount: h.amount,
            buy_price: h.buy_price,
          });
        });
      }

      // Execute 5-15 trades per token per cycle - bots trade with each other
      const numTrades = Math.floor(Math.random() * 11) + 5;
      const tradesCreated: any[] = [];
      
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
          sellerHolding.amount * 0.3,
          buyerBalance * 0.08 / tradePrice,
          500 / tradePrice
        );
        
        if (maxAmount < minAmount) continue;
        
        const amount = minAmount + Math.random() * (maxAmount - minAmount);
        const total = tradePrice * amount;

        if (buyerBalance < total) continue;
        if (sellerHolding.amount < amount) continue;

        tradesCreated.push({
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
        
        if (buyerHolding?.id) {
          await supabaseClient.from('holdings')
            .update({ amount: buyerNewAmount, buy_price: buyerNewAvgPrice })
            .eq('id', buyerHolding.id);
        } else {
          await supabaseClient.from('holdings').upsert({
            user_id: buyerBot.id,
            token_id: token.id,
            amount: buyerNewAmount,
            buy_price: buyerNewAvgPrice,
          }, { onConflict: 'user_id,token_id' });
        }
        
        holdingsMap.set(buyerBot.id, {
          amount: buyerNewAmount,
          buy_price: buyerNewAvgPrice,
          id: buyerHolding?.id,
        });

        // Update seller holdings
        const sellerNewAmount = sellerHolding.amount - amount;
        if (sellerNewAmount > 0.00000001) {
          await supabaseClient.from('holdings')
            .update({ amount: sellerNewAmount })
            .eq('user_id', sellerBot.id)
            .eq('token_id', token.id);
          holdingsMap.set(sellerBot.id, {
            amount: sellerNewAmount,
            buy_price: sellerHolding.buy_price,
            id: sellerHolding.id,
          });
        } else {
          await supabaseClient.from('holdings')
            .delete()
            .eq('user_id', sellerBot.id)
            .eq('token_id', token.id);
          holdingsMap.delete(sellerBot.id);
        }
        
        // Update bot balances
        await supabaseClient.from('users')
          .update({ balance: Math.max(0, buyerBalance - total) })
          .eq('id', buyerBot.id);
        
        const sellerBalance = parseFloat(String(sellerBot.balance || 0));
        await supabaseClient.from('users')
          .update({ balance: sellerBalance + total })
          .eq('id', sellerBot.id);

        // Update token with last trade price
        const totalSupply = parseFloat(String(token.total_supply || 0));
        const marketCap = tradePrice * totalSupply;

        await supabaseClient.from('tokens').update({
          current_price: tradePrice,
          market_cap: marketCap,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
        }).eq('id', token.id);
      }

      // Insert all trades
      if (tradesCreated.length > 0) {
        await supabaseClient.from('trades').insert(tradesCreated);
      }

      // Clean up old trades - keep only last 500 per token
      const { data: allTrades } = await supabaseClient
        .from('trades')
        .select('id')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false });
      
      if (allTrades && allTrades.length > 500) {
        const idsToDelete = allTrades.slice(500).map(t => t.id);
        await supabaseClient.from('trades').delete().in('id', idsToDelete);
      }

      // Clean up old filled/cancelled orders - keep only 100 open orders per side
      const { data: oldOrders } = await supabaseClient
        .from('orders')
        .select('id')
        .eq('token_id', token.id)
        .in('status', ['filled', 'cancelled'])
        .order('created_at', { ascending: false });

      if (oldOrders && oldOrders.length > 50) {
        const orderIdsToDelete = oldOrders.slice(50).map(o => o.id);
        await supabaseClient.from('orders').delete().in('id', orderIdsToDelete);
      }

      console.log(`[AI Traders] ${token.symbol}: ${tradesCreated.length} trades executed`);
    }

    console.log(`[AI Traders] Cycle complete`);

    return new Response(
      JSON.stringify({ success: true }), 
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
