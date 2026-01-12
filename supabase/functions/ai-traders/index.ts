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

interface BotConfig {
  total_bots: number;
  whale_percent: number;
  big_trader_percent: number;
  mid_trader_percent: number;
  small_trader_percent: number;
  whale_min_usd: number;
  whale_max_usd: number;
  big_min_usd: number;
  big_max_usd: number;
  mid_min_usd: number;
  mid_max_usd: number;
  small_min_usd: number;
  small_max_usd: number;
  trades_per_cycle_min: number;
  trades_per_cycle_max: number;
  min_balance: number;
  max_balance: number;
  token_allocation_percent: number;
  buyer_ratio: number;
  seller_ratio: number;
}

// Default config - INCREASED LIQUIDITY, TIGHTER SPREADS
const DEFAULT_BOT_CONFIG: BotConfig = {
  total_bots: 100,
  whale_percent: 5,
  big_trader_percent: 15,
  mid_trader_percent: 30,
  small_trader_percent: 50,
  whale_min_usd: 30000,
  whale_max_usd: 500000,
  big_min_usd: 8000,
  big_max_usd: 50000,
  mid_min_usd: 2000,
  mid_max_usd: 15000,
  small_min_usd: 500,
  small_max_usd: 5000,
  trades_per_cycle_min: 10,
  trades_per_cycle_max: 30,
  min_balance: 50000,
  max_balance: 500000,
  token_allocation_percent: 60,
  buyer_ratio: 50,
  seller_ratio: 50,
};

interface BotStrategy {
  name: string;
  profit_target: number;
  stop_loss: number;
  position_size: number;
}

const BOT_STRATEGIES: BotStrategy[] = [
  { name: 'scalper', profit_target: 0.02, stop_loss: 0.01, position_size: 0.1 },
  { name: 'swing', profit_target: 0.15, stop_loss: 0.08, position_size: 0.25 },
  { name: 'holder', profit_target: 0.50, stop_loss: 0.20, position_size: 0.5 },
  { name: 'daytrader', profit_target: 0.05, stop_loss: 0.03, position_size: 0.15 },
];

function getTraderTier(config: BotConfig): { tier: string; minUsd: number; maxUsd: number } {
  const roll = Math.random() * 100;
  if (roll < config.whale_percent) {
    return { tier: 'whale', minUsd: config.whale_min_usd, maxUsd: config.whale_max_usd };
  } else if (roll < config.whale_percent + config.big_trader_percent) {
    return { tier: 'big', minUsd: config.big_min_usd, maxUsd: config.big_max_usd };
  } else if (roll < config.whale_percent + config.big_trader_percent + config.mid_trader_percent) {
    return { tier: 'mid', minUsd: config.mid_min_usd, maxUsd: config.mid_max_usd };
  } else {
    return { tier: 'small', minUsd: config.small_min_usd, maxUsd: config.small_max_usd };
  }
}

