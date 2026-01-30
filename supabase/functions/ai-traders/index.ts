import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundToTick(value: number, tickSize: number): number {
  if (!isFinite(value) || value <= 0) return tickSize;
  return Math.round(value / tickSize) * tickSize;
}

// Simple tick sizing to keep prices on clean steps and avoid “weird decimals” gaps
function getTickSize(price: number): number {
  if (price <= 0) return 0.01;
  if (price < 0.1) return 0.0001;
  if (price < 1) return 0.001;
  if (price < 10) return 0.005;
  if (price < 100) return 0.01;
  if (price < 1000) return 0.1;
  if (price < 10000) return 1;
  return 10;
}

// ============== POOL-LIMITED TRADER PERSONALITIES ==============
interface TraderPersonality {
  name: string;
  type: 'whale' | 'scalper' | 'swing' | 'hodler' | 'fomo' | 'panic_seller' | 'smart_money' | 'retail';
  riskTolerance: number;
  patience: number;
  fearGreedSensitivity: number;
  preferredOrderType: 'market' | 'limit' | 'mixed';
  tradeFrequency: number;
  positionSizingPercent: { min: number; max: number }; // % of pool
  spreadTolerance: number;
}

// LOWERED: Min order $50 for denser orderbook
const MIN_ORDER_USD = 50;

const TRADER_TYPES: Record<string, TraderPersonality> = {
  whale: {
    name: 'Institutional Whale',
    type: 'whale',
    riskTolerance: 0.7,
    patience: 0.9,
    fearGreedSensitivity: 0.2,
    preferredOrderType: 'limit',
    tradeFrequency: 0.2,
    positionSizingPercent: { min: 3, max: 10 },
    spreadTolerance: 0.02,
  },
  scalper: {
    name: 'Day Scalper',
    type: 'scalper',
    riskTolerance: 0.5,
    patience: 0.1,
    fearGreedSensitivity: 0.4,
    preferredOrderType: 'limit',
    tradeFrequency: 0.5,
    positionSizingPercent: { min: 1, max: 4 },
    spreadTolerance: 0.005,
  },
  swing: {
    name: 'Swing Trader',
    type: 'swing',
    riskTolerance: 0.6,
    patience: 0.7,
    fearGreedSensitivity: 0.5,
    preferredOrderType: 'limit',
    tradeFrequency: 0.3,
    positionSizingPercent: { min: 2, max: 6 },
    spreadTolerance: 0.015,
  },
  hodler: {
    name: 'Long Term Holder',
    type: 'hodler',
    riskTolerance: 0.8,
    patience: 1.0,
    fearGreedSensitivity: 0.1,
    preferredOrderType: 'limit',
    tradeFrequency: 0.1,
    positionSizingPercent: { min: 3, max: 8 },
    spreadTolerance: 0.03,
  },
  fomo: {
    name: 'FOMO Buyer',
    type: 'fomo',
    riskTolerance: 0.3,
    patience: 0.05,
    fearGreedSensitivity: 0.95,
    preferredOrderType: 'limit',
    tradeFrequency: 0.4,
    positionSizingPercent: { min: 1, max: 5 },
    spreadTolerance: 0.005,
  },
  panic_seller: {
    name: 'Panic Seller',
    type: 'panic_seller',
    riskTolerance: 0.2,
    patience: 0.05,
    fearGreedSensitivity: 0.9,
    preferredOrderType: 'limit',
    tradeFrequency: 0.3,
    positionSizingPercent: { min: 2, max: 6 },
    spreadTolerance: 0.005,
  },
  smart_money: {
    name: 'Smart Money',
    type: 'smart_money',
    riskTolerance: 0.65,
    patience: 0.85,
    fearGreedSensitivity: 0.15,
    preferredOrderType: 'limit',
    tradeFrequency: 0.25,
    positionSizingPercent: { min: 3, max: 8 },
    spreadTolerance: 0.025,
  },
  retail: {
    name: 'Retail Trader',
    type: 'retail',
    riskTolerance: 0.4,
    patience: 0.3,
    fearGreedSensitivity: 0.7,
    preferredOrderType: 'mixed',
    tradeFrequency: 0.35,
    positionSizingPercent: { min: 1, max: 4 },
    spreadTolerance: 0.01,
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
  fearGreedIndex: number;
  trend: 'bullish' | 'bearish' | 'sideways';
  momentum: number;
  volatility: number;
  volume24hChange: number;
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
  
  const recentAvg = recentPrices.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, recentPrices.length);
  const olderPrices = recentPrices.slice(-15, -5);
  const olderAvg = olderPrices.length > 0 
    ? olderPrices.reduce((a, b) => a + b, 0) / olderPrices.length 
    : recentAvg;
  
  const momentum = Math.max(-1, Math.min(1, ((recentAvg - olderAvg) / olderAvg) * 15));
  
  const priceChanges = recentPrices.slice(1).map((p, i) => Math.abs(p - recentPrices[i]) / recentPrices[i]);
  const volatility = priceChanges.length > 0 
    ? Math.min(1, priceChanges.reduce((a, b) => a + b, 0) / priceChanges.length * 50)
    : 0.3;
  
  let trend: 'bullish' | 'bearish' | 'sideways' = 'sideways';
  if (momentum > 0.3) trend = 'bullish';
  else if (momentum < -0.3) trend = 'bearish';
  
  const volumeChange = prevVolume24h > 0 ? ((volume24h - prevVolume24h) / prevVolume24h) * 100 : 0;
  
  let fearGreedIndex = 50;
  fearGreedIndex += momentum * 30;
  fearGreedIndex += (trend === 'bullish' ? 10 : trend === 'bearish' ? -10 : 0);
  fearGreedIndex += Math.min(15, volumeChange / 5);
  fearGreedIndex -= volatility * 20;
  
  fearGreedIndex = Math.max(0, Math.min(100, fearGreedIndex));
  
  return {
    fearGreedIndex,
    trend,
    momentum,
    volatility,
    volume24hChange: volumeChange,
  };
}

