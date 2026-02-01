import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============== TRADER PERSONALITIES ==============
interface TraderPersonality {
  name: string;
  type: 'whale' | 'scalper' | 'swing' | 'hodler' | 'fomo' | 'panic_seller' | 'smart_money' | 'retail';
  riskTolerance: number; // 0-1
  patience: number; // 0-1 (how long they wait before acting)
  fearGreedSensitivity: number; // 0-1 (how much emotions affect them)
  preferredOrderType: 'market' | 'limit' | 'mixed';
  tradeFrequency: number; // trades per cycle likelihood
  positionSizing: { min: number; max: number }; // USD
  spreadTolerance: number; // how far from current price they'll place limits
}

// KUCOIN-LEVEL ULTRA-SMALL POSITION SIZES for smooth price movements
// Reduced another 50% from previous for micro-step price changes
const TRADER_TYPES: Record<string, TraderPersonality> = {
  whale: {
    name: 'Institutional Whale',
    type: 'whale',
    riskTolerance: 0.7,
    patience: 0.9,
    fearGreedSensitivity: 0.2,
    preferredOrderType: 'limit',
    tradeFrequency: 0.25,  // Less frequent
    positionSizing: { min: 50, max: 250 },    // Was 100-500, now 50% smaller
    spreadTolerance: 0.015,
  },
  scalper: {
    name: 'Day Scalper',
    type: 'scalper',
    riskTolerance: 0.5,
    patience: 0.1,
    fearGreedSensitivity: 0.4,
    preferredOrderType: 'market',
    tradeFrequency: 0.7,
    positionSizing: { min: 3, max: 15 },      // Was 5-30, now 50% smaller
    spreadTolerance: 0.003,
  },
  swing: {
    name: 'Swing Trader',
    type: 'swing',
    riskTolerance: 0.6,
    patience: 0.7,
    fearGreedSensitivity: 0.5,
    preferredOrderType: 'limit',
    tradeFrequency: 0.35,
    positionSizing: { min: 10, max: 50 },     // Was 20-100, now 50% smaller
    spreadTolerance: 0.01,
  },
  hodler: {
    name: 'Long Term Holder',
    type: 'hodler',
    riskTolerance: 0.8,
    patience: 1.0,
    fearGreedSensitivity: 0.1,
    preferredOrderType: 'limit',
    tradeFrequency: 0.08,
    positionSizing: { min: 15, max: 100 },    // Was 30-200, now 50% smaller
    spreadTolerance: 0.02,
  },
  fomo: {
    name: 'FOMO Buyer',
    type: 'fomo',
    riskTolerance: 0.3,
    patience: 0.05,
    fearGreedSensitivity: 0.95,
    preferredOrderType: 'market',
    tradeFrequency: 0.5,
    positionSizing: { min: 5, max: 25 },      // Was 10-50, now 50% smaller
    spreadTolerance: 0.001,
  },
  panic_seller: {
    name: 'Panic Seller',
    type: 'panic_seller',
    riskTolerance: 0.2,
    patience: 0.05,
    fearGreedSensitivity: 0.9,
    preferredOrderType: 'market',
    tradeFrequency: 0.4,
    positionSizing: { min: 5, max: 30 },      // Was 10-60, now 50% smaller
    spreadTolerance: 0.001,
  },
  smart_money: {
    name: 'Smart Money',
    type: 'smart_money',
    riskTolerance: 0.65,
    patience: 0.85,
    fearGreedSensitivity: 0.15,
    preferredOrderType: 'limit',
    tradeFrequency: 0.3,
    positionSizing: { min: 25, max: 150 },    // Was 50-300, now 50% smaller
    spreadTolerance: 0.02,
  },
  retail: {
    name: 'Retail Trader',
    type: 'retail',
    riskTolerance: 0.4,
    patience: 0.3,
    fearGreedSensitivity: 0.7,
    preferredOrderType: 'mixed',
    tradeFrequency: 0.45,
    positionSizing: { min: 3, max: 15 },      // Was 5-30, now 50% smaller
    spreadTolerance: 0.008,
  },
};