function getRandomStrategy(): BotStrategy {
  return BOT_STRATEGIES[Math.floor(Math.random() * BOT_STRATEGIES.length)];
}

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

    // Load bot config from admin_settings
    let botConfig: BotConfig = DEFAULT_BOT_CONFIG;
    const { data: configData } = await supabaseClient
      .from('admin_settings')
      .select('setting_value')
      .eq('setting_key', 'bot_config')
      .single();
    
    if (configData?.setting_value) {
      botConfig = { ...DEFAULT_BOT_CONFIG, ...configData.setting_value as any };
    }

    // Get ALL tokens
    const { data: tokens } = await supabaseClient
      .from('tokens')
      .select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] Found ${tokens.length} tokens, config: ${botConfig.total_bots} bots`);

    // Create bot traders if they don't exist
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%');

    let botUsers = existingBots || [];
    
    if (botUsers.length < botConfig.total_bots) {
      console.log(`[AI Traders] Creating bots, current: ${botUsers.length}`);
      const botsToCreate = [];
      for (let i = botUsers.length; i < botConfig.total_bots; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        const balance = botConfig.min_balance + Math.random() * (botConfig.max_balance - botConfig.min_balance);
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance,
        });
      }
      
      if (botsToCreate.length > 0) {
        await supabaseClient.from('users').insert(botsToCreate);
        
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
      const marketCap = parseFloat(String(token.market_cap || 0));
      const circulatingSupply = parseFloat(String(token.circulating_supply || 0));
      
      console.log(`[AI Traders] Processing ${token.symbol}, price: ${currentPrice}`);

      // Get bot holdings for this token
      const { data: botHoldings } = await supabaseClient
        .from('holdings')
        .select('*')
        .eq('token_id', token.id)
        .in('user_id', botUsers.map(b => b.id));

      const holdingsMap = new Map();
      let totalBotHoldings = 0;
      if (botHoldings) {
        botHoldings.forEach(h => {
          const amount = parseFloat(String(h.amount));
          holdingsMap.set(h.user_id, {
            amount,
            buy_price: parseFloat(String(h.buy_price || currentPrice)),
            id: h.id,
          });
          totalBotHoldings += amount;
        });
      }

      // LIQUIDITY BALANCING: Ensure bots have tokens to sell
      const targetBotHoldings = circulatingSupply * (botConfig.token_allocation_percent / 100);
      
      if (totalBotHoldings < targetBotHoldings * 0.3) {
        console.log(`[AI Traders] Low bot holdings (${totalBotHoldings}), distributing tokens...`);
        
        const tokensToDistribute = Math.min(targetBotHoldings * 0.5, circulatingSupply * 0.4);
        const numBotsToGive = Math.min(30, botUsers.length);
        const perBotAmount = tokensToDistribute / numBotsToGive;
        
        for (let i = 0; i < numBotsToGive; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const existingHolding = holdingsMap.get(bot.id);
          const newAmount = (existingHolding?.amount || 0) + perBotAmount * (0.5 + Math.random());
          
          await supabaseClient.from('holdings').upsert({
            user_id: bot.id,
            token_id: token.id,
            amount: newAmount,
            buy_price: currentPrice,
          }, { onConflict: 'user_id,token_id' });
          
          holdingsMap.set(bot.id, {
            amount: newAmount,
            buy_price: currentPrice,
            id: existingHolding?.id,
          });
          totalBotHoldings += perBotAmount;
        }
      }

      // Get existing open orders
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

      // Create MORE orders with TIGHTER spreads
      const targetBuyOrders = 60 + Math.floor(Math.random() * 40);
      const targetSellOrders = 60 + Math.floor(Math.random() * 40);
      
      const neededBuys = Math.max(0, targetBuyOrders - buyOrders.length);
      const neededSells = Math.max(0, targetSellOrders - sellOrders.length);
      
      if (neededBuys > 0 || neededSells > 0) {
        const ordersToCreate = [];
        
        // Create buy orders with ULTRA TIGHT spread (0.01% - 0.5%)
        for (let i = 0; i < neededBuys; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const tier = getTraderTier(botConfig);
          
          // ULTRA TIGHT SPREAD: 0.0001 to 0.005 (0.01% to 0.5%)
          const spread = 0.0001 + (Math.random() * 0.005);
          const orderPrice = currentPrice * (1 - spread);
          
          let scaleFactor = 1;
          if (marketCap > 1000000) scaleFactor = 3;
          else if (marketCap > 100000) scaleFactor = 2;
          else if (marketCap > 50000) scaleFactor = 1.5;
          
          const usdValue = (tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd)) * scaleFactor;
          const amount = usdValue / orderPrice;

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
        
        // Create sell orders - ONLY if bots have tokens
        for (let i = 0; i < neededSells; i++) {
          const botsWithTokens = botUsers.filter(b => {
            const holding = holdingsMap.get(b.id);
            return holding && holding.amount > 0;
          });
          
          if (botsWithTokens.length === 0) break;
          
          const bot = botsWithTokens[Math.floor(Math.random() * botsWithTokens.length)];
          const botHolding = holdingsMap.get(bot.id);
          
          if (!botHolding || botHolding.amount <= 0) continue;
          
          const tier = getTraderTier(botConfig);
          
          // ULTRA TIGHT SPREAD: 0.0001 to 0.005 (0.01% to 0.5%)
          const spread = 0.0001 + (Math.random() * 0.005);
          const orderPrice = currentPrice * (1 + spread);
          
          let scaleFactor = 1;
          if (marketCap > 1000000) scaleFactor = 3;
          else if (marketCap > 100000) scaleFactor = 2;
          else if (marketCap > 50000) scaleFactor = 1.5;
          
          const usdValue = (tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd)) * scaleFactor;
          let amount = Math.min(usdValue / orderPrice, botHolding.amount * 0.3);
          
          if (amount < 500 / orderPrice) continue;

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

      // Update existing bot orders with new prices - TIGHTER
      const ordersToUpdate = botOrders.slice(0, 50);
      for (const order of ordersToUpdate) {
        const isAsk = order.side === 'sell';
        const spread = 0.0001 + (Math.random() * 0.004);
        const newPrice = isAsk 
          ? currentPrice * (1 + spread)
          : currentPrice * (1 - spread);
        
        await supabaseClient.from('orders').update({ price: newPrice }).eq('id', order.id);
      }

      // HUMAN-LIKE TRADING: Bots execute profit-taking and stop-loss
      for (const [botId, holding] of holdingsMap) {
        if (holding.amount <= 0) continue;
        
        const pnlPercent = (currentPrice - holding.buy_price) / holding.buy_price;
        const strategy = getRandomStrategy();
        
        // Take profit
        if (pnlPercent >= strategy.profit_target && Math.random() > 0.5) {
          const sellAmount = holding.amount * (0.2 + Math.random() * 0.4);
          const sellPrice = currentPrice * (1 + Math.random() * 0.005);
          
          await supabaseClient.from('orders').insert({
            user_id: botId,
            token_id: token.id,
            order_type: 'limit',
            side: 'sell',
            price: sellPrice,
            amount: sellAmount,
            is_bot: true,
            status: 'open',
          });
        }
        
        // Stop loss
        if (pnlPercent <= -strategy.stop_loss && Math.random() > 0.3) {
          const sellAmount = holding.amount * (0.3 + Math.random() * 0.5);
          const sellPrice = currentPrice * (1 - Math.random() * 0.003);
          
          await supabaseClient.from('orders').insert({
            user_id: botId,
            token_id: token.id,
            order_type: 'limit',
            side: 'sell',
            price: sellPrice,
            amount: sellAmount,
            is_bot: true,
            status: 'open',
          });
        }
      }

      // Execute trades between bots
      const numTrades = botConfig.trades_per_cycle_min + Math.floor(Math.random() * (botConfig.trades_per_cycle_max - botConfig.trades_per_cycle_min + 1));
      const tradesCreated: any[] = [];
      let lastTradePrice = currentPrice;
      
      for (let t = 0; t < numTrades; t++) {
        const buyerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const sellerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        
        if (buyerBot.id === sellerBot.id) continue;
        
        const buyerBalance = parseFloat(String(buyerBot.balance || 0));
        const sellerHolding = holdingsMap.get(sellerBot.id);
        
        const canSell = sellerHolding && sellerHolding.amount > 0;
        const canBuy = buyerBalance > currentPrice * 10;
        
        if (!canBuy || !canSell) continue;
        
        // Price movement - ULTRA SMALL for tighter spreads
        const direction = Math.random() > 0.5 ? 1 : -1;
        const priceChange = (Math.random() * 0.0005 + 0.00001) * direction;
        const tradePrice = lastTradePrice * (1 + priceChange);
        
        const tier = getTraderTier(botConfig);
        const targetUsd = tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd);
        const targetAmount = targetUsd / tradePrice;
        
        const maxAmount = Math.min(
          sellerHolding.amount * 0.5,
          buyerBalance * 0.3 / tradePrice,
          targetAmount
        );
        
        if (maxAmount < 500 / tradePrice) continue;
        
        const amount = maxAmount * (0.5 + Math.random() * 0.5);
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
        
        await supabaseClient.from('holdings').upsert({
          user_id: buyerBot.id,
          token_id: token.id,
          amount: buyerNewAmount,
          buy_price: buyerNewAvgPrice,
        }, { onConflict: 'user_id,token_id' });

        holdingsMap.set(buyerBot.id, {
          amount: buyerNewAmount,
          buy_price: buyerNewAvgPrice,
          id: buyerHolding?.id,
        });

        // Update seller holdings
        const sellerNewAmount = sellerHolding.amount - amount;
        if (sellerNewAmount > 0.00001) {
          await supabaseClient.from('holdings').update({
            amount: sellerNewAmount,
          }).eq('user_id', sellerBot.id).eq('token_id', token.id);
          holdingsMap.set(sellerBot.id, { ...sellerHolding, amount: sellerNewAmount });
        } else {
          await supabaseClient.from('holdings').delete()
            .eq('user_id', sellerBot.id).eq('token_id', token.id);
          holdingsMap.delete(sellerBot.id);
        }

        // Update bot balances
        await supabaseClient.from('users').update({ 
          balance: buyerBalance - total 
        }).eq('id', buyerBot.id);
        buyerBot.balance = buyerBalance - total;
        
        const sellerBotData = botUsers.find(b => b.id === sellerBot.id);
        if (sellerBotData) {
          const sellerBalance = parseFloat(String(sellerBotData.balance || 0));
          await supabaseClient.from('users').update({ 
            balance: sellerBalance + total 
          }).eq('id', sellerBot.id);
          sellerBotData.balance = sellerBalance + total;
        }

        lastTradePrice = tradePrice;
      }

      // Insert all trades
      if (tradesCreated.length > 0) {
        await supabaseClient.from('trades').insert(tradesCreated);
        
        // Update token price
        const totalSupply = parseFloat(String(token.total_supply));
        const volume = tradesCreated.reduce((sum, t) => sum + t.total, 0);
        
        await supabaseClient.from('tokens').update({
          current_price: lastTradePrice,
          market_cap: lastTradePrice * totalSupply,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + volume,
        }).eq('id', token.id);
      }
    }

    console.log('[AI Traders] Cycle completed');

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: botUsers.length,
      tokensProcessed: tokens.length,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[AI Traders] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