function shouldTraderActNow(personality: TraderPersonality, sentiment: MarketSentiment): boolean {
  let probability = personality.tradeFrequency;
  
  const emotionalFactor = personality.fearGreedSensitivity;
  
  if (personality.type === 'fomo' && sentiment.fearGreedIndex > 70) {
    probability *= 1.3;
  }
  
  if (personality.type === 'panic_seller' && sentiment.fearGreedIndex < 30) {
    probability *= 1.3;
  }
  
  if (personality.type === 'smart_money') {
    if (sentiment.fearGreedIndex < 25) probability *= 1.2;
    if (sentiment.fearGreedIndex > 75) probability *= 1.2;
  }
  
  if (personality.type === 'scalper') {
    probability *= (0.5 + sentiment.volatility);
  }
  
  if (personality.type === 'hodler' && sentiment.trend === 'sideways') {
    probability *= 0.3;
  }
  
  if (personality.patience > 0.7 && sentiment.volatility > 0.7) {
    probability *= 0.7;
  }
  
  return Math.random() < probability;
}

function decideBuySellBalanced(
  personality: TraderPersonality, 
  sentiment: MarketSentiment,
  currentBuyCount: number,
  currentSellCount: number
): 'buy' | 'sell' {
  // Force balance if one side is too heavy
  const totalOrders = currentBuyCount + currentSellCount;
  if (totalOrders > 0) {
    const buyRatio = currentBuyCount / totalOrders;
    if (buyRatio > 0.6 && Math.random() < 0.6) return 'sell';
    if (buyRatio < 0.4 && Math.random() < 0.6) return 'buy';
  }
  
  let buyProbability = 0.5;
  
  if (sentiment.trend === 'bullish') buyProbability += 0.1;
  if (sentiment.trend === 'bearish') buyProbability -= 0.1;
  
  switch (personality.type) {
    case 'fomo':
      if (sentiment.fearGreedIndex > 60) buyProbability += 0.2;
      else if (sentiment.fearGreedIndex < 40) buyProbability -= 0.2;
      break;
    case 'panic_seller':
      if (sentiment.fearGreedIndex < 40) buyProbability -= 0.3;
      break;
    case 'smart_money':
      if (sentiment.fearGreedIndex < 30) buyProbability += 0.2;
      if (sentiment.fearGreedIndex > 70) buyProbability -= 0.2;
      break;
    case 'hodler':
      buyProbability += 0.15;
      break;
    case 'scalper':
      buyProbability += sentiment.momentum * 0.2;
      break;
    case 'swing':
      if (sentiment.momentum < -0.5 && sentiment.fearGreedIndex < 40) buyProbability += 0.15;
      if (sentiment.momentum > 0.5 && sentiment.fearGreedIndex > 60) buyProbability -= 0.15;
      break;
    default:
      buyProbability += sentiment.momentum * 0.1;
  }
  
  buyProbability += (Math.random() - 0.5) * 0.15;
  
  return Math.random() < buyProbability ? 'buy' : 'sell';
}

