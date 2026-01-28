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
}

const DEFAULT_BOT_CONFIG: BotConfig = {
  total_bots: 50,
  whale_percent: 5,
  big_trader_percent: 15,
  mid_trader_percent: 30,
  small_trader_percent: 50,
  whale_min_usd: 500,
  whale_max_usd: 5000,
  big_min_usd: 100,
  big_max_usd: 1000,
  mid_min_usd: 20,
  mid_max_usd: 200,
  small_min_usd: 5,
  small_max_usd: 50,
  trades_per_cycle_min: 3,
  trades_per_cycle_max: 8,
};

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

    // Load bot config
    let botConfig: BotConfig = DEFAULT_BOT_CONFIG;
    const { data: configData } = await supabaseClient
      .from('admin_settings')
      .select('setting_value')
      .eq('setting_key', 'bot_config')
      .single();
    
    if (configData?.setting_value) {
      botConfig = { ...DEFAULT_BOT_CONFIG, ...configData.setting_value as any };
      botConfig.total_bots = Math.min(botConfig.total_bots, 50);
    }

    // Get ALL listed tokens
    const { data: tokens } = await supabaseClient
      .from('tokens')
      .select('*')
      .eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] Found ${tokens.length} tokens`);

    // Get or create bot users
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%')
      .limit(50);

    let botUsers = existingBots || [];
    
    // Create bots if needed
    if (botUsers.length < botConfig.total_bots) {
      const botsToCreate = [];
      for (let i = botUsers.length; i < botConfig.total_bots; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: 1000000, // Large virtual balance
        });
      }
      
      if (botsToCreate.length > 0) {
        await supabaseClient.from('users').insert(botsToCreate);
        
        const { data: newBots } = await supabaseClient
          .from('users')
          .select('id, wallet_address, balance')
          .like('wallet_address', 'bot-%')
          .limit(50);
        botUsers = newBots || [];
      }
    }

    if (botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] ${botUsers.length} bots active`);

    let totalTradesCreated = 0;
    let totalOrdersCreated = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      const circulatingSupply = parseFloat(String(token.circulating_supply || 1000000));
      
      if (currentPrice <= 0) {
        console.log(`[AI Traders] Skipping ${token.symbol} - no price`);
        continue;
      }

      // Get token algorithm config
      const algoConfig = (token.algorithm_config as any) || {};
      const volatilityFactor = algoConfig.volatility_factor || 1.0;
      const trendBias = algoConfig.trend_bias || 0;
      const spreadMultiplier = algoConfig.spread_multiplier || 1.0;
      
      console.log(`[AI Traders] Processing ${token.symbol} @ $${currentPrice.toFixed(8)}`);

      // Clear old stale orders (older than 5 minutes)
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open')
        .lt('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString());

      // Get existing open orders count
      const { count: existingOrderCount } = await supabaseClient
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      const currentOrders = existingOrderCount || 0;
      const targetOrders = 30; // Target 30 orders (15 buy, 15 sell)
      
      // Create new orders if needed
      if (currentOrders < targetOrders) {
        const ordersToCreate: any[] = [];
        const ordersNeeded = targetOrders - currentOrders;
        
        // Create balanced buy and sell orders
        for (let i = 0; i < ordersNeeded; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const tier = getTraderTier(botConfig);
          const isBuy = i % 2 === 0; // Alternate buy/sell
          
          // Calculate spread based on algorithm config
          const baseSpread = 0.002 + (Math.random() * 0.015);
          const spread = baseSpread * spreadMultiplier;
          
          // Price slightly above/below current
          const orderPrice = isBuy 
            ? currentPrice * (1 - spread - Math.random() * 0.01)
            : currentPrice * (1 + spread + Math.random() * 0.01);
          
          // Calculate amount based on tier
          const usdValue = tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd);
          const amount = usdValue / orderPrice;

          ordersToCreate.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side: isBuy ? 'buy' : 'sell',
            price: orderPrice,
            amount,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
        }
        
        if (ordersToCreate.length > 0) {
          const { error } = await supabaseClient.from('orders').insert(ordersToCreate);
          if (!error) {
            totalOrdersCreated += ordersToCreate.length;
            console.log(`[AI Traders] Created ${ordersToCreate.length} orders for ${token.symbol}`);
          }
        }
      }

      // Execute some trades (bot-to-bot)
      const numTrades = botConfig.trades_per_cycle_min + 
        Math.floor(Math.random() * (botConfig.trades_per_cycle_max - botConfig.trades_per_cycle_min + 1));
      
      const tradesCreated: any[] = [];
      let lastTradePrice = currentPrice;
      
      for (let t = 0; t < numTrades; t++) {
        const buyerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const sellerBot = botUsers[Math.floor(Math.random() * botUsers.length)];
        
        if (buyerBot.id === sellerBot.id) continue;
        
        // Price movement based on algorithm config
        const direction = Math.random() > (0.5 - trendBias * 0.3) ? 1 : -1;
        const basePriceChange = (Math.random() * 0.003 + 0.0002);
        const priceChange = basePriceChange * volatilityFactor * direction;
        const tradePrice = Math.max(0.00000001, lastTradePrice * (1 + priceChange));
        
        // Trade amount
        const tier = getTraderTier(botConfig);
        const targetUsd = tier.minUsd + Math.random() * (tier.maxUsd - tier.minUsd);
        const amount = targetUsd / tradePrice;
        const total = tradePrice * amount;

        tradesCreated.push({
          token_id: token.id,
          buyer_id: buyerBot.id,
          seller_id: sellerBot.id,
          price: tradePrice,
          amount,
          total,
        });

        lastTradePrice = tradePrice;
      }

      // Insert trades
      if (tradesCreated.length > 0) {
        const { error } = await supabaseClient.from('trades').insert(tradesCreated);
        
        if (!error) {
          totalTradesCreated += tradesCreated.length;
          
          // Update token price
          const totalSupply = parseFloat(String(token.total_supply));
          const volume = tradesCreated.reduce((sum, t) => sum + t.total, 0);
          
          await supabaseClient.from('tokens').update({
            current_price: lastTradePrice,
            market_cap: lastTradePrice * totalSupply,
            volume_24h: parseFloat(String(token.volume_24h || 0)) + volume,
          }).eq('id', token.id);
          
          console.log(`[AI Traders] ${token.symbol}: ${tradesCreated.length} trades, price: $${lastTradePrice.toFixed(8)}`);
        }
      }

      // Match some orders (execute limit orders near current price)
      const { data: matchableBuys } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'buy')
        .eq('status', 'open')
        .gte('price', lastTradePrice * 0.995)
        .limit(3);

      const { data: matchableSells } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'sell')
        .eq('status', 'open')
        .lte('price', lastTradePrice * 1.005)
        .limit(3);

      // Match orders against each other
      if (matchableBuys && matchableSells && matchableBuys.length > 0 && matchableSells.length > 0) {
        for (let i = 0; i < Math.min(matchableBuys.length, matchableSells.length, 2); i++) {
          const buyOrder = matchableBuys[i];
          const sellOrder = matchableSells[i];
          
          if (buyOrder.user_id === sellOrder.user_id) continue;
          
          const matchPrice = (parseFloat(buyOrder.price) + parseFloat(sellOrder.price)) / 2;
          const matchAmount = Math.min(
            parseFloat(buyOrder.amount) - parseFloat(buyOrder.filled_amount || 0),
            parseFloat(sellOrder.amount) - parseFloat(sellOrder.filled_amount || 0)
          );
          
          if (matchAmount < 1) continue;
          
          // Create trade
          await supabaseClient.from('trades').insert({
            token_id: token.id,
            buyer_id: buyOrder.user_id,
            seller_id: sellOrder.user_id,
            price: matchPrice,
            amount: matchAmount,
            total: matchPrice * matchAmount,
          });
          
          // Update orders
          const newBuyFilled = parseFloat(buyOrder.filled_amount || 0) + matchAmount;
          const newSellFilled = parseFloat(sellOrder.filled_amount || 0) + matchAmount;
          
          await supabaseClient.from('orders').update({
            filled_amount: newBuyFilled,
            status: newBuyFilled >= parseFloat(buyOrder.amount) ? 'filled' : 'partial',
          }).eq('id', buyOrder.id);
          
          await supabaseClient.from('orders').update({
            filled_amount: newSellFilled,
            status: newSellFilled >= parseFloat(sellOrder.amount) ? 'filled' : 'partial',
          }).eq('id', sellOrder.id);
          
          totalTradesCreated++;
          console.log(`[AI Traders] Matched orders: ${matchAmount.toFixed(2)} @ $${matchPrice.toFixed(8)}`);
        }
      }
    }

    console.log(`[AI Traders] Cycle completed: ${totalTradesCreated} trades, ${totalOrdersCreated} new orders`);

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: botUsers.length,
      tokensProcessed: tokens.length,
      tradesCreated: totalTradesCreated,
      ordersCreated: totalOrdersCreated,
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