// Human-like bot names
const BOT_NAMES = [
  'alex_trades', 'moonboy420', 'crypto_king', 'jessica_eth', 'whale_hunter',
  'diamond_hands', 'lambo_soon', 'degen_master', 'btc_maxi', 'eth_believer',
  'pump_master', 'hodl_gang', 'ape_strong', 'to_the_moon', 'buy_dip',
  'rekt_again', 'paper_hands', 'fomo_buyer', 'chad_trader', 'wojak_sad',
  'pepe_holder', 'shib_army', 'doge_fan', 'nft_flipper', 'defi_degen',
  'yield_farmer', 'liquidity_pro', 'gas_saver', 'rug_detector', 'early_bird',
  'late_fomo', 'swing_king', 'scalper_pro', 'whale_watcher', 'smart_money',
  'retail_andy', 'institution_larry', 'hedge_fund_h', 'quant_queen', 'algo_master',
  'sarah_crypto', 'mike_hodl', 'john_trade', 'emma_defi', 'david_nft',
  'lisa_moon', 'chris_pump', 'anna_degen', 'tom_whale', 'kate_diamond'
];

// ============== MARKET SENTIMENT ==============
interface MarketSentiment {
  fearGreedIndex: number; // 0 (extreme fear) to 100 (extreme greed)
  trend: 'bullish' | 'bearish' | 'sideways';
  momentum: number; // -1 to 1
  volatility: number; // 0 to 1
  volume24hChange: number; // percentage change
}

function calculateMarketSentiment(
  recentPrices: number[],
  currentPrice: number,
  volume24h: number,
  prevVolume24h: number
): MarketSentiment {
  if (recentPrices.length < 3) {
    return {
      fearGreedIndex: 50,
      trend: 'sideways',
      momentum: 0,
      volatility: 0.5,
      volume24hChange: 0,
    };
  }
  
  // Calculate momentum
  const recentAvg = recentPrices.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, recentPrices.length);
  const olderPrices = recentPrices.slice(-15, -5);
  const olderAvg = olderPrices.length > 0 
    ? olderPrices.reduce((a, b) => a + b, 0) / olderPrices.length 
    : recentAvg;
  
  const momentum = Math.max(-1, Math.min(1, ((recentAvg - olderAvg) / olderAvg) * 15));
  
  // Calculate volatility
  const priceChanges = recentPrices.slice(1).map((p, i) => Math.abs(p - recentPrices[i]) / recentPrices[i]);
  const volatility = priceChanges.length > 0 
    ? Math.min(1, priceChanges.reduce((a, b) => a + b, 0) / priceChanges.length * 50)
    : 0.3;
  
  // Trend detection
  let trend: 'bullish' | 'bearish' | 'sideways' = 'sideways';
  if (momentum > 0.3) trend = 'bullish';
  else if (momentum < -0.3) trend = 'bearish';
  
  // Fear/Greed based on momentum, volatility, and volume
  const volumeChange = prevVolume24h > 0 ? ((volume24h - prevVolume24h) / prevVolume24h) * 100 : 0;
  
  let fearGreedIndex = 50;
  fearGreedIndex += momentum * 30; // Momentum contribution
  fearGreedIndex += (trend === 'bullish' ? 10 : trend === 'bearish' ? -10 : 0);
  fearGreedIndex += Math.min(15, volumeChange / 5); // Volume spike = greed
  fearGreedIndex -= volatility * 20; // High volatility = fear
  
  fearGreedIndex = Math.max(0, Math.min(100, fearGreedIndex));
  
  return {
    fearGreedIndex,
    trend,
    momentum,
    volatility,
    volume24hChange: volumeChange,
  };
}