function calculateOrderPrice(
  personality: TraderPersonality,
  side: 'buy' | 'sell',
  currentPrice: number,
  sentiment: MarketSentiment
): number {
  const tickSize = getTickSize(currentPrice);

  // Keep bot orders close enough to avoid big visible gaps in the top-of-book UI (±~0.7%)
  const maxDeviation = Math.min(personality.spreadTolerance, 0.007);
  const lowerBound = currentPrice * (1 - maxDeviation);
  const upperBound = currentPrice * (1 + maxDeviation);

  // ============== MARKET-CROSSING FOR AGGRESSIVE TRADERS ==============
  // Some traders place orders that cross the spread to execute immediately
  const isAggressive = personality.type === 'fomo' || personality.type === 'panic_seller' || personality.type === 'scalper';
  const shouldCrossMarket = isAggressive && Math.random() < 0.5; // 50% chance for aggressive types
  
  if (shouldCrossMarket) {
    // Cross the spread to guarantee execution
    if (side === 'buy') {
      // Buy slightly above current to match with sells
      const crossOffset = currentPrice * (0.0005 + Math.random() * 0.0015); // 0.05-0.20% above
      const raw = currentPrice + crossOffset;
      const clamped = clamp(raw, lowerBound, upperBound);
      const rounded = roundToTick(clamped, tickSize);
      console.log(`[AI] ${personality.name} placing MARKET-CROSSING buy at $${rounded.toFixed(4)}`);
      return rounded;
    } else {
      // Sell slightly below current to match with buys
      const crossOffset = currentPrice * (0.0005 + Math.random() * 0.0015); // 0.05-0.20% below
      const raw = currentPrice - crossOffset;
      const clamped = clamp(raw, lowerBound, upperBound);
      const rounded = roundToTick(clamped, tickSize);
      console.log(`[AI] ${personality.name} placing MARKET-CROSSING sell at $${rounded.toFixed(4)}`);
      return rounded;
    }
  }
  
  // Regular limit orders with spread
  const baseSpread = Math.min(personality.spreadTolerance, 0.007);
  const volatilityAdjust = sentiment.volatility * 0.005;
  const patienceFactor = personality.patience * 0.5 + 0.5;
  
  const spread = (baseSpread + volatilityAdjust) * patienceFactor;
  const variance = (Math.random() - 0.5) * spread * 0.4;
  
  const rawPrice = side === 'buy'
    ? currentPrice * (1 - spread + variance)
    : currentPrice * (1 + spread + variance);

  const clamped = clamp(rawPrice, lowerBound, upperBound);
  const rounded = roundToTick(clamped, tickSize);
  return Math.max(tickSize, rounded);
}

function calculatePoolLimitedPositionSize(
  personality: TraderPersonality,
  sentiment: MarketSentiment,
  availablePoolFunds: number
): number {
  // STRICT: Check minimum
  if (availablePoolFunds < MIN_ORDER_USD) {
    return 0;
  }
  
  const { min, max } = personality.positionSizingPercent;
  
  // Calculate as percentage of available pool
  const minSize = Math.max(MIN_ORDER_USD, availablePoolFunds * (min / 100));
  const maxSize = Math.min(availablePoolFunds * 0.3, availablePoolFunds * (max / 100)); // Never more than 30% of pool
  
  let size = minSize + Math.random() * (maxSize - minSize);
  
  // Emotional adjustment
  if (personality.fearGreedSensitivity > 0.5) {
    if (sentiment.fearGreedIndex > 70) {
      size *= 1.1;
    } else if (sentiment.fearGreedIndex < 30) {
      size *= 0.8;
    }
  }
  
  // High volatility = smaller positions for risk-averse
  if (personality.riskTolerance < 0.5 && sentiment.volatility > 0.6) {
    size *= 0.8;
  }
  
  // Round to psychological number
  if (size >= 500) {
    size = Math.round(size / 100) * 100;
  } else {
    size = Math.round(size / 50) * 50;
  }
  
  // Final validation
  if (size < MIN_ORDER_USD) return 0;
  if (size > availablePoolFunds * 0.3) size = availablePoolFunds * 0.3;
  
  return size;
}

