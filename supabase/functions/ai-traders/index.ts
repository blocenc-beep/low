import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Human-like bot names (reduced to 50 for 100 bots max)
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
}

// OPTIMIZED config - ONLY 100 bots, virtual balance system
const DEFAULT_BOT_CONFIG: BotConfig = {
  total_bots: 100,        // HARD LIMIT: 100 bots only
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
  trades_per_cycle_min: 5,   // Reduced from 10
  trades_per_cycle_max: 15,  // Reduced from 30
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

// Virtual balance system - no database rows for bot holdings
const virtualBalances = new Map<string, { usd: number; tokens: Map<string, { amount: number; buyPrice: number }> }>();

function getVirtualBalance(botId: string) {
  if (!virtualBalances.has(botId)) {
    virtualBalances.set(botId, {
      usd: 50000 + Math.random() * 450000, // 50k-500k virtual USD
      tokens: new Map(),
    });
  }
  return virtualBalances.get(botId)!;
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
    console.log('[AI Traders] Starting optimized cycle...');

    // Load bot config from admin_settings
    let botConfig: BotConfig = DEFAULT_BOT_CONFIG;
    const { data: configData } = await supabaseClient
      .from('admin_settings')
      .select('setting_value')
      .eq('setting_key', 'bot_config')
      .single();
    
    if (configData?.setting_value) {
      botConfig = { ...DEFAULT_BOT_CONFIG, ...configData.setting_value as any };
      // ENFORCE 100 bot limit
      botConfig.total_bots = Math.min(botConfig.total_bots, 100);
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

    console.log(`[AI Traders] Found ${tokens.length} tokens, config: ${botConfig.total_bots} bots (max 100)`);

    // Get or create exactly 100 bot users (no more)
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%')
      .limit(100);

    let botUsers = existingBots || [];
    
    // CLEANUP: Delete excess bots if more than 100
    if (botUsers.length > 100) {
      const excessBots = botUsers.slice(100);
      console.log(`[AI Traders] Cleaning up ${excessBots.length} excess bots...`);
      
      for (const bot of excessBots) {
        await supabaseClient.from('holdings').delete().eq('user_id', bot.id);
        await supabaseClient.from('orders').delete().eq('user_id', bot.id);
        await supabaseClient.from('users').delete().eq('id', bot.id);
      }
      botUsers = botUsers.slice(0, 100);
    }
    
    // Create bots if needed (up to 100 only)
    if (botUsers.length < botConfig.total_bots) {
      console.log(`[AI Traders] Creating bots, current: ${botUsers.length}, target: ${botConfig.total_bots}`);
      const botsToCreate = [];
      for (let i = botUsers.length; i < Math.min(botConfig.total_bots, 100); i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: 100000, // Fixed balance - virtual system handles trading
        });
      }
      
      if (botsToCreate.length > 0) {
        await supabaseClient.from('users').insert(botsToCreate);
        
        const { data: newBots } = await supabaseClient
          .from('users')
          .select('id, wallet_address, balance')
          .like('wallet_address', 'bot-%')
          .limit(100);
        botUsers = newBots || [];
      }
    }

    if (botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] ${botUsers.length} bots active (max 100)`);

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || token.market_price || 0.01));
      const marketCap = parseFloat(String(token.market_cap || 0));
      const circulatingSupply = parseFloat(String(token.circulating_supply || 0));
      
      // GET TOKEN-SPECIFIC ALGORITHM CONFIG
      const algoConfig = (token.algorithm_config as any) || {};
      const spreadMultiplier = algoConfig.spread_multiplier || 1.0;
      const volatilityFactor = algoConfig.volatility_factor || 1.0;
      const botAggression = algoConfig.bot_aggression || 1.0;
      const tradeFrequency = algoConfig.trade_frequency || 1.0;
      const tierDistribution = algoConfig.tier_distribution || null;
      const orderSizeMultipliers = algoConfig.order_size_multipliers || null;
      
      console.log(`[AI Traders] Processing ${token.symbol}, price: ${currentPrice.toFixed(8)}, algo: ${algoConfig.algorithm_version || 'default'}`);

      // Create token-specific bot config if available
      const tokenBotConfig: BotConfig = {
        ...botConfig,
        whale_percent: tierDistribution?.whale_percent ?? botConfig.whale_percent,
        big_trader_percent: tierDistribution?.big_percent ?? botConfig.big_trader_percent,
        mid_trader_percent: tierDistribution?.mid_percent ?? botConfig.mid_trader_percent,
        small_trader_percent: tierDistribution?.small_percent ?? botConfig.small_trader_percent,
      };

      // Token-specific tier getter
      const getTokenTraderTier = () => {
        const roll = Math.random() * 100;
        const baseTier = getTraderTier(tokenBotConfig);
        
        // Apply order size multipliers
        if (orderSizeMultipliers) {
          const multiplier = orderSizeMultipliers[baseTier.tier as keyof typeof orderSizeMultipliers] || 1.0;
          return {
            ...baseTier,
            minUsd: baseTier.minUsd * multiplier,
            maxUsd: baseTier.maxUsd * multiplier,
          };
        }
        return baseTier;
      };

      // VIRTUAL holdings system - no database rows
      for (const bot of botUsers) {
        const vBalance = getVirtualBalance(bot.id);
        if (!vBalance.tokens.has(token.id) && Math.random() > 0.5) {
          const amount = (circulatingSupply * 0.001 * Math.random());
          vBalance.tokens.set(token.id, { amount, buyPrice: currentPrice });
        }
      }

      // Get existing open orders
      const { data: existingOrders } = await supabaseClient
        .from('orders')
        .select('id, user_id, price, amount, side, is_bot, filled_amount')
        .eq('token_id', token.id)
        .eq('status', 'open')
        .eq('is_bot', true)
        .limit(100);

      const botOrders = existingOrders || [];
      const buyOrders = botOrders.filter(o => o.side === 'buy');
      const sellOrders = botOrders.filter(o => o.side === 'sell');

      // Adjust target orders based on liquidity depth
      const liquidityDepth = algoConfig.liquidity_depth || 1.0;
      const targetBuyOrders = Math.floor((20 + Math.floor(Math.random() * 20)) * liquidityDepth);
      const targetSellOrders = Math.floor((20 + Math.floor(Math.random() * 20)) * liquidityDepth);
      
      const neededBuys = Math.max(0, targetBuyOrders - buyOrders.length);
      const neededSells = Math.max(0, targetSellOrders - sellOrders.length);
      
      if (neededBuys > 0 || neededSells > 0) {
        const ordersToCreate = [];
        
        // Create buy orders with TOKEN-SPECIFIC spread
        for (let i = 0; i < Math.min(neededBuys, 10); i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const tier = getTokenTraderTier();
          
          // Apply spread multiplier from algorithm config
          const baseSpread = 0.001 + (Math.random() * 0.01);
          const spread = baseSpread * spreadMultiplier;
          const orderPrice = currentPrice * (1 - spread);
          
          const usdValue = tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd);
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
        
        // Create sell orders with TOKEN-SPECIFIC spread
        for (let i = 0; i < Math.min(neededSells, 10); i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const vBalance = getVirtualBalance(bot.id);
          const holding = vBalance.tokens.get(token.id);
          
          if (!holding || holding.amount <= 0) continue;
          
          const tier = getTokenTraderTier();
          
          const baseSpread = 0.001 + (Math.random() * 0.01);
          const spread = baseSpread * spreadMultiplier;
          const orderPrice = currentPrice * (1 + spread);
          
          const usdValue = tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd);
          const amount = Math.min(usdValue / orderPrice, holding.amount * 0.3);
          
          if (amount < 100 / orderPrice) continue;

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

      // Update existing bot orders with TOKEN-SPECIFIC spread
      const ordersToUpdate = botOrders.slice(0, 10);
      for (const order of ordersToUpdate) {
        const isAsk = order.side === 'sell';
        const baseSpread = 0.0005 + (Math.random() * 0.005);
        const spread = baseSpread * spreadMultiplier;
        const newPrice = isAsk 
          ? currentPrice * (1 + spread)
          : currentPrice * (1 - spread);
        
        await supabaseClient.from('orders').update({ price: newPrice }).eq('id', order.id);
      }

      // Execute trades with TOKEN-SPECIFIC volatility and trend bias
      const trendBias = algoConfig.trend_bias || 0;
      const adjustedTradesPerCycle = Math.floor(tokenBotConfig.trades_per_cycle_max * tradeFrequency);
      const numTrades = tokenBotConfig.trades_per_cycle_min + Math.floor(Math.random() * (adjustedTradesPerCycle - tokenBotConfig.trades_per_cycle_min + 1));
      const tradesCreated: any[] = [];
      let lastTradePrice = currentPrice;
      
      for (let t = 0; t < Math.min(numTrades, 10); t++) {
        const buyerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const sellerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        
        if (buyerBot.id === sellerBot.id) continue;
        
        const buyerVBalance = getVirtualBalance(buyerBot.id);
        const sellerVBalance = getVirtualBalance(sellerBot.id);
        const sellerHolding = sellerVBalance.tokens.get(token.id);
        
        const canSell = sellerHolding && sellerHolding.amount > 0;
        const canBuy = buyerVBalance.usd > currentPrice * 10;
        
        if (!canBuy || !canSell) continue;
        
        // TOKEN-SPECIFIC price movement with volatility factor and trend bias
        const baseDirection = Math.random() > (0.5 - trendBias) ? 1 : -1;
        const basePriceChange = (Math.random() * 0.002 + 0.0001);
        const priceChange = basePriceChange * volatilityFactor * baseDirection;
        const tradePrice = lastTradePrice * (1 + priceChange);
        
        const tier = getTokenTraderTier();
        const targetUsd = tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd);
        const targetAmount = targetUsd / tradePrice;
        
        const maxAmount = Math.min(
          sellerHolding.amount * 0.5,
          buyerVBalance.usd * 0.3 / tradePrice,
          targetAmount
        );
        
        if (maxAmount < 100 / tradePrice) continue;
        
        const amount = maxAmount * (0.5 + Math.random() * 0.5);
        const total = tradePrice * amount;

        if (buyerVBalance.usd < total) continue;
        if (sellerHolding.amount < amount) continue;

        tradesCreated.push({
          token_id: token.id,
          buyer_id: buyerBot.id,
          seller_id: sellerBot.id,
          price: tradePrice,
          amount,
          total,
        });

        // Update virtual balances
        buyerVBalance.usd -= total;
        const buyerHolding = buyerVBalance.tokens.get(token.id) || { amount: 0, buyPrice: tradePrice };
        buyerHolding.amount += amount;
        buyerVBalance.tokens.set(token.id, buyerHolding);
        
        sellerVBalance.usd += total;
        sellerHolding.amount -= amount;

        lastTradePrice = tradePrice;
      }

      // Insert trades (reduced batch)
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

    console.log('[AI Traders] Optimized cycle completed');

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: Math.min(botUsers.length, 100),
      tokensProcessed: tokens.length,
      message: 'Cost-optimized: virtual balance system active'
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