// ============== HUMAN-LIKE ORDER TIMING ==============
function shouldTraderActNow(personality: TraderPersonality, sentiment: MarketSentiment): boolean {
  // Base probability from trade frequency
  let probability = personality.tradeFrequency;
  
  // Adjust based on personality and sentiment
  const emotionalFactor = personality.fearGreedSensitivity;
  
  // FOMO buyers more active in greed
  if (personality.type === 'fomo' && sentiment.fearGreedIndex > 70) {
    probability *= 1.5;
  }
  
  // Panic sellers more active in fear
  if (personality.type === 'panic_seller' && sentiment.fearGreedIndex < 30) {
    probability *= 1.5;
  }
  
  // Smart money buys fear, sells greed
  if (personality.type === 'smart_money') {
    if (sentiment.fearGreedIndex < 25) probability *= 1.3; // Buy opportunity
    if (sentiment.fearGreedIndex > 75) probability *= 1.3; // Sell opportunity
  }
  
  // Scalpers love volatility
  if (personality.type === 'scalper') {
    probability *= (0.5 + sentiment.volatility);
  }
  
  // HODLers rarely trade
  if (personality.type === 'hodler' && sentiment.trend === 'sideways') {
    probability *= 0.3;
  }
  
  // Patient traders wait for good entries
  if (personality.patience > 0.7 && sentiment.volatility > 0.7) {
    probability *= 0.7; // Wait for calmer markets
  }
  
  return Math.random() < probability;
}

// ============== DECIDE BUY/SELL ==============
function decideBuySell(personality: TraderPersonality, sentiment: MarketSentiment): 'buy' | 'sell' {
  let buyProbability = 0.5;
  
  // Base on trend
  if (sentiment.trend === 'bullish') buyProbability += 0.15;
  if (sentiment.trend === 'bearish') buyProbability -= 0.15;
  
  // Personality specific
  switch (personality.type) {
    case 'fomo':
      // FOMO buys when greedy, panic sells when fearful
      if (sentiment.fearGreedIndex > 60) buyProbability += 0.3;
      else if (sentiment.fearGreedIndex < 40) buyProbability -= 0.3;
      break;
      
    case 'panic_seller':
      // Panic sellers sell in fear, rarely buy
      if (sentiment.fearGreedIndex < 40) buyProbability -= 0.4;
      break;
      
    case 'smart_money':
      // Contrarian - buy fear, sell greed
      if (sentiment.fearGreedIndex < 30) buyProbability += 0.3;
      if (sentiment.fearGreedIndex > 70) buyProbability -= 0.3;
      break;
      
    case 'hodler':
      // HODLers mostly buy
      buyProbability += 0.25;
      break;
      
    case 'scalper':
      // Scalpers follow short-term momentum
      buyProbability += sentiment.momentum * 0.3;
      break;
      
    case 'swing':
      // Swing traders look for reversals
      if (sentiment.momentum < -0.5 && sentiment.fearGreedIndex < 40) buyProbability += 0.2;
      if (sentiment.momentum > 0.5 && sentiment.fearGreedIndex > 60) buyProbability -= 0.2;
      break;
      
    default:
      // Retail follows the crowd
      buyProbability += sentiment.momentum * 0.2;
  }
  
  // Add some randomness for natural behavior
  buyProbability += (Math.random() - 0.5) * 0.2;
  
  return Math.random() < buyProbability ? 'buy' : 'sell';
}

// ============== CALCULATE ORDER PRICE ==============
function calculateOrderPrice(
  personality: TraderPersonality,
  side: 'buy' | 'sell',
  currentPrice: number,
  sentiment: MarketSentiment
): { price: number; orderType: 'market' | 'limit' } {
  // Decide order type
  let orderType: 'market' | 'limit';
  if (personality.preferredOrderType === 'mixed') {
    orderType = Math.random() < 0.5 ? 'market' : 'limit';
  } else {
    orderType = personality.preferredOrderType;
  }
  
  // Impatient traders or FOMO/panic use market orders
  if (personality.patience < 0.2) orderType = 'market';
  if (personality.type === 'fomo' && sentiment.fearGreedIndex > 70) orderType = 'market';
  if (personality.type === 'panic_seller' && sentiment.fearGreedIndex < 30) orderType = 'market';
  
  if (orderType === 'market') {
    // Slight slippage simulation
    const slippage = (Math.random() * 0.002) * (side === 'buy' ? 1 : -1);
    return { price: currentPrice * (1 + slippage), orderType: 'market' };
  }
  
  // Limit order pricing
  const baseSpread = personality.spreadTolerance;
  const volatilityAdjust = sentiment.volatility * 0.01;
  
  // Patient traders place orders further from price
  const patienceFactor = personality.patience * 0.5 + 0.5;
  
  const spread = (baseSpread + volatilityAdjust) * patienceFactor;
  
  // Add natural variance
  const variance = (Math.random() - 0.5) * spread * 0.5;
  
  const price = side === 'buy'
    ? currentPrice * (1 - spread + variance)
    : currentPrice * (1 + spread + variance);
  
  return { price, orderType: 'limit' };
}