function assignPersonality(botIndex: number): TraderPersonality {
  const types = Object.keys(TRADER_TYPES);
  
  const weights = {
    retail: 30,
    scalper: 15,
    swing: 15,
    fomo: 10,
    panic_seller: 8,
    smart_money: 10,
    hodler: 8,
    whale: 4,
  };
  
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const hash = (botIndex * 2654435761) % totalWeight;
  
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
    console.log('[AI Traders] Starting pool-limited trading cycle...');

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
    
    const targetBots = 50;
    if (botUsers.length < targetBots) {
      const botsToCreate = [];
      for (let i = botUsers.length; i < targetBots; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: 0, // Bots don't have real balance - they use pool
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

    let totalOrdersCreated = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      
      if (currentPrice <= 0) continue;

      // ========== STRICT POOL VALIDATION ==========
      const { data: pool } = await supabaseClient
        .from('bot_pools')
        .select('*')
        .eq('token_id', token.id)
        .maybeSingle();
      
      const poolUsdtBalance = pool?.usdt_balance || 0;
      const tokenAllocationPercent = parseFloat(String(token.bot_token_allocation_percent || 0));
      const totalSupply = parseFloat(String(token.total_supply || 1000000));
      const botTokenAmount = (totalSupply * tokenAllocationPercent) / 100;
      const poolTokenValue = botTokenAmount * currentPrice;
      
      // STRICT: No pool = No AI traders
      if (!pool || (poolUsdtBalance < MIN_ORDER_USD && poolTokenValue < MIN_ORDER_USD)) {
        console.log(`[AI Traders] ${token.symbol}: SKIPPED - No pool or insufficient balance`);
        continue;
      }
      
      console.log(`[AI Traders] ${token.symbol}: Pool USDT $${poolUsdtBalance.toFixed(0)}, Token Value $${poolTokenValue.toFixed(0)}`);

      // Get recent trades for sentiment
      const { data: recentTrades } = await supabaseClient
        .from('trades')
        .select('price, created_at')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(30);
      
      const recentPrices = recentTrades?.map(t => parseFloat(String(t.price))) || [currentPrice];
      const volume24h = parseFloat(String(token.volume_24h || 0));
      
      const sentiment = calculateMarketSentiment(
        recentPrices,
        currentPrice,
        volume24h,
        volume24h * 0.9
      );
      
      console.log(`[AI Traders] ${token.symbol}: FGI=${sentiment.fearGreedIndex.toFixed(0)}, Trend=${sentiment.trend}`);

      // Clear old stale orders (older than 3 min)
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial'])
        .lt('created_at', new Date(Date.now() - 3 * 60 * 1000).toISOString());

      const newOrders: any[] = [];
      
      // Track pool usage and order balance
      let usedBuyPool = 0;
      let usedSellPool = 0;
      let buyCount = 0;
      let sellCount = 0;
      
      // Limit how many bots can act this cycle
      const maxBotsThisCycle = 8 + Math.floor(Math.random() * 5);
      let botsActed = 0;

      // Each bot decides whether to trade
      for (let botIdx = 0; botIdx < botUsers.length && botsActed < maxBotsThisCycle; botIdx++) {
        const bot = botUsers[botIdx];
        const personality = assignPersonality(botIdx);
        
        if (!shouldTraderActNow(personality, sentiment)) continue;
        
        // Decide balanced buy or sell
        const side = decideBuySellBalanced(personality, sentiment, buyCount, sellCount);
        
        // Check remaining pool for this side
        const remainingBuyPool = poolUsdtBalance - usedBuyPool;
        const remainingSellPool = poolTokenValue - usedSellPool;
        const availableForOrder = side === 'buy' ? remainingBuyPool : remainingSellPool;
        
        if (availableForOrder < MIN_ORDER_USD) {
          continue;
        }
        
        // Calculate POOL-LIMITED size
        const usdSize = calculatePoolLimitedPositionSize(personality, sentiment, availableForOrder);
        
        if (usdSize < MIN_ORDER_USD) continue;
        
        // Calculate a clean, tick-rounded price (prevents huge visible gaps)
        const price = calculateOrderPrice(personality, side, currentPrice, sentiment);
        const amount = usdSize / price;
        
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
        
        if (side === 'buy') {
          usedBuyPool += usdSize;
          buyCount++;
        } else {
          usedSellPool += usdSize;
          sellCount++;
        }
        
        botsActed++;
      }

      // Insert orders
      if (newOrders.length > 0) {
        const { error } = await supabaseClient.from('orders').insert(newOrders);
        if (!error) {
          totalOrdersCreated += newOrders.length;
        }
      }

      console.log(`[AI Traders] ${token.symbol}: ${newOrders.length} orders (${buyCount} buy, ${sellCount} sell), Used: Buy $${usedBuyPool.toFixed(0)}, Sell $${usedSellPool.toFixed(0)}`);
    }

    console.log(`[AI Traders] Cycle complete: ${totalOrdersCreated} orders created`);

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: botUsers.length,
      tokensProcessed: tokens.length,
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