// ============== CALCULATE POSITION SIZE ==============
function calculatePositionSize(
  personality: TraderPersonality,
  sentiment: MarketSentiment
): number {
  const { min, max } = personality.positionSizing;
  
  // Base size
  let size = min + Math.random() * (max - min);
  
  // Emotional adjustment
  if (personality.fearGreedSensitivity > 0.5) {
    if (sentiment.fearGreedIndex > 70) {
      // Greedy traders size up
      size *= 1 + (sentiment.fearGreedIndex - 70) / 100;
    } else if (sentiment.fearGreedIndex < 30) {
      // Fearful traders size down
      size *= 0.5 + sentiment.fearGreedIndex / 60;
    }
  }
  
  // High volatility = smaller positions for risk-averse
  if (personality.riskTolerance < 0.5 && sentiment.volatility > 0.6) {
    size *= 0.7;
  }
  
  // Smart money sizes up on good opportunities
  if (personality.type === 'smart_money') {
    if (sentiment.fearGreedIndex < 25 || sentiment.fearGreedIndex > 75) {
      size *= 1.3;
    }
  }
  
  return size;
}

// ============== ASSIGN PERSONALITY TO BOT ==============
function assignPersonality(botIndex: number): TraderPersonality {
  const types = Object.keys(TRADER_TYPES);
  
  // Distribution: more retail/small traders, fewer whales
  const weights = {
    retail: 30,
    scalper: 20,
    swing: 15,
    fomo: 12,
    panic_seller: 8,
    smart_money: 8,
    hodler: 5,
    whale: 2,
  };
  
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const hash = (botIndex * 2654435761) % totalWeight; // Deterministic but spread out
  
  let cumulative = 0;
  for (const [type, weight] of Object.entries(weights)) {
    cumulative += weight;
    if (hash < cumulative) {
      return TRADER_TYPES[type];
    }
  }
  
  return TRADER_TYPES.retail;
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
    console.log('[AI Traders] Starting human-like trading cycle...');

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
    const targetBots = 50;
    if (botUsers.length < targetBots) {
      const botsToCreate = [];
      for (let i = botUsers.length; i < targetBots; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: 1000000,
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

    console.log(`[AI Traders] ${botUsers.length} bots ready`);

    let totalTradesCreated = 0;
    let totalOrdersCreated = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      
      if (currentPrice <= 0) continue;

      // Get recent trades for sentiment analysis
      const { data: recentTrades } = await supabaseClient
        .from('trades')
        .select('price, created_at')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(30);
      
      const recentPrices = recentTrades?.map(t => parseFloat(String(t.price))) || [currentPrice];
      const volume24h = parseFloat(String(token.volume_24h || 0));
      
      // Calculate market sentiment
      const sentiment = calculateMarketSentiment(
        recentPrices,
        currentPrice,
        volume24h,
        volume24h * 0.9 // Estimate previous volume
      );
      
      console.log(`[AI Traders] ${token.symbol}: FGI=${sentiment.fearGreedIndex.toFixed(0)}, Trend=${sentiment.trend}, Mom=${sentiment.momentum.toFixed(2)}`);

      // Clear old stale orders
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open')
        .lt('created_at', new Date(Date.now() - 3 * 60 * 1000).toISOString());

      const newOrders: any[] = [];
      const newTrades: any[] = [];
      let lastTradePrice = currentPrice;

      // Each bot decides whether to trade
      for (let botIdx = 0; botIdx < botUsers.length; botIdx++) {
        const bot = botUsers[botIdx];
        const personality = assignPersonality(botIdx);
        
        // Should this trader act now?
        if (!shouldTraderActNow(personality, sentiment)) continue;
        
        // Decide buy or sell
        const side = decideBuySell(personality, sentiment);
        
        // Calculate price and order type
        const { price, orderType } = calculateOrderPrice(personality, side, lastTradePrice, sentiment);
        
        // Calculate size
        const usdSize = calculatePositionSize(personality, sentiment);
        const amount = usdSize / price;
        
        if (orderType === 'limit') {
          // Place limit order
          newOrders.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side,
            price,
            amount,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
        } else {
          // Market order = immediate trade
          // Find a counterparty
          const counterpartyIdx = (botIdx + 1 + Math.floor(Math.random() * (botUsers.length - 1))) % botUsers.length;
          const counterparty = botUsers[counterpartyIdx];
          
          if (counterparty.id !== bot.id) {
            const tradePrice = price;
            
            newTrades.push({
              token_id: token.id,
              buyer_id: side === 'buy' ? bot.id : counterparty.id,
              seller_id: side === 'sell' ? bot.id : counterparty.id,
              price: tradePrice,
              amount,
              total: tradePrice * amount,
            });
            
            lastTradePrice = tradePrice;
          }
        }
      }

      // Insert orders
      if (newOrders.length > 0) {
        const { error } = await supabaseClient.from('orders').insert(newOrders);
        if (!error) {
          totalOrdersCreated += newOrders.length;
        }
      }

      // Insert trades
      if (newTrades.length > 0) {
        const { error } = await supabaseClient.from('trades').insert(newTrades);
        if (!error) {
          totalTradesCreated += newTrades.length;
          
          const volume = newTrades.reduce((sum, t) => sum + t.total, 0);
          
          await supabaseClient.from('tokens').update({
            current_price: lastTradePrice,
            market_price: lastTradePrice,
            market_cap: lastTradePrice * parseFloat(String(token.total_supply)),
            volume_24h: volume24h + volume,
          }).eq('id', token.id);
        }
      }

      // Order matching - human-like execution
      const { data: matchableBuys } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'buy')
        .eq('status', 'open')
        .gte('price', lastTradePrice * 0.998)
        .order('price', { ascending: false })
        .limit(5);

      const { data: matchableSells } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'sell')
        .eq('status', 'open')
        .lte('price', lastTradePrice * 1.002)
        .order('price', { ascending: true })
        .limit(5);

      if (matchableBuys?.length && matchableSells?.length) {
        const matchCount = Math.min(matchableBuys.length, matchableSells.length, 3);
        
        for (let i = 0; i < matchCount; i++) {
          const buyOrder = matchableBuys[i];
          const sellOrder = matchableSells[i];
          
          if (buyOrder.user_id === sellOrder.user_id) continue;
          if (parseFloat(buyOrder.price) < parseFloat(sellOrder.price)) continue;
          
          const matchPrice = (parseFloat(buyOrder.price) + parseFloat(sellOrder.price)) / 2;
          const matchAmount = Math.min(
            parseFloat(buyOrder.amount) - parseFloat(buyOrder.filled_amount || 0),
            parseFloat(sellOrder.amount) - parseFloat(sellOrder.filled_amount || 0)
          );
          
          if (matchAmount < 0.1) continue;
          
          await supabaseClient.from('trades').insert({
            token_id: token.id,
            buyer_id: buyOrder.user_id,
            seller_id: sellOrder.user_id,
            price: matchPrice,
            amount: matchAmount,
            total: matchPrice * matchAmount,
          });
          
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
          lastTradePrice = matchPrice;
        }
      }

      console.log(`[AI Traders] ${token.symbol}: ${newTrades.length} trades, ${newOrders.length} orders`);
    }

    console.log(`[AI Traders] Cycle complete: ${totalTradesCreated} trades, ${totalOrdersCreated} orders`);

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
