import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs for market making (10 distinct bots with personalities)
const VIRTUAL_BOT_IDS = [
  '00000000-0001-0000-0000-000000000001', // Whale - large conservative trades
  '00000000-0001-0000-0000-000000000002', // Day Trader - medium frequent trades
  '00000000-0001-0000-0000-000000000003', // Scalper - small rapid trades
  '00000000-0001-0000-0000-000000000004', // Swing Trader - holds positions
  '00000000-0001-0000-0000-000000000005', // FOMO Buyer - chases momentum
  '00000000-0001-0000-0000-000000000006', // Value Hunter - buys dips
  '00000000-0001-0000-0000-000000000007', // Profit Taker - sells rallies
  '00000000-0001-0000-0000-000000000008', // Accumulator - steady buyer
  '00000000-0001-0000-0000-000000000009', // Distributor - steady seller
  '00000000-0001-0000-0000-000000000010', // Random Retail - unpredictable
];

// ============== HUMAN-LIKE BOT PERSONALITIES ==============
interface BotPersonality {
  id: string;
  name: string;
  minOrderUsd: number;
  maxOrderUsd: number;
  avgOrderUsd: number;
  tradingStyle: 'aggressive' | 'conservative' | 'neutral';
  preferredSide: 'buy' | 'sell' | 'both';
  activityLevel: number;
  holdDuration: 'short' | 'medium' | 'long';
  reactionSpeed: 'fast' | 'normal' | 'slow';
  riskTolerance: number;
}

// KUCOIN-LEVEL ULTRA-SMALL BOT PERSONALITIES
const BOT_PERSONALITIES: BotPersonality[] = [
  {
    id: VIRTUAL_BOT_IDS[0],
    name: 'Whale',
    minOrderUsd: 50,
    maxOrderUsd: 250,
    avgOrderUsd: 125,
    tradingStyle: 'conservative',
    preferredSide: 'both',
    activityLevel: 0.15,
    holdDuration: 'long',
    reactionSpeed: 'slow',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[1],
    name: 'Day Trader',
    minOrderUsd: 10,
    maxOrderUsd: 75,
    avgOrderUsd: 30,
    tradingStyle: 'aggressive',
    preferredSide: 'both',
    activityLevel: 0.6,
    holdDuration: 'short',
    reactionSpeed: 'fast',
    riskTolerance: 0.7,
  },
  {
    id: VIRTUAL_BOT_IDS[2],
    name: 'Scalper',
    minOrderUsd: 5,
    maxOrderUsd: 25,
    avgOrderUsd: 12,
    tradingStyle: 'aggressive',
    preferredSide: 'both',
    activityLevel: 0.8,
    holdDuration: 'short',
    reactionSpeed: 'fast',
    riskTolerance: 0.5,
  },
  {
    id: VIRTUAL_BOT_IDS[3],
    name: 'Swing Trader',
    minOrderUsd: 20,
    maxOrderUsd: 150,
    avgOrderUsd: 60,
    tradingStyle: 'neutral',
    preferredSide: 'both',
    activityLevel: 0.25,
    holdDuration: 'long',
    reactionSpeed: 'normal',
    riskTolerance: 0.4,
  },
  {
    id: VIRTUAL_BOT_IDS[4],
    name: 'FOMO Buyer',
    minOrderUsd: 10,
    maxOrderUsd: 50,
    avgOrderUsd: 25,
    tradingStyle: 'aggressive',
    preferredSide: 'buy',
    activityLevel: 0.5,
    holdDuration: 'short',
    reactionSpeed: 'fast',
    riskTolerance: 0.8,
  },
  {
    id: VIRTUAL_BOT_IDS[5],
    name: 'Value Hunter',
    minOrderUsd: 15,
    maxOrderUsd: 100,
    avgOrderUsd: 40,
    tradingStyle: 'conservative',
    preferredSide: 'buy',
    activityLevel: 0.35,
    holdDuration: 'medium',
    reactionSpeed: 'slow',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[6],
    name: 'Profit Taker',
    minOrderUsd: 10,
    maxOrderUsd: 75,
    avgOrderUsd: 30,
    tradingStyle: 'conservative',
    preferredSide: 'sell',
    activityLevel: 0.4,
    holdDuration: 'medium',
    reactionSpeed: 'normal',
    riskTolerance: 0.4,
  },
  {
    id: VIRTUAL_BOT_IDS[7],
    name: 'Accumulator',
    minOrderUsd: 10,
    maxOrderUsd: 50,
    avgOrderUsd: 25,
    tradingStyle: 'neutral',
    preferredSide: 'buy',
    activityLevel: 0.4,
    holdDuration: 'long',
    reactionSpeed: 'normal',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[8],
    name: 'Distributor',
    minOrderUsd: 10,
    maxOrderUsd: 50,
    avgOrderUsd: 25,
    tradingStyle: 'neutral',
    preferredSide: 'sell',
    activityLevel: 0.4,
    holdDuration: 'long',
    reactionSpeed: 'normal',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[9],
    name: 'Random Retail',
    minOrderUsd: 5,
    maxOrderUsd: 40,
    avgOrderUsd: 15,
    tradingStyle: 'neutral',
    preferredSide: 'both',
    activityLevel: 0.5,
    holdDuration: 'medium',
    reactionSpeed: 'normal',
    riskTolerance: 0.6,
  },
];

// ============== HUMAN-LIKE ORDER SIZE DISTRIBUTION ==============
class HumanOrderSizer {
  static readonly COMMON_ENDINGS = [0, 25, 50, 75, 100, 200, 250, 500, 1000];
  static readonly ROUND_NUMBERS = [100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 5000];
  
  static generateOrderSize(personality: BotPersonality, marketCondition: 'normal' | 'volatile' | 'calm'): number {
    const { minOrderUsd, maxOrderUsd, avgOrderUsd, tradingStyle, riskTolerance } = personality;
    
    let volatilityMultiplier = 1;
    if (marketCondition === 'volatile') {
      volatilityMultiplier = tradingStyle === 'aggressive' ? 1.5 : 0.7;
    } else if (marketCondition === 'calm') {
      volatilityMultiplier = tradingStyle === 'conservative' ? 1.3 : 0.9;
    }
    
    const logMean = Math.log(avgOrderUsd);
    const logStd = 0.5 + riskTolerance * 0.5;
    const rawSize = Math.exp(this.gaussianRandom(logMean, logStd)) * volatilityMultiplier;
    
    let size = Math.max(minOrderUsd, Math.min(maxOrderUsd, rawSize));
    
    if (Math.random() < 0.6) {
      size = this.roundToPsychological(size);
    }
    
    if (Math.random() < 0.15) {
      size += Math.floor(Math.random() * 10) - 5;
    }
    
    return Math.max(minOrderUsd, size);
  }
  
  static roundToPsychological(value: number): number {
    const nearest = this.ROUND_NUMBERS.reduce((prev, curr) => 
      Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
    );
    
    if (Math.random() < 0.7) {
      return nearest;
    }
    
    return Math.round(value / 25) * 25;
  }
  
  static gaussianRandom(mean = 0, stdDev = 1): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return z0 * stdDev + mean;
  }
}

// ============== HUMAN-LIKE SPREAD CONFIGURATION ==============
// WIDER SPREADS to allow real price movement & visible order book diversity
const SPREAD_CONFIG = {
  TIGHT_SPREAD_ENABLED: false,
  // 0.5% - 1.5% spread for realistic movement
  HALF_SPREAD_PERCENT: 0.005,  // 0.5% from mid price each side
  TOTAL_SPREAD_PERCENT: 0.01, // 1% total spread
  PRICE_DRIFT_THRESHOLD: 0.003, // Allow 0.3% drift before correction
  CLEANUP_BATCH_SIZE: 100,
  MAX_GAP_PERCENT: 0.003, // 0.3% max gap between orders
  MAX_SPREAD_PERCENT: 0.02, // 2% max spread allowed
  MIN_SPREAD_PERCENT: 0.002, // 0.2% min spread
  EXCHANGE_FEE_PERCENT: 0.001,
  MIN_PROFIT_MARGIN: 0.0005,
  GAMMA: 0.05,
  KAPPA: 1.5,
  TICK_SIZE: 0.0001,
  LEVELS_PER_SIDE: 15, // Less but more spread out levels
  LEVEL_INCREMENT_PERCENT: 0.002, // 0.2% between each level (was 0.00005%)
  BASE_ORDER_USD: 25,
  MIN_ORDER_USD: 5,
  MAX_ORDER_USD: 5000,  // Increased for whale orders
  WHALE_ORDER_USD: 2500, // Larger whale orders
  VOLATILITY_WINDOW_MS: 60_000,
  SAFETY_SPREAD_LIMIT: 0.03,
  // NEW: Realistic order size tiers (like real exchanges)
  // NOTE: These are DEFAULT values - use getScaledOrderTiers() for pool-aware sizing
  ORDER_SIZE_TIERS: [
    { weight: 0.60, min: 5, max: 50, name: 'retail' },      // 60% small orders
    { weight: 0.25, min: 50, max: 200, name: 'active' },    // 25% medium
    { weight: 0.12, min: 200, max: 1000, name: 'large' },   // 12% large
    { weight: 0.03, min: 1000, max: 5000, name: 'whale' },  // 3% whale
  ],
};

// ============== POOL-AWARE DYNAMIC ORDER SIZING ==============
// Scales order sizes based on total pool value - small pool = small orders, big pool = big orders
function getScaledOrderTiers(poolUsdt: number, poolTokens: number, price: number): Array<{ weight: number; min: number; max: number; name: string }> {
  const totalPoolValue = poolUsdt + (poolTokens * price);
  
  // Scale factor based on pool size (baseline: $1000 pool = 1x)
  const scaleFactor = Math.max(0.5, Math.min(10, totalPoolValue / 1000));
  
  // Micro pool ($0-$500): Very tiny orders
  if (totalPoolValue < 500) {
    return [
      { weight: 0.70, min: 1, max: Math.min(5, totalPoolValue * 0.02), name: 'micro' },
      { weight: 0.25, min: 3, max: Math.min(15, totalPoolValue * 0.05), name: 'retail' },
      { weight: 0.05, min: 10, max: Math.min(30, totalPoolValue * 0.08), name: 'active' },
    ];
  }
  
  // Small pool ($500-$2000): Small orders
  if (totalPoolValue < 2000) {
    return [
      { weight: 0.60, min: 3, max: 15 * scaleFactor, name: 'retail' },
      { weight: 0.28, min: 10, max: 50 * scaleFactor, name: 'active' },
      { weight: 0.10, min: 30, max: 100 * scaleFactor, name: 'large' },
      { weight: 0.02, min: 75, max: 200 * scaleFactor, name: 'whale' },
    ];
  }
  
  // Medium pool ($2000-$10000): Standard orders
  if (totalPoolValue < 10000) {
    return [
      { weight: 0.55, min: 5, max: 30 * scaleFactor, name: 'retail' },
      { weight: 0.28, min: 25, max: 100 * scaleFactor, name: 'active' },
      { weight: 0.13, min: 75, max: 300 * scaleFactor, name: 'large' },
      { weight: 0.04, min: 200, max: 750 * scaleFactor, name: 'whale' },
    ];
  }
  
  // Large pool ($10000-$100000): Bigger orders
  if (totalPoolValue < 100000) {
    return [
      { weight: 0.50, min: 10, max: 75 * scaleFactor, name: 'retail' },
      { weight: 0.28, min: 50, max: 250 * scaleFactor, name: 'active' },
      { weight: 0.15, min: 200, max: 1000 * scaleFactor, name: 'large' },
      { weight: 0.07, min: 500, max: 2500 * scaleFactor, name: 'whale' },
    ];
  }
  
  // Whale pool ($100000+): Major orders
  return [
    { weight: 0.45, min: 25, max: 150 * scaleFactor, name: 'retail' },
    { weight: 0.30, min: 100, max: 500 * scaleFactor, name: 'active' },
    { weight: 0.17, min: 400, max: 2000 * scaleFactor, name: 'large' },
    { weight: 0.08, min: 1500, max: 7500 * scaleFactor, name: 'whale' },
  ];
}

// Generate order size using pool-scaled tiers
function generatePoolScaledOrderSize(pool: PoolDistribution, price: number): number {
  const tiers = getScaledOrderTiers(pool.totalUsdt, pool.totalTokens, price);
  const random = Math.random();
  let cumWeight = 0;
  
  for (const tier of tiers) {
    cumWeight += tier.weight;
    if (random <= cumWeight) {
      // Generate random size within tier
      let size = tier.min + Math.random() * (tier.max - tier.min);
      
      // Apply psychological rounding
      if (size > 100 && Math.random() < 0.7) {
        size = Math.round(size / 50) * 50; // Round to nearest $50
      }
      if (size > 500 && Math.random() < 0.8) {
        size = Math.round(size / 100) * 100; // Round to nearest $100
      }
      
      // Cap at pool per-trade limit
      return Math.min(size, pool.maxBuyPerTrade);
    }
  }
  
  return SPREAD_CONFIG.BASE_ORDER_USD;
}

// ============== POOL BALANCE DISTRIBUTION ==============
interface PoolDistribution {
  totalUsdt: number;
  totalTokens: number;
  perBotUsdt: number;
  perBotTokens: number;
  maxBuyPerTrade: number;
  maxSellPerTrade: number;
}

function getPoolDistribution(
  poolData: { usdt_balance: number; token_balance: number; max_usdt_per_trade?: number; max_token_per_trade?: number } | null
): PoolDistribution {
  const botCount = VIRTUAL_BOT_IDS.length; // 10 bots
  
  if (!poolData) {
    // Unlimited virtual liquidity (legacy fallback)
    return {
      totalUsdt: Infinity,
      totalTokens: Infinity,
      perBotUsdt: 10000,  // Virtual $10k per bot
      perBotTokens: 10000,
      maxBuyPerTrade: 1000,
      maxSellPerTrade: 1000,
    };
  }
  
  const totalUsdt = parseFloat(String(poolData.usdt_balance || 0));
  const totalTokens = parseFloat(String(poolData.token_balance || 0));
  
  return {
    totalUsdt,
    totalTokens,
    perBotUsdt: totalUsdt / botCount,
    perBotTokens: totalTokens / botCount,
    maxBuyPerTrade: parseFloat(String(poolData.max_usdt_per_trade || 500)),
    maxSellPerTrade: parseFloat(String(poolData.max_token_per_trade || 500)),
  };
}

// Generate tiered order sizes like real exchanges
// UPDATED: Now uses pool-scaled dynamic tiers instead of fixed values
function generateTieredOrderSize(pool: PoolDistribution, price: number = 1): number {
  // Use the new pool-scaled function for dynamic sizing
  return generatePoolScaledOrderSize(pool, price);
}

// ============== PUMP PROTECTION ENGINE ==============
class PumpProtectionEngine {
  // Check if token is in "pumped" state
  static isPumped(
    currentPrice: number,
    open24h: number,
    threshold: number = 0.05  // 5% threshold
  ): boolean {
    if (open24h <= 0) return false;
    const pumpPercent = (currentPrice - open24h) / open24h;
    return pumpPercent > threshold;
  }
  
  // Calculate pump percentage
  static getPumpPercent(currentPrice: number, open24h: number): number {
    if (open24h <= 0) return 0;
    return (currentPrice - open24h) / open24h;
  }
  
  // Calculate "safe buy zone" - where bot should place buy orders
  static getSafeBuyZone(
    currentPrice: number,
    pumpPercent: number
  ): { minBuy: number; maxBuy: number; spreadMultiplier: number } {
    // If pumped 10%, bot should buy 5-8% below current price
    const safetyBuffer = Math.min(pumpPercent * 0.5, 0.08); // Max 8% buffer
    
    return {
      minBuy: currentPrice * (1 - safetyBuffer - 0.02),
      maxBuy: currentPrice * (1 - safetyBuffer * 0.5),
      spreadMultiplier: 1 + pumpPercent * 2, // Wider spread when pumped
    };
  }
  
  // Limit buy order sizes when pumped
  static limitBuySize(
    originalSize: number,
    pumpPercent: number,
    pool: PoolDistribution
  ): number {
    // Higher pump = smaller buys
    const sizeMultiplier = Math.max(0.1, 1 - pumpPercent * 5);
    const limitedSize = originalSize * sizeMultiplier;
    
    // Also cap at max per trade
    return Math.min(limitedSize, pool.maxBuyPerTrade * 0.5);
  }
  
  // Strategy when user sells after pump - should bot buy?
  static handlePumpedSell(
    sellPrice: number,
    open24h: number,
    sellAmount: number,
    pool: PoolDistribution
  ): { shouldBuy: boolean; buyPrice: number; buyAmount: number; reason: string } {
    const pumpPercent = (sellPrice - open24h) / open24h;
    
    // If price is >8% above 24h open, DON'T buy aggressively
    if (pumpPercent > 0.08) {
      return {
        shouldBuy: false,
        buyPrice: 0,
        buyAmount: 0,
        reason: `Price ${(pumpPercent * 100).toFixed(1)}% above open - avoiding buy`,
      };
    }
    
    // If 5-8% pump, buy only at significant discount
    if (pumpPercent > 0.05) {
      const discountedPrice = sellPrice * 0.97; // Buy 3% below
      const reducedAmount = sellAmount * 0.3;   // Only 30% of sell
      return {
        shouldBuy: true,
        buyPrice: discountedPrice,
        buyAmount: Math.min(reducedAmount, pool.maxBuyPerTrade / sellPrice),
        reason: `Moderate pump - limited buy at ${discountedPrice.toFixed(4)}`,
      };
    }
    
    // Normal market - full participation
    return {
      shouldBuy: true,
      buyPrice: sellPrice * 0.995, // Small 0.5% discount
      buyAmount: Math.min(sellAmount, pool.maxBuyPerTrade / sellPrice),
      reason: 'Normal market conditions',
    };
  }
}

// ============== INVENTORY MANIPULATION CONFIGURATION ==============
const INVENTORY_MANIPULATION_CONFIG = {
  TARGET_INVENTORY: 50000,
  HIGH_THRESHOLD: 75000,
  LOW_THRESHOLD: 25000,
  FOMO_BUY_MULTIPLIER: 2.5,
  SELL_WALL_SIZE_USD: 1000,
  OFFLOAD_ASK_DISCOUNT: 0.003,
  ACCUMULATION_BID_PREMIUM: 0.002,
  MANIPULATION_COOLDOWN_MS: 30000,
};

// ============== ORDER IMBALANCE DETECTION ==============
interface OrderImbalance {
  buyPressure: number;
  sellPressure: number;
  imbalanceRatio: number;
  suggestedBias: number;
}

function detectOrderImbalance(
  buyOrders: any[],
  sellOrders: any[]
): OrderImbalance {
  const buyPressure = buyOrders.reduce(
    (sum, o) => sum + (o.amount - (o.filled_amount || 0)) * o.price, 0
  );
  const sellPressure = sellOrders.reduce(
    (sum, o) => sum + (o.amount - (o.filled_amount || 0)) * o.price, 0
  );
  
  const imbalanceRatio = sellPressure > 0 
    ? buyPressure / sellPressure 
    : buyPressure > 0 ? 2 : 1;
  
  let suggestedBias = 0;
  if (imbalanceRatio > 1.5) {
    suggestedBias = -0.001;
  } else if (imbalanceRatio < 0.67) {
    suggestedBias = 0.001;
  }
  
  return { buyPressure, sellPressure, imbalanceRatio, suggestedBias };
}

function applyImbalanceBias(
  patternPrice: number,
  imbalance: OrderImbalance,
  currentPrice: number
): number {
  const biasedPrice = patternPrice + currentPrice * imbalance.suggestedBias;
  return MeanReversionGuard.clampPriceMove(currentPrice, biasedPrice, 0.00005);
}

// ============== HUMAN-LIKE TRADING BEHAVIOR ENGINE ==============
class HumanTradingBehavior {
  static selectActiveBots(
    currentPrice: number,
    priceChange: number,
    volatility: number,
    hour: number
  ): BotPersonality[] {
    const activeBots: BotPersonality[] = [];
    
    const isVolatile = volatility > 0.03;
    const isBullish = priceChange > 0.005;
    const isBearish = priceChange < -0.005;
    const isPeakHour = (hour >= 9 && hour <= 11) || (hour >= 14 && hour <= 16);
    
    for (const bot of BOT_PERSONALITIES) {
      let activationChance = bot.activityLevel;
      
      if (hour >= 22 || hour <= 6) {
        activationChance *= 0.3;
      } else if (isPeakHour) {
        activationChance *= 1.5;
      }
      
      if (isVolatile) {
        if (bot.tradingStyle === 'aggressive') activationChance *= 1.5;
        if (bot.tradingStyle === 'conservative') activationChance *= 0.5;
      }
      
      if (isBullish && bot.preferredSide === 'buy') activationChance *= 1.3;
      if (isBearish && bot.preferredSide === 'sell') activationChance *= 1.3;
      
      if (bot.name === 'FOMO Buyer' && isBullish) activationChance *= 2;
      if (bot.name === 'Value Hunter' && isBearish) activationChance *= 2;
      if (bot.name === 'Profit Taker' && isBullish) activationChance *= 1.8;
      
      activationChance *= 0.7 + Math.random() * 0.6;
      
      if (Math.random() < activationChance) {
        activeBots.push(bot);
      }
    }
    
    if (activeBots.length < 2) {
      const inactiveBots = BOT_PERSONALITIES.filter(b => !activeBots.includes(b));
      const shuffled = inactiveBots.sort(() => Math.random() - 0.5);
      activeBots.push(...shuffled.slice(0, 2 - activeBots.length));
    }
    
    return activeBots.slice(0, 6);
  }
  
  static generateOrderTiming(): { delay: number; shouldPlace: boolean } {
    if (Math.random() < 0.3) {
      return { delay: 0, shouldPlace: false };
    }
    const delay = Math.floor(Math.random() * 500);
    return { delay, shouldPlace: true };
  }
  
  static determineOrderSide(
    bot: BotPersonality,
    sentiment: number,
    priceChange: number
  ): 'buy' | 'sell' {
    if (bot.preferredSide === 'buy') {
      return Math.random() < 0.8 ? 'buy' : 'sell';
    }
    if (bot.preferredSide === 'sell') {
      return Math.random() < 0.8 ? 'sell' : 'buy';
    }
    
    const buyProbability = 0.5 + sentiment * 0.2 + (Math.random() - 0.5) * 0.3;
    
    if (bot.tradingStyle === 'aggressive' && Math.random() < 0.2) {
      return priceChange > 0 ? 'sell' : 'buy';
    }
    
    return Math.random() < buyProbability ? 'buy' : 'sell';
  }
  
  static calculatePriceOffset(
    bot: BotPersonality,
    side: 'buy' | 'sell',
    currentPrice: number,
    spread: number
  ): number {
    const halfSpread = spread / 2;
    let offset = halfSpread * (0.5 + Math.random() * 0.5);
    
    if (bot.tradingStyle === 'aggressive') {
      offset *= 0.5;
    }
    if (bot.tradingStyle === 'conservative') {
      offset *= 1.5;
    }
    
    offset += currentPrice * (Math.random() - 0.5) * 0.0005;
    return side === 'buy' ? -offset : offset;
  }
}

// ============== SMART ORDER BOOK GENERATOR ==============
class SmartOrderBook {
  static build(
    currentPrice: number,
    sentiment: number,
    volatility: number,
    activeBots: BotPersonality[],
    tokenMultipliers?: TokenAlgorithmMultipliers,
    poolDistribution?: PoolDistribution,  // NEW: Pool balance distribution
    open24h?: number  // NEW: For pump detection
  ): { buyOrders: any[]; sellOrders: any[] } {
    const tickSize = SPREAD_CONFIG.TICK_SIZE;
    const pool = poolDistribution || getPoolDistribution(null);
    
    // Check if pumped
    const pumpPercent = open24h && open24h > 0 
      ? PumpProtectionEngine.getPumpPercent(currentPrice, open24h)
      : 0;
    const isPumped = pumpPercent > 0.05;
    
    // Apply token-specific spread multiplier from algorithm_config
    let spreadMultiplier = tokenMultipliers?.spreadMultiplier ?? 1.0;
    
    // Wider spread when pumped
    if (isPumped) {
      const safeZone = PumpProtectionEngine.getSafeBuyZone(currentPrice, pumpPercent);
      spreadMultiplier *= safeZone.spreadMultiplier;
    }
    
    const baseSpread = currentPrice * SPREAD_CONFIG.TOTAL_SPREAD_PERCENT;
    const spread = baseSpread * spreadMultiplier;
    
    const bestBid = roundToTick(currentPrice - spread / 2, tickSize);
    const bestAsk = roundToTick(currentPrice + spread / 2, tickSize);
    
    const marketCondition: 'normal' | 'volatile' | 'calm' = 
      volatility > 0.03 ? 'volatile' : volatility < 0.01 ? 'calm' : 'normal';
    
    // Pass pool and pump info to ladder generator
    const { denseBuys, denseSells } = this.generateDenseOrderLadder(
      currentPrice, 
      tickSize, 
      pool, 
      isPumped, 
      pumpPercent,
      open24h
    );
    
    const personalityBuys: any[] = [];
    const personalitySells: any[] = [];
    
    for (const bot of activeBots) {
      const orderCount = bot.tradingStyle === 'aggressive' ? 
        Math.floor(1 + Math.random() * 3) : 
        Math.floor(1 + Math.random() * 2);
      
      for (let i = 0; i < orderCount; i++) {
        const side = HumanTradingBehavior.determineOrderSide(bot, sentiment, 0);
        const orderSizeUsd = HumanOrderSizer.generateOrderSize(bot, marketCondition);
        
        const priceOffset = HumanTradingBehavior.calculatePriceOffset(bot, side, currentPrice, spread);
        const basePrice = side === 'buy' ? bestBid : bestAsk;
        const orderPrice = roundToTick(basePrice + priceOffset, tickSize);
        
        const depthMultiplier = 1 + Math.random() * (bot.riskTolerance * 2);
        const finalPrice = side === 'buy' ?
          roundToTick(orderPrice - spread * i * depthMultiplier, tickSize) :
          roundToTick(orderPrice + spread * i * depthMultiplier, tickSize);
        
        const order = {
          user_id: bot.id,
          side,
          order_type: 'limit',
          price: finalPrice,
          amount: orderSizeUsd / finalPrice,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        };
        
        if (side === 'buy') {
          personalityBuys.push(order);
        } else {
          personalitySells.push(order);
        }
      }
    }
    
    const mergedBuys = this.mergeAndDedupe([...denseBuys, ...personalityBuys], currentPrice, tickSize);
    const mergedSells = this.mergeAndDedupe([...denseSells, ...personalitySells], currentPrice, tickSize);
    
    const repairedBuys = this.repairGaps(mergedBuys, 'buy', currentPrice, tickSize);
    const repairedSells = this.repairGaps(mergedSells, 'sell', currentPrice, tickSize);
    
    this.addSupportResistanceLevels(repairedBuys, repairedSells, currentPrice, tickSize);
    
    // FIX: Tighter filter range to ensure orders stay close to mid price
    let buyOrders = this.filterToRange(repairedBuys, currentPrice, 0.02);
    let sellOrders = this.filterToRange(repairedSells, currentPrice, 0.02);
    
    // NEW: ENSURE MINIMUM ORDERBOOK DEPTH based on pool size
    const minDepthResult = this.ensureMinimumDepth(buyOrders, sellOrders, currentPrice, tickSize, pool);
    buyOrders = minDepthResult.buyOrders;
    sellOrders = minDepthResult.sellOrders;
    
    buyOrders.sort((a, b) => b.price - a.price);
    sellOrders.sort((a, b) => a.price - b.price);
    
    // Log pool-scaled orderbook stats
    const totalBuyValue = buyOrders.reduce((sum, o) => sum + o.amount * o.price, 0);
    const totalSellValue = sellOrders.reduce((sum, o) => sum + o.amount * o.price, 0);
    console.log(`[Pool-Scaled] Pool: $${(pool.totalUsdt + pool.totalTokens * currentPrice).toFixed(0)} | Orders: ${buyOrders.length} buys ($${totalBuyValue.toFixed(0)}), ${sellOrders.length} sells ($${totalSellValue.toFixed(0)})`);
    
    return { buyOrders, sellOrders };
  }
  
  // ============== MINIMUM ORDERBOOK DEPTH ENFORCEMENT ==============
  // Ensures there are always enough orders per side to provide liquidity
  static ensureMinimumDepth(
    buyOrders: any[],
    sellOrders: any[],
    midPrice: number,
    tickSize: number,
    pool: PoolDistribution
  ): { buyOrders: any[]; sellOrders: any[] } {
    const totalPoolValue = pool.totalUsdt + (pool.totalTokens * midPrice);
    
    // Minimum orders based on pool value
    const minOrders = totalPoolValue > 10000 ? 15 :
                      totalPoolValue > 5000 ? 12 :
                      totalPoolValue > 2000 ? 10 :
                      totalPoolValue > 1000 ? 8 :
                      totalPoolValue > 500 ? 6 : 4;
    
    // Add more buy orders if needed
    while (buyOrders.length < minOrders) {
      const idx = buyOrders.length;
      const offset = 0.002 + (idx * 0.001); // 0.2% to 1.5% from mid
      const price = roundToTick(midPrice * (1 - offset), tickSize);
      const size = generatePoolScaledOrderSize(pool, midPrice);
      const botIdx = idx % VIRTUAL_BOT_IDS.length;
      
      buyOrders.push({
        user_id: VIRTUAL_BOT_IDS[botIdx],
        side: 'buy',
        order_type: 'limit',
        price: price,
        amount: size / price,
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
    }
    
    // Add more sell orders if needed
    while (sellOrders.length < minOrders) {
      const idx = sellOrders.length;
      const offset = 0.002 + (idx * 0.001);
      const price = roundToTick(midPrice * (1 + offset), tickSize);
      const size = generatePoolScaledOrderSize(pool, midPrice);
      const botIdx = (idx + 5) % VIRTUAL_BOT_IDS.length;
      
      sellOrders.push({
        user_id: VIRTUAL_BOT_IDS[botIdx],
        side: 'sell',
        order_type: 'limit',
        price: price,
        amount: size / price,
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
    }
    
    return { buyOrders, sellOrders };
  }
  
  static generateDenseOrderLadder(
    midPrice: number,
    tickSize: number,
    pool?: PoolDistribution,
    isPumped?: boolean,
    pumpPercent?: number,
    open24h?: number
  ): { denseBuys: any[]; denseSells: any[] } {
    const denseBuys: any[] = [];
    const denseSells: any[] = [];
    
    const levelsPerSide = SPREAD_CONFIG.LEVELS_PER_SIDE;
    const poolDist = pool || getPoolDistribution(null);
    const pumped = isPumped || false;
    const pumpPct = pumpPercent || 0;
    
    // Track pool usage to not exceed limits
    let usedUsdt = 0;
    let usedTokens = 0;
    
    const seed = Math.floor(midPrice * 10000) % 1000;
    const seededRandom = (index: number) => {
      const x = Math.sin((seed + index) * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    
    for (let i = 0; i < levelsPerSide; i++) {
      // FIX: TIGHT SPREAD around mid price (0.1% - 1% max from mid)
      const levelPercent = 0.001 + (i * 0.0008); // 0.1% to ~1.3%
      const baseOffset = midPrice * Math.min(levelPercent, 0.013);
      const randomOffset = baseOffset * (0.9 + seededRandom(i) * 0.2);
      
      // ============== SELL ORDERS (token liquidity) ==============
      const sellPrice = roundToTick(midPrice + randomOffset, tickSize);
      // Use pool-scaled order sizing
      let sellUsd = generatePoolScaledOrderSize(poolDist, midPrice);
      const sellTokens = sellUsd / sellPrice;
      const sellBotIdx = (i * 3 + 1) % VIRTUAL_BOT_IDS.length;
      
      // Check pool limit (80% max usage)
      if (usedTokens + sellTokens <= poolDist.totalTokens * 0.8) {
        if (sellPrice < midPrice * 1.02 && sellPrice > midPrice) {
          denseSells.push({
            user_id: VIRTUAL_BOT_IDS[sellBotIdx],
            side: 'sell',
            order_type: 'limit',
            price: sellPrice,
            amount: sellTokens,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
          usedTokens += sellTokens;
        }
      }
      
      // ============== BUY ORDERS (USDT liquidity) - with pump protection ==============
      let buyPrice = roundToTick(midPrice - randomOffset, tickSize);
      // Use pool-scaled order sizing
      let buyUsd = generatePoolScaledOrderSize(poolDist, midPrice);
      
      // If pumped, reduce buy sizes and lower buy prices
      if (pumped && pumpPct > 0.05) {
        buyUsd = PumpProtectionEngine.limitBuySize(buyUsd, pumpPct, poolDist);
        const safeZone = PumpProtectionEngine.getSafeBuyZone(midPrice, pumpPct);
        buyPrice = Math.min(buyPrice, safeZone.maxBuy);
      }
      
      const buyTokens = buyUsd / buyPrice;
      const buyBotIdx = (i * 3) % VIRTUAL_BOT_IDS.length;
      
      // Check pool limit (80% max usage)
      if (usedUsdt + buyUsd <= poolDist.totalUsdt * 0.8) {
        if (buyPrice > midPrice * 0.98 && buyPrice < midPrice) {
          denseBuys.push({
            user_id: VIRTUAL_BOT_IDS[buyBotIdx],
            side: 'buy',
            order_type: 'limit',
            price: buyPrice,
            amount: buyTokens,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
          usedUsdt += buyUsd;
        }
      }
    }
    
    return { denseBuys, denseSells };
  }
  
  static mergeAndDedupe(orders: any[], midPrice: number, tickSize: number): any[] {
    const priceMap = new Map<number, any>();
    
    for (const order of orders) {
      const priceKey = roundToTick(order.price, tickSize);
      
      if (priceMap.has(priceKey)) {
        const existing = priceMap.get(priceKey);
        existing.amount += order.amount;
      } else {
        priceMap.set(priceKey, { ...order, price: priceKey });
      }
    }
    
    return Array.from(priceMap.values());
  }
  
  static repairGaps(
    orders: any[],
    side: 'buy' | 'sell',
    midPrice: number,
    tickSize: number
  ): any[] {
    const maxGapPercent = SPREAD_CONFIG.MAX_GAP_PERCENT;
    
    const sorted = [...orders].sort((a, b) => 
      side === 'buy' ? b.price - a.price : a.price - b.price
    );
    
    const repairedOrders: any[] = [];
    let lastPrice = midPrice;
    
    for (const order of sorted) {
      const gap = Math.abs(order.price - lastPrice) / lastPrice;
      
      if (gap > maxGapPercent) {
        const steps = Math.ceil(gap / maxGapPercent);
        const stepSize = (order.price - lastPrice) / steps;
        
        for (let i = 1; i < steps; i++) {
          const fillerPrice = roundToTick(lastPrice + stepSize * i, tickSize);
          const fillerUsd = 25 + Math.random() * 25;
          const fillerAmount = fillerUsd / fillerPrice;
          const botId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
          
          repairedOrders.push({
            user_id: botId,
            side,
            order_type: 'limit',
            price: fillerPrice,
            amount: fillerAmount,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
        }
      }
      
      repairedOrders.push(order);
      lastPrice = order.price;
    }
    
    return repairedOrders;
  }
  
  static filterToRange(orders: any[], midPrice: number, rangePercent: number): any[] {
    const minPrice = midPrice * (1 - rangePercent);
    const maxPrice = midPrice * (1 + rangePercent);
    return orders.filter(o => o.price >= minPrice && o.price <= maxPrice);
  }
  
  static addSupportResistanceLevels(
    buyOrders: any[],
    sellOrders: any[],
    currentPrice: number,
    tickSize: number
  ): void {
    const levels = [
      Math.floor(currentPrice * 0.95 / 0.1) * 0.1,
      Math.floor(currentPrice * 0.97 / 0.1) * 0.1,
      Math.ceil(currentPrice * 1.03 / 0.1) * 0.1,
      Math.ceil(currentPrice * 1.05 / 0.1) * 0.1,
    ];
    
    for (const level of levels) {
      if (level < currentPrice) {
        const orderSize = SPREAD_CONFIG.WHALE_ORDER_USD * (0.5 + Math.random() * 1);
        buyOrders.push({
          user_id: VIRTUAL_BOT_IDS[0],
          side: 'buy',
          order_type: 'limit',
          price: roundToTick(level, tickSize),
          amount: orderSize / level,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      } else {
        const orderSize = SPREAD_CONFIG.WHALE_ORDER_USD * (0.5 + Math.random() * 1);
        sellOrders.push({
          user_id: VIRTUAL_BOT_IDS[0],
          side: 'sell',
          order_type: 'limit',
          price: roundToTick(level, tickSize),
          amount: orderSize / level,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }
    }
  }
}

// ============== HUMAN-LIKE TRADE GENERATOR (VISIBLE PRICE MOVEMENT) ==============
class HumanTradeGenerator {
  static generateTrades(
    lastPrice: number,
    targetPrice: number,
    activeBots: BotPersonality[],
    sentiment: number,
    volatility: number
  ): any[] {
    const trades: any[] = [];
    
    if (activeBots.length < 2) return trades;
    
    // Generate 3-8 trades per tick (realistic volume)
    const baseTradeCount = 3 + Math.floor(Math.random() * 5);
    const volatilityBonus = Math.floor(volatility * 100);
    const tradeCount = Math.min(baseTradeCount + volatilityBonus, 10);
    
    let currentPrice = lastPrice;
    
    // REALISTIC PRICE STEP: 0.05% - 0.2% per trade for visible movement
    const priceDiff = targetPrice - lastPrice;
    const direction = priceDiff >= 0 ? 1 : -1;
    
    // Each trade moves price 0.05% - 0.15%
    const minStepPercent = 0.0005; // 0.05%
    const maxStepPercent = 0.0015; // 0.15%
    
    for (let i = 0; i < tradeCount; i++) {
      const buyerCandidates = activeBots.filter(b => b.preferredSide !== 'sell');
      const sellerCandidates = activeBots.filter(b => b.preferredSide !== 'buy');
      
      if (buyerCandidates.length === 0 || sellerCandidates.length === 0) continue;
      
      const buyer = buyerCandidates[Math.floor(Math.random() * buyerCandidates.length)];
      let seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
      
      // Ensure different buyer and seller
      let attempts = 0;
      while (seller.id === buyer.id && sellerCandidates.length > 1 && attempts < 5) {
        seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
        attempts++;
      }
      
      if (seller.id === buyer.id) continue;
      
      // Random step within range, respecting direction
      const stepPercent = minStepPercent + Math.random() * (maxStepPercent - minStepPercent);
      const priceStep = currentPrice * stepPercent * direction;
      
      // Add human-like noise (sometimes price goes against trend)
      const noiseChance = Math.random();
      let finalStep = priceStep;
      if (noiseChance < 0.2) {
        // 20% chance: counter-trend move
        finalStep = -priceStep * (0.3 + Math.random() * 0.5);
      } else if (noiseChance < 0.4) {
        // 20% chance: exaggerated move
        finalStep = priceStep * (1.2 + Math.random() * 0.5);
      }
      
      currentPrice += finalStep;
      
      // Ensure price stays positive
      currentPrice = Math.max(currentPrice, lastPrice * 0.95);
      
      // Generate realistic trade size
      const buyerSize = HumanOrderSizer.generateOrderSize(buyer, 'normal');
      const sellerSize = HumanOrderSizer.generateOrderSize(seller, 'normal');
      const tradeUsd = Math.min(buyerSize, sellerSize) * (0.2 + Math.random() * 0.5);
      const tradeAmount = tradeUsd / currentPrice;
      
      trades.push({
        price: currentPrice,
        amount: tradeAmount,
        total: currentPrice * tradeAmount,
        buyer_id: buyer.id,
        seller_id: seller.id,
      });
    }
    
    return trades;
  }
}

// ============== INVENTORY MANIPULATION ENGINE ==============
class InventoryManipulationEngine {
  static getPhase(inventory: number): 'offload' | 'accumulate' | 'neutral' {
    if (inventory > INVENTORY_MANIPULATION_CONFIG.HIGH_THRESHOLD) return 'offload';
    if (inventory < INVENTORY_MANIPULATION_CONFIG.LOW_THRESHOLD) return 'accumulate';
    return 'neutral';
  }

  static generateOffloadStrategy(
    midPrice: number,
    inventory: number,
    volatility: number
  ): { askAdjustment: number; fakeBuyTrades: number; sellPressure: number } {
    const target = INVENTORY_MANIPULATION_CONFIG.TARGET_INVENTORY;
    const excessRatio = Math.max(0, (inventory - target) / target);
    const volMultiplier = 1 + volatility * 2;
    
    return {
      askAdjustment: -midPrice * 0.001 * Math.min(excessRatio, 5) * volMultiplier,
      fakeBuyTrades: Math.floor(3 + excessRatio * 2),
      sellPressure: 1 + excessRatio * 0.5,
    };
  }

  static generateAccumulationStrategy(
    midPrice: number,
    inventory: number
  ): { bidAdjustment: number; sellWalls: { price: number; size: number }[]; buyPressure: number } {
    const lowThreshold = INVENTORY_MANIPULATION_CONFIG.LOW_THRESHOLD;
    const deficitRatio = Math.max(0, (lowThreshold - inventory) / lowThreshold);
    
    const sellWalls: { price: number; size: number }[] = [];
    for (let i = 0; i < 3; i++) {
      sellWalls.push({
        price: midPrice * (1.01 + i * 0.01),
        size: INVENTORY_MANIPULATION_CONFIG.SELL_WALL_SIZE_USD * (1 + deficitRatio),
      });
    }
    
    return {
      bidAdjustment: midPrice * 0.001 * deficitRatio,
      sellWalls,
      buyPressure: 1 + deficitRatio * 0.5,
    };
  }

  static generateFOMOTrades(
    currentPrice: number,
    count: number,
    activeBots: BotPersonality[]
  ): any[] {
    const trades: any[] = [];
    const buyerBots = activeBots.filter(b => b.preferredSide !== 'sell');
    const sellerBots = activeBots.filter(b => b.preferredSide !== 'buy');
    
    if (buyerBots.length === 0 || sellerBots.length === 0) return trades;
    
    const randomizedCount = Math.max(2, Math.floor(count * (0.7 + Math.random() * 0.6)));
    
    for (let i = 0; i < randomizedCount; i++) {
      const priceIncrease = 0.0001 + Math.random() * 0.0001;
      const tradePrice = currentPrice * (1 + priceIncrease * (i + 1));
      
      const buyer = buyerBots[i % buyerBots.length];
      const seller = sellerBots[i % sellerBots.length];
      
      if (buyer.id === seller.id) continue;
      
      const baseUsd = HumanOrderSizer.generateOrderSize(buyer, 'volatile') * 0.3;
      const amount = baseUsd / tradePrice;
      
      trades.push({
        price: tradePrice,
        amount,
        total: tradePrice * amount,
        buyer_id: buyer.id,
        seller_id: seller.id,
        isFOMO: true,
      });
    }
    
    return trades;
  }

  static shouldManipulate(lastManipulationTime: number | null): boolean {
    if (!lastManipulationTime) return true;
    return Date.now() - lastManipulationTime >= INVENTORY_MANIPULATION_CONFIG.MANIPULATION_COOLDOWN_MS;
  }
}

// ============== AVELLANEDA-STOIKOV ENGINE ==============
class AvellanedaStoikovEngine {
  static calculateMidPrice(bestBid: number, bestAsk: number): number {
    if (bestBid <= 0 || bestAsk <= 0) {
      return bestAsk > 0 ? bestAsk : bestBid;
    }
    return (bestBid + bestAsk) / 2;
  }

  static calculateVolatility(priceHistory: number[]): number {
    if (priceHistory.length < 2) return 0.02;
    
    const returns: number[] = [];
    for (let i = 1; i < priceHistory.length; i++) {
      const ret = (priceHistory[i] - priceHistory[i - 1]) / priceHistory[i - 1];
      returns.push(ret);
    }
    
    if (returns.length === 0) return 0.02;
    
    const meanReturn = returns.reduce((sum, r) => sum + r, 0) / returns.length;
    const variance = returns.reduce((sum, r) => sum + Math.pow(r - meanReturn, 2), 0) / returns.length;
    const stdDev = Math.sqrt(variance);
    
    return Math.max(0.005, Math.min(0.10, stdDev));
  }

  static calculateTightQuotes(midPrice: number): { bidPrice: number; askPrice: number } {
    return {
      bidPrice: midPrice * (1 - SPREAD_CONFIG.HALF_SPREAD_PERCENT),
      askPrice: midPrice * (1 + SPREAD_CONFIG.HALF_SPREAD_PERCENT),
    };
  }

  static isOrderWithinBounds(orderPrice: number, lastTradePrice: number): boolean {
    if (lastTradePrice <= 0) return true;
    
    const maxPrice = lastTradePrice * (1 + SPREAD_CONFIG.MAX_GAP_PERCENT);
    const minPrice = lastTradePrice * (1 - SPREAD_CONFIG.MAX_GAP_PERCENT);
    
    return orderPrice >= minPrice && orderPrice <= maxPrice;
  }
}

// ============== ADVANCED CHAOS ENGINE - MULTI-LAYER UNPREDICTABILITY ==============
class AdvancedChaosEngine {
  // Layer 1: Cryptographic-quality seed generation
  static generateCryptoSeed(timestamp: number, tokenSymbol: string): number {
    const symbolHash = tokenSymbol.split('').reduce((a, c, i) => a + c.charCodeAt(0) * (i + 7), 0);
    const timeSeed = Math.sin(timestamp * 0.00017 + symbolHash) * 10000;
    return timeSeed - Math.floor(timeSeed);
  }
  
  // Layer 2: Lorenz attractor-inspired chaos
  static lorenzChaos(x: number, y: number, z: number, dt: number = 0.01): { x: number; y: number; z: number } {
    const sigma = 10;
    const rho = 28;
    const beta = 8 / 3;
    
    const dx = sigma * (y - x);
    const dy = x * (rho - z) - y;
    const dz = x * y - beta * z;
    
    return {
      x: x + dx * dt,
      y: y + dy * dt,
      z: z + dz * dt
    };
  }
  
  // Layer 3: Token-specific personality mutation
  static mutatePersonality(tokenSymbol: string, timestamp: number): number {
    const hour = new Date(timestamp).getHours();
    const minute = new Date(timestamp).getMinutes();
    const symbolWeight = tokenSymbol.length * 3.7;
    
    // Different tokens behave differently at different times
    const mutation = Math.sin(symbolWeight * hour + minute * 0.1) * 0.5 + 0.5;
    return mutation;
  }
  
  // Layer 4: Market microstructure noise
  static microstructureNoise(priceHistory: number[], depth: number): number {
    if (priceHistory.length < 3) return 0;
    
    const last3 = priceHistory.slice(-3);
    const momentum = (last3[2] - last3[0]) / last3[0];
    const depthFactor = Math.log(Math.max(1, depth)) / 10;
    
    // Noise inversely correlated with depth (thin books = more noise)
    const noise = (1 - depthFactor) * momentum * Math.random();
    return noise;
  }
  
  // Layer 5: Multi-fractal dimension jump
  static fractalJump(baseMove: number, scale: number = 1): number {
    // REDUCED jumps - more gradual price movement
    const u = Math.random();
    if (u < 0.97) {
      // Normal move (97% of time) - very smooth
      return baseMove * (0.9 + Math.random() * 0.2) * scale;
    } else if (u < 0.995) {
      // Medium jump (2.5% of time) - still constrained
      return baseMove * (1.1 + Math.random() * 0.3) * scale;
    } else {
      // Larger jump (0.5% of time) - rare and still controlled
      return baseMove * (1.3 + Math.random() * 0.5) * scale;
    }
  }
  
  // MAIN: Generate completely unpredictable price factor
  static generateChaosFactor(
    timestamp: number,
    tokenSymbol: string,
    priceHistory: number[],
    orderbookDepth: number,
    patternPhase: number
  ): number {
    // Combine all chaos layers
    const cryptoSeed = this.generateCryptoSeed(timestamp, tokenSymbol);
    
    // Initialize Lorenz system with token-specific values
    const symbolNum = tokenSymbol.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    let lorenz = { x: symbolNum % 10, y: (symbolNum * 2) % 15, z: (symbolNum * 3) % 20 };
    
    // Evolve Lorenz system a few steps
    for (let i = 0; i < 5; i++) {
      lorenz = this.lorenzChaos(lorenz.x, lorenz.y, lorenz.z);
    }
    const lorenzFactor = (Math.sin(lorenz.x + lorenz.y + lorenz.z) * 0.5 + 0.5);
    
    const personalityMutation = this.mutatePersonality(tokenSymbol, timestamp);
    const microNoise = this.microstructureNoise(priceHistory, orderbookDepth);
    
    // Phase-dependent variation (different pattern phases = different behavior)
    const phaseFactor = Math.sin(patternPhase * Math.PI * 2) * 0.3 + 0.7;
    
    // Weighted combination for unpredictability
    const combined = (
      cryptoSeed * 0.2 +
      lorenzFactor * 0.25 +
      personalityMutation * 0.2 +
      Math.abs(microNoise) * 0.15 +
      phaseFactor * 0.1 +
      Math.random() * 0.1
    );
    
    return combined;
  }
  
  // ANTI-PREDICTION: Sudden reversal system - MORE AGGRESSIVE
  static shouldReverse(priceHistory: number[]): boolean {
    if (priceHistory.length < 4) return Math.random() < 0.08; // Higher base chance
    
    // Check if price has been moving in same direction too long
    const last4 = priceHistory.slice(-4);
    const allUp = last4.every((p, i) => i === 0 || p >= last4[i - 1]);
    const allDown = last4.every((p, i) => i === 0 || p <= last4[i - 1]);
    
    // Higher reversal probability after sustained moves
    if (allUp || allDown) {
      return Math.random() < 0.25; // 25% chance after 4 consecutive moves
    }
    
    // Check for 3 consecutive moves
    const last3 = priceHistory.slice(-3);
    const threeUp = last3.every((p, i) => i === 0 || p >= last3[i - 1]);
    const threeDown = last3.every((p, i) => i === 0 || p <= last3[i - 1]);
    
    if (threeUp || threeDown) {
      return Math.random() < 0.15; // 15% chance after 3 consecutive moves
    }
    
    return Math.random() < 0.08; // 8% base chance (was 5%)
  }
  
  // ANTI-PREDICTION: Pattern disruption
  static shouldDisruptPattern(patternProgress: number, personality: string): boolean {
    // More likely to disrupt near pattern completion
    const completionFactor = patternProgress / 100;
    const baseProbability = 0.05 + completionFactor * 0.1;
    
    // Different personalities have different disruption rates
    const personalityMod = personality.includes('volatile') ? 1.5 : 
                          personality.includes('stable') ? 0.5 : 1;
    
    return Math.random() < baseProbability * personalityMod;
  }
  
  // ANTI-PREDICTION: Duration randomization with memory
  static randomizeDuration(baseDuration: number, tokenSymbol: string): number {
    // Token-specific variance so same token doesn't always have same pattern
    const symbolVariance = (tokenSymbol.charCodeAt(0) % 40) / 100; // 0% to 40%
    const randomVariance = (Math.random() - 0.5) * 2 * 0.3; // ±30%
    const totalVariance = symbolVariance + randomVariance;
    
    return Math.max(20, Math.floor(baseDuration * (1 + totalVariance)));
  }
  
  // Apply chaos to price - the final unpredictable move
  static applyChaos(
    basePrice: number,
    chaosFactor: number,
    volatilityMult: number,
    personality: string
  ): number {
    // Personality affects chaos amplitude
    const personalityAmplitude = personality.includes('volatile') ? 1.2 :
                                 personality.includes('stable') ? 0.4 :
                                 personality.includes('mean') ? 0.5 : 0.6;
    
    // REDUCED chaos range: 0.001% - 0.005% (very subtle)
    const chaosRange = 0.00005 * volatilityMult * personalityAmplitude;
    
    // Apply fractal jump for occasional larger moves
    const baseMove = (chaosFactor - 0.5) * chaosRange;
    const fractalMove = this.fractalJump(baseMove, personalityAmplitude);
    
    return basePrice * (1 + fractalMove);
  }
}

// ============== ANTI-PREDICTION ENGINE - PATTERN MEMORY & FAKE-OUT SYSTEM ==============
// Note: Memory is passed from algorithm_config, not stored in static variables
class AntiPredictionEngine {
  static readonly MEMORY_LIMIT = 20;
  static readonly BLOCK_PROBABILITY = 0.8;
  
  // Check if pattern should be blocked - memory passed as parameter
  static shouldBlockPattern(predictedMove: 'UP' | 'DOWN' | 'FLAT', memory: string[]): boolean {
    if (!memory || memory.length < 5) return false;
    
    // Count how many times this move appeared in recent memory
    const recentMoves = memory.slice(-10);
    const matchCount = recentMoves.filter(m => m === predictedMove).length;
    
    // Block if pattern is too predictable (appeared > 60% of time)
    if (matchCount > 6) {
      const shouldBlock = Math.random() < this.BLOCK_PROBABILITY;
      if (shouldBlock) {
        console.log(`[Anti-Predict] Pattern BLOCKED: ${predictedMove} appeared ${matchCount}/10 times`);
      }
      return shouldBlock;
    }
    
    return false;
  }
  
  // Update memory with actual move - returns new memory array
  static updateMemory(memory: string[], actualMove: 'UP' | 'DOWN' | 'FLAT'): string[] {
    let newMemory = [...(memory || []), actualMove];
    
    if (newMemory.length > this.MEMORY_LIMIT) {
      newMemory = newMemory.slice(-this.MEMORY_LIMIT);
    }
    
    return newMemory;
  }
  
  // Fake-Out System (15% chance)
  static shouldApplyFakeOut(): boolean {
    return Math.random() < 0.15;
  }
  
  static generateFakeOutMove(intendedDirection: number): number {
    // Go opposite direction first, then return stronger
    const fakeStrength = 0.3 + Math.random() * 0.4; // 30-70% of intended move
    return -intendedDirection * fakeStrength;
  }
}

// ============== TIME-ZONE TRAP SYSTEM ==============
// Note: Trap state is passed from algorithm_config, not stored in static variables
class TimeZoneTrapSystem {
  // Generate random trap hours for token - uses date-based seed for consistency
  static generateTrapHours(tokenId: string, existingTrapHours?: number[], existingTrapDate?: string): { hours: number[]; date: string } {
    const today = new Date().toDateString();
    
    // If we have trap hours from today, use them
    if (existingTrapHours && existingTrapDate === today) {
      return { hours: existingTrapHours, date: today };
    }
    
    // Generate new trap hours for new day
    const trapCount = 2 + Math.floor(Math.random() * 3);
    const hours: number[] = [];
    
    for (let i = 0; i < trapCount; i++) {
      hours.push(Math.floor(Math.random() * 24));
    }
    
    console.log(`[Trap System] ${tokenId}: Trap hours set to ${hours.join(', ')}`);
    return { hours, date: today };
  }
  
  static isTrapHour(trapHours: number[]): boolean {
    const currentHour = new Date().getHours();
    return trapHours.includes(currentHour);
  }
  
  static getTrapVolatilityMultiplier(trapHours: number[]): number {
    if (this.isTrapHour(trapHours)) {
      return 2.5 + Math.random() * 1.5; // 2.5x - 4x volatility
    }
    return 1;
  }
  
  static shouldReverseTrap(trapHours: number[]): boolean {
    const currentHour = new Date().getHours();
    const prevHour = (currentHour - 1 + 24) % 24;
    return trapHours.includes(prevHour);
  }
}

// ============== DAILY CAP ENFORCER - ±3% MAX DAILY CHANGE (STRICTER) ==============
// Note: Daily open price is fetched from database (first trade of day), not passed as anchor price
class DailyCapEnforcer {
  static readonly MAX_DAILY_CHANGE = 0.03; // ±3% (reduced from ±5% for anti-pump)
  
  static getDailyOpenPrice(
    tokenId: string, 
    currentPrice: number, 
    existingOpenPrice?: number, 
    existingDate?: string
  ): { price: number; date: string; isNewDay: boolean } {
    const today = new Date().toDateString();
    
    // KEY FIX: ONLY use existing open if it's valid and from today
    // NEVER override with anchor price - that was causing the fake pump!
    if (existingOpenPrice && existingOpenPrice > 0 && existingDate === today) {
      // Return existing - do NOT override with currentPrice!
      return { price: existingOpenPrice, date: today, isNewDay: false };
    }
    
    // New day - this is the ONLY time we set a new open price
    console.log(`[Daily Cap] ${tokenId}: NEW DAY - setting open to $${currentPrice.toFixed(4)}`);
    return { price: currentPrice, date: today, isNewDay: true };
  }
  
  static enforceDailyCap(proposedPrice: number, openPrice: number): number {
    if (!openPrice || openPrice <= 0) return proposedPrice;
    
    const maxPrice = openPrice * (1 + this.MAX_DAILY_CHANGE);
    const minPrice = openPrice * (1 - this.MAX_DAILY_CHANGE);
    
    if (proposedPrice > maxPrice) {
      console.log(`[Daily Cap] HARD CAP at +${(this.MAX_DAILY_CHANGE * 100).toFixed(0)}%: $${proposedPrice.toFixed(4)} -> $${maxPrice.toFixed(4)}`);
      return maxPrice;
    }
    
    if (proposedPrice < minPrice) {
      console.log(`[Daily Cap] HARD CAP at -${(this.MAX_DAILY_CHANGE * 100).toFixed(0)}%: $${proposedPrice.toFixed(4)} -> $${minPrice.toFixed(4)}`);
      return minPrice;
    }
    
    return proposedPrice;
  }
  
  static getDailyChangePercent(currentPrice: number, openPrice: number): number {
    if (!openPrice || openPrice <= 0) return 0;
    return ((currentPrice - openPrice) / openPrice) * 100;
  }
}

// ============== ENHANCED MEAN REVERSION GUARD - ULTRA STRICT EXCHANGE PROTECTION ==============
// Note: State is now persisted in marketState instead of static Map (Edge Functions are stateless!)
class MeanReversionGuard {
  // NOTE: Static Map removed - state now passed via marketState for persistence
  
  static calculateMeanReversionPressure(
    currentPrice: number,
    recentAvgPrice: number,
    tokenId?: string
  ): { buyPressure: number; sellPressure: number; shouldCounter: boolean; forceCorrection: boolean } {
    if (recentAvgPrice <= 0) {
      return { buyPressure: 1, sellPressure: 1, shouldCounter: false, forceCorrection: false };
    }
    
    const deviation = (currentPrice - recentAvgPrice) / recentAvgPrice;
    
    // ULTRA STRICT MEAN REVERSION - kick in at 0.2% deviation (was 0.3%)
    if (deviation > 0.002) {
      // Price is above average - VERY STRONG SELL PRESSURE
      const pressure = Math.min(10.0, 1 + (deviation - 0.002) * 200); // Even stronger pressure
      const forceCorrection = deviation > 0.008; // Force correction above 0.8% (was 1%)
      console.log(`[Mean Reversion] Above avg by ${(deviation * 100).toFixed(3)}%, sell pressure: ${pressure.toFixed(2)}`);
      return { 
        buyPressure: 1 / pressure, 
        sellPressure: pressure, 
        shouldCounter: true,
        forceCorrection 
      };
    }
    
    if (deviation < -0.002) {
      // Price is below average - STRONG BUY PRESSURE
      const pressure = Math.min(10.0, 1 + (Math.abs(deviation) - 0.002) * 200);
      const forceCorrection = deviation < -0.008;
      console.log(`[Mean Reversion] Below avg by ${(deviation * 100).toFixed(3)}%, buy pressure: ${pressure.toFixed(2)}`);
      return { 
        buyPressure: pressure, 
        sellPressure: 1 / pressure, 
        shouldCounter: true,
        forceCorrection 
      };
    }
    
    // Light pressure for small deviations (0.05% - 0.2%)
    if (Math.abs(deviation) > 0.0005) {
      const lightPressure = 1 + Math.abs(deviation) * 80;
      if (deviation > 0) {
        return { buyPressure: 1, sellPressure: lightPressure, shouldCounter: false, forceCorrection: false };
      } else {
        return { buyPressure: lightPressure, sellPressure: 1, shouldCounter: false, forceCorrection: false };
      }
    }
    
    return { buyPressure: 1, sellPressure: 1, shouldCounter: false, forceCorrection: false };
  }
  
  // EXCHANGE PROTECTION: Track cumulative gains and force corrections - NOW USES PERSISTED STATE
  static shouldForceCorrection(
    tokenId: string, 
    currentPrice: number, 
    previousPrice: number,
    state?: { cumulativeGains?: number; consecutiveUp?: number; consecutiveDown?: number; lastTrackedPrice?: number }
  ): { force: boolean; direction: 'down' | 'up' | null; strength: number; updatedState: { cumulativeGains: number; consecutiveUp: number; consecutiveDown: number; lastTrackedPrice: number } } {
    // Initialize from persisted state or defaults
    const gains = state?.cumulativeGains ?? 0;
    const consecutiveUp = state?.consecutiveUp ?? 0;
    const consecutiveDown = state?.consecutiveDown ?? 0;
    const lastPrice = state?.lastTrackedPrice ?? currentPrice;
    
    const priceChange = lastPrice > 0 ? (currentPrice - lastPrice) / lastPrice : 0;
    
    let newGains = gains;
    let newConsecUp = consecutiveUp;
    let newConsecDown = consecutiveDown;
    
    // Track cumulative gains and consecutive moves
    if (priceChange > 0.00003) { // Price went up (even tiny bit - reduced threshold)
      newGains += priceChange;
      newConsecUp++;
      newConsecDown = 0;
    } else if (priceChange < -0.00003) { // Price went down
      newGains = Math.max(-0.015, newGains + priceChange); // Tighter negative cap
      newConsecUp = 0;
      newConsecDown++;
    }
    
    const updatedState = {
      cumulativeGains: newGains,
      consecutiveUp: newConsecUp,
      consecutiveDown: newConsecDown,
      lastTrackedPrice: currentPrice
    };
    
    // RELAXED FORCE CORRECTION CONDITIONS for visible chart patterns:
    // 1. Cumulative gains > 0.8% without correction (was 0.5%)
    // 2. More than 5 consecutive up moves (was 3)
    // 3. Random correction (30% chance after 0.5% gain)
    
    if (newGains > 0.008 || newConsecUp > 5) {
      console.log(`[Mean Reversion] ${tokenId}: HARD FORCED correction - gains=${(newGains * 100).toFixed(3)}%, consecutive=${newConsecUp}`);
      const strength = 0.7 + Math.random() * 0.3; // 70-100% correction strength (reduced)
      return { 
        force: true, 
        direction: 'down', 
        strength,
        updatedState: { 
          cumulativeGains: -0.002, // Start slightly negative
          consecutiveUp: 0, 
          consecutiveDown: 0,
          lastTrackedPrice: currentPrice
        }
      };
    }
    
    if (newGains > 0.005 && Math.random() < 0.3) {
      // 30% chance of correction after 0.5% gain (was 40% at 0.3%)
      const partialStrength = 0.4 + Math.random() * 0.3;
      console.log(`[Mean Reversion] ${tokenId}: Partial correction triggered, strength: ${(partialStrength * 100).toFixed(0)}%`);
      return { 
        force: true, 
        direction: 'down', 
        strength: partialStrength,
        updatedState: {
          cumulativeGains: newGains * (1 - partialStrength), // Partial reset
          consecutiveUp: 0,
          consecutiveDown: newConsecDown,
          lastTrackedPrice: currentPrice
        }
      };
    }
    
    // Also force UP corrections if price has been dropping too much
    if (newGains < -0.005 || newConsecDown > 3) {
      console.log(`[Mean Reversion] ${tokenId}: Forced UP correction`);
      return { 
        force: true, 
        direction: 'up', 
        strength: 0.5 + Math.random() * 0.3,
        updatedState: {
          cumulativeGains: 0.002,
          consecutiveUp: 0,
          consecutiveDown: 0,
          lastTrackedPrice: currentPrice
        }
      };
    }
    
    return { force: false, direction: null, strength: 0, updatedState };
  }
  
  static clampPriceMove(
    currentPrice: number,
    targetPrice: number,
    maxMovePercent: number = 0.0002 // 0.02% max per tick (was 0.05%) - MUCH STRICTER
  ): number {
    const maxMove = currentPrice * maxMovePercent;
    const actualMove = targetPrice - currentPrice;
    
    if (Math.abs(actualMove) > maxMove) {
      return currentPrice + (actualMove > 0 ? maxMove : -maxMove);
    }
    
    return targetPrice;
  }
  
  static getRecentAvgPrice(priceHistory: number[], lookback: number = 100): number {
    if (!priceHistory || priceHistory.length === 0) return 0;
    
    const recent = priceHistory.slice(-lookback);
    return recent.reduce((sum, p) => sum + p, 0) / recent.length;
  }
}

// ============== PROFESSIONAL TA PATTERN ENGINE ==============
type TAPattern = 
  | 'ascending_triangle' | 'descending_triangle' | 'symmetrical_triangle'
  | 'double_bottom' | 'double_top' | 'triple_bottom' | 'triple_top'
  | 'head_and_shoulders' | 'inverse_head_and_shoulders'
  | 'bull_flag' | 'bear_flag' | 'bull_pennant' | 'bear_pennant'
  | 'channel' | 'consolidation' | 'range_bound'
  | 'breakout_up' | 'breakout_down' | 'accumulation' | 'distribution'
  | 'cup_and_handle' | 'falling_wedge' | 'rising_wedge'
  | 'rounding_bottom' | 'rounding_top'
  | 'impulse_wave' | 'corrective_wave' | 'zigzag'
  | 'stair_step_up' | 'stair_step_down' | 'slow_grind';

interface PatternState {
  currentPattern: TAPattern;
  patternProgress: number;
  patternDuration: number;
  patternStartPrice: number;
  patternTargetPrice: number;
  priceHistory: number[];
  trendDirection: number;
  patternPhase: number;
}

// TOKEN PERSONALITY TYPES - Each token behaves COMPLETELY DIFFERENTLY
type TokenPersonality = 
  | 'volatile_meme' | 'stable_blue_chip' | 'trending_growth' 
  | 'range_trader' | 'momentum_chaser' | 'mean_reverter'
  | 'news_reactive' | 'slow_and_steady';

// Token-specific algorithm multipliers from database config
interface TokenAlgorithmMultipliers {
  spreadMultiplier: number;
  volatilityFactor: number;
  tradeFrequency: number;
  whaleActivity: number;
  botAggression: number;
}

// Extract token-specific multipliers from algorithm_config
function getTokenMultipliers(tokenConfig: any): TokenAlgorithmMultipliers {
  return {
    spreadMultiplier: tokenConfig?.spread_multiplier ?? 1.0,
    volatilityFactor: tokenConfig?.volatility_factor ?? 1.0,
    tradeFrequency: tokenConfig?.trade_frequency ?? 1.0,
    whaleActivity: tokenConfig?.whale_activity ?? 1.0,
    botAggression: tokenConfig?.bot_aggression ?? 1.0,
  };
}

// Get token personality with TIME-BASED MUTATION
function getTokenPersonality(symbol: string, tokenConfig: any, timestamp: number = Date.now()): TokenPersonality {
  const symbolLower = symbol.toLowerCase();
  const hour = new Date(timestamp).getHours();
  
  // Base personality from symbol
  let basePersonality: TokenPersonality;
  
  if (['doge', 'shib', 'pepe', 'floki', 'bonk', 'wif'].some(m => symbolLower.includes(m))) {
    basePersonality = 'volatile_meme';
  } else if (['btc', 'eth', 'bnb', 'xrp', 'ada'].some(m => symbolLower === m)) {
    basePersonality = 'stable_blue_chip';
  } else if (['sol', 'avax', 'matic', 'arb', 'op', 'uni', 'aave', 'ton'].some(m => symbolLower.includes(m))) {
    basePersonality = 'trending_growth';
  } else if (['kcs', 'ht', 'okb', 'cro', 'leo'].some(m => symbolLower.includes(m))) {
    basePersonality = 'range_trader';
  } else {
    // DEFAULT: All unknown tokens get trending_growth personality
    // This ensures visible chart patterns and prevents mean_reverter flat charts
    basePersonality = 'trending_growth';
    console.log(`[Personality] ${symbol}: Defaulting to trending_growth for visible patterns`);
  }
  
  // TIME-BASED PERSONALITY SHIFT (10% chance per hour to temporarily shift)
  if (Math.random() < 0.1) {
    const shiftOptions: TokenPersonality[] = ['momentum_chaser', 'mean_reverter', 'range_trader'];
    return shiftOptions[Math.floor(Math.random() * shiftOptions.length)];
  }
  
  return basePersonality;
}

// Pattern pools for different personalities - COMPLETELY RANDOMIZED CROSS-TOKEN
const PERSONALITY_PATTERNS: Record<TokenPersonality, TAPattern[]> = {
  volatile_meme: [
    'impulse_wave', 'zigzag', 'breakout_up', 'breakout_down',
    'bull_pennant', 'bear_pennant', 'double_bottom', 'double_top'
  ],
  stable_blue_chip: [
    'channel', 'consolidation', 'range_bound', 'slow_grind',
    'stair_step_up', 'accumulation', 'ascending_triangle', 'double_bottom',
    'stair_step_down', 'distribution', 'descending_triangle', 'double_top',
    'symmetrical_triangle', 'corrective_wave', 'zigzag'
  ],
  trending_growth: [
    'bull_flag', 'cup_and_handle', 'ascending_triangle', 
    'stair_step_up', 'breakout_up', 'impulse_wave', 'rounding_bottom',
    'corrective_wave', 'bear_flag', 'stair_step_down'
  ],
  range_trader: [
    'channel', 'consolidation', 'range_bound', 'symmetrical_triangle',
    'double_bottom', 'double_top', 'zigzag', 'corrective_wave'
  ],
  momentum_chaser: [
    'impulse_wave', 'breakout_up', 'breakout_down', 'bull_flag',
    'bear_flag', 'corrective_wave', 'zigzag'
  ],
  mean_reverter: [
    'channel', 'range_bound', 'consolidation', 'symmetrical_triangle',
    'double_bottom', 'double_top', 'rounding_bottom', 'rounding_top'
  ],
  news_reactive: [
    'breakout_up', 'breakout_down', 'impulse_wave', 'zigzag',
    'bull_pennant', 'bear_pennant', 'head_and_shoulders'
  ],
  slow_and_steady: [
    'slow_grind', 'stair_step_up', 'stair_step_down', 'accumulation', 
    'distribution', 'channel', 'consolidation', 'ascending_triangle', 
    'descending_triangle', 'cup_and_handle'
  ]
};

// Duration ranges per personality
const PERSONALITY_DURATIONS: Record<TokenPersonality, { min: number; max: number }> = {
  volatile_meme: { min: 30, max: 80 },
  stable_blue_chip: { min: 80, max: 200 },
  trending_growth: { min: 60, max: 150 },
  range_trader: { min: 80, max: 200 },
  momentum_chaser: { min: 40, max: 120 },
  mean_reverter: { min: 60, max: 150 },
  news_reactive: { min: 20, max: 60 },
  slow_and_steady: { min: 120, max: 250 }
};

// Volatility multipliers per personality
const PERSONALITY_VOLATILITY: Record<TokenPersonality, number> = {
  volatile_meme: 3.0,
  stable_blue_chip: 0.8,
  trending_growth: 1.2,
  range_trader: 0.9,
  momentum_chaser: 2.0,
  mean_reverter: 0.8,
  news_reactive: 2.5,
  slow_and_steady: 0.6
};

class TAPatternEngine {
  static allPatterns: TAPattern[] = [
    'ascending_triangle', 'descending_triangle', 'symmetrical_triangle',
    'double_bottom', 'double_top', 'triple_bottom', 'triple_top',
    'head_and_shoulders', 'inverse_head_and_shoulders',
    'bull_flag', 'bear_flag', 'bull_pennant', 'bear_pennant',
    'channel', 'consolidation', 'range_bound',
    'breakout_up', 'breakout_down', 'accumulation', 'distribution',
    'cup_and_handle', 'falling_wedge', 'rising_wedge',
    'rounding_bottom', 'rounding_top',
    'impulse_wave', 'corrective_wave', 'zigzag',
    'stair_step_up', 'stair_step_down', 'slow_grind'
  ];

  static bullishPatterns: TAPattern[] = [
    'ascending_triangle', 'double_bottom', 'triple_bottom', 'bull_flag',
    'bull_pennant', 'breakout_up', 'accumulation', 'cup_and_handle',
    'falling_wedge', 'rounding_bottom', 'inverse_head_and_shoulders',
    'impulse_wave', 'stair_step_up', 'slow_grind'
  ];

  // CROSS-TOKEN UNPREDICTABILITY: Different tokens get completely different patterns
  static selectNewPattern(
    currentPrice: number, 
    trend: number, 
    personality: TokenPersonality = 'stable_blue_chip',
    tokenSymbol: string = 'UNKNOWN'
  ): PatternState {
    // TOKEN-SPECIFIC PATTERN WEIGHTING
    const symbolHash = tokenSymbol.split('').reduce((a, c, i) => a + c.charCodeAt(0) * (i + 1), 0);
    const timeHash = Math.floor(Date.now() / 60000); // Changes every minute
    const combinedHash = symbolHash + timeHash;
    
    // Get patterns available for this personality
    let patternPool = PERSONALITY_PATTERNS[personality] || this.allPatterns;
    
    // CROSS-TOKEN RANDOMIZATION: Each token picks from a shuffled subset
    const shuffledPool = [...patternPool].sort((a, b) => {
      const aHash = a.charCodeAt(0) + combinedHash;
      const bHash = b.charCodeAt(0) + combinedHash;
      return Math.sin(aHash) - Math.sin(bHash);
    });
    
    // Take first half of shuffled pool (different for each token+time)
    const tokenSpecificPool = shuffledPool.slice(0, Math.max(3, Math.floor(shuffledPool.length / 2)));
    
    // TRULY BALANCED SELECTION: Strict 50% bullish, 50% bearish with randomization
    const randomSeed = Math.random();
    const pickBullish = randomSeed < 0.45; // Slightly less bullish to compensate for natural drift
    const pickBearish = randomSeed >= 0.45 && randomSeed < 0.70; // 25% chance bearish
    // Remaining 30% is neutral/sideways
    
    let finalPool = tokenSpecificPool;
    if (pickBullish) {
      const bullishInPool = tokenSpecificPool.filter(p => this.bullishPatterns.includes(p));
      if (bullishInPool.length > 0) {
        finalPool = bullishInPool;
      }
    } else if (pickBearish) {
      const bearishInPool = tokenSpecificPool.filter(p => !this.bullishPatterns.includes(p) && 
        ['descending_triangle', 'double_top', 'triple_top', 'head_and_shoulders', 
         'bear_flag', 'bear_pennant', 'breakout_down', 'distribution', 'rising_wedge', 
         'rounding_top', 'stair_step_down'].includes(p));
      if (bearishInPool.length > 0 && Math.random() < 0.8) { // 80% chance to use bearish
        finalPool = bearishInPool;
      }
    } else {
      // Neutral/sideways patterns
      const neutralPatterns = tokenSpecificPool.filter(p => 
        ['channel', 'consolidation', 'range_bound', 'symmetrical_triangle', 'corrective_wave', 'zigzag'].includes(p));
      if (neutralPatterns.length > 0 && Math.random() < 0.7) {
        finalPool = neutralPatterns;
      }
    }
    
    if (finalPool.length === 0) finalPool = this.allPatterns;
    
    const pattern = finalPool[Math.floor(Math.random() * finalPool.length)];
    
    // Duration based on personality + TOKEN-SPECIFIC VARIATION
    const { min, max } = PERSONALITY_DURATIONS[personality];
    const baseDuration = min + Math.floor(Math.random() * (max - min));
    const duration = AdvancedChaosEngine.randomizeDuration(baseDuration, tokenSymbol);
    
    const volatilityMult = PERSONALITY_VOLATILITY[personality];
    const targetMove = this.getPatternTargetMove(pattern, volatilityMult);
    
    return {
      currentPattern: pattern,
      patternProgress: 0,
      patternDuration: duration,
      patternStartPrice: currentPrice,
      patternTargetPrice: currentPrice * (1 + targetMove),
      priceHistory: [currentPrice],
      trendDirection: targetMove > 0 ? 1 : targetMove < 0 ? -1 : 0,
      patternPhase: 0
    };
  }

  static shouldContinueTrend(priceHistory: number[], personality: TokenPersonality): boolean {
    if (priceHistory.length < 3) return Math.random() > 0.5;
    
    const last3 = priceHistory.slice(-3);
    const isUpTrend = last3[2] > last3[1] && last3[1] > last3[0];
    const isDownTrend = last3[2] < last3[1] && last3[1] < last3[0];
    
    const continuationProb: Record<TokenPersonality, number> = {
      volatile_meme: 0.5,
      stable_blue_chip: 0.85,
      trending_growth: 0.75,
      range_trader: 0.4,
      momentum_chaser: 0.8,
      mean_reverter: 0.3,
      news_reactive: 0.55,
      slow_and_steady: 0.9
    };
    
    const prob = continuationProb[personality] || 0.7;
    if (isUpTrend || isDownTrend) return Math.random() < prob;
    return Math.random() > 0.5;
  }

  // Pattern moves with SMOOTH, REALISTIC amplitudes (reduced for natural chart)
  static getPatternTargetMove(pattern: TAPattern, volatilityMult: number = 1): number {
    const randomizer = 0.9 + Math.random() * 0.2; // Less random variation
    const base = volatilityMult * randomizer * 0.5; // HALVED base amplitude
    
    switch (pattern) {
      case 'ascending_triangle': return (0.0001 + Math.random() * 0.0001) * base;
      case 'descending_triangle': return -(0.0001 + Math.random() * 0.0001) * base;
      case 'symmetrical_triangle': return (Math.random() > 0.5 ? 1 : -1) * (0.0001 + Math.random() * 0.0001) * base;
      
      case 'double_bottom': return (0.00015 + Math.random() * 0.0001) * base;
      case 'double_top': return -(0.00015 + Math.random() * 0.0001) * base;
      case 'triple_bottom': return (0.0002 + Math.random() * 0.0001) * base;
      case 'triple_top': return -(0.0002 + Math.random() * 0.0001) * base;
      
      case 'head_and_shoulders': return -(0.0002 + Math.random() * 0.0001) * base;
      case 'inverse_head_and_shoulders': return (0.0002 + Math.random() * 0.0001) * base;
      
      case 'bull_flag': return (0.0001 + Math.random() * 0.0001) * base;
      case 'bear_flag': return -(0.0001 + Math.random() * 0.0001) * base;
      case 'bull_pennant': return (0.00015 + Math.random() * 0.0001) * base;
      case 'bear_pennant': return -(0.00015 + Math.random() * 0.0001) * base;
      
      case 'channel': return (Math.random() - 0.5) * 0.0001 * base;
      case 'consolidation': return (Math.random() - 0.5) * 0.00008 * base;
      case 'range_bound': return (Math.random() - 0.5) * 0.0001 * base;
      
      case 'breakout_up': return (0.0002 + Math.random() * 0.0002) * base;
      case 'breakout_down': return -(0.0002 + Math.random() * 0.0002) * base;
      
      case 'accumulation': return (0.0001 + Math.random() * 0.0001) * base;
      case 'distribution': return -(0.0001 + Math.random() * 0.0001) * base;
      
      case 'cup_and_handle': return (0.0002 + Math.random() * 0.0001) * base;
      
      case 'falling_wedge': return (0.00015 + Math.random() * 0.0001) * base;
      case 'rising_wedge': return -(0.00015 + Math.random() * 0.0001) * base;
      
      case 'rounding_bottom': return (0.0002 + Math.random() * 0.0001) * base;
      case 'rounding_top': return -(0.0002 + Math.random() * 0.0001) * base;
      
      case 'impulse_wave': return (Math.random() > 0.5 ? 1 : -1) * (0.0002 + Math.random() * 0.0002) * base;
      case 'corrective_wave': return (Math.random() > 0.5 ? 1 : -1) * (0.0001 + Math.random() * 0.0001) * base;
      case 'zigzag': return (Math.random() - 0.5) * 0.0002 * base;
      
      case 'stair_step_up': return (0.0001 + Math.random() * 0.0001) * base;
      case 'stair_step_down': return -(0.0001 + Math.random() * 0.0001) * base;
      case 'slow_grind': return (Math.random() > 0.6 ? 1 : -1) * (0.00008 + Math.random() * 0.00008) * base;
      
      default: return 0;
    }
  }

  static calculatePatternPrice(state: PatternState, noise: number, personality: TokenPersonality = 'stable_blue_chip'): number {
    const progress = state.patternProgress / 100;
    const { currentPattern, patternStartPrice, patternTargetPrice } = state;
    const totalMove = patternTargetPrice - patternStartPrice;
    const volatilityMult = PERSONALITY_VOLATILITY[personality] * 0.3; // REDUCED volatility effect
    
    let patternPrice: number;
    
    switch (currentPattern) {
      case 'ascending_triangle':
      case 'bull_flag':
      case 'accumulation':
      case 'breakout_up':
      case 'bull_pennant': {
        const eased = progress < 0.7 
          ? progress * 0.3 + Math.sin(progress * Math.PI * 4) * 0.001 * volatilityMult
          : 0.3 + (progress - 0.7) / 0.3 * 0.7;
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      case 'descending_triangle':
      case 'bear_flag':
      case 'distribution':
      case 'breakout_down':
      case 'bear_pennant': {
        const eased = progress < 0.7
          ? progress * 0.3 + Math.sin(progress * Math.PI * 4) * 0.001 * volatilityMult
          : 0.3 + (progress - 0.7) / 0.3 * 0.7;
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      case 'double_bottom': {
        const swing = 0.00008 * volatilityMult; // REDUCED swing
        if (progress < 0.25) patternPrice = patternStartPrice * (1 - swing * (progress / 0.25));
        else if (progress < 0.45) patternPrice = patternStartPrice * ((1 - swing) + swing * 0.6 * ((progress - 0.25) / 0.2));
        else if (progress < 0.65) patternPrice = patternStartPrice * ((1 - swing * 0.4) - swing * 0.6 * ((progress - 0.45) / 0.2));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.65) / 0.35);
        break;
      }
      
      case 'double_top': {
        const swing = 0.00008 * volatilityMult; // REDUCED swing
        if (progress < 0.25) patternPrice = patternStartPrice * (1 + swing * (progress / 0.25));
        else if (progress < 0.45) patternPrice = patternStartPrice * ((1 + swing) - swing * 0.6 * ((progress - 0.25) / 0.2));
        else if (progress < 0.65) patternPrice = patternStartPrice * ((1 + swing * 0.4) + swing * 0.6 * ((progress - 0.45) / 0.2));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.65) / 0.35);
        break;
      }
      
      case 'triple_bottom': {
        const swing = 0.0001 * volatilityMult; // REDUCED swing
        if (progress < 0.2) patternPrice = patternStartPrice * (1 - swing * (progress / 0.2));
        else if (progress < 0.35) patternPrice = patternStartPrice * ((1 - swing) + swing * 0.5 * ((progress - 0.2) / 0.15));
        else if (progress < 0.5) patternPrice = patternStartPrice * ((1 - swing * 0.5) - swing * 0.5 * ((progress - 0.35) / 0.15));
        else if (progress < 0.65) patternPrice = patternStartPrice * ((1 - swing) + swing * 0.5 * ((progress - 0.5) / 0.15));
        else if (progress < 0.8) patternPrice = patternStartPrice * ((1 - swing * 0.5) - swing * 0.5 * ((progress - 0.65) / 0.15));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.8) / 0.2);
        break;
      }
      
      case 'triple_top': {
        const swing = 0.0001 * volatilityMult; // REDUCED swing
        if (progress < 0.2) patternPrice = patternStartPrice * (1 + swing * (progress / 0.2));
        else if (progress < 0.35) patternPrice = patternStartPrice * ((1 + swing) - swing * 0.5 * ((progress - 0.2) / 0.15));
        else if (progress < 0.5) patternPrice = patternStartPrice * ((1 + swing * 0.5) + swing * 0.5 * ((progress - 0.35) / 0.15));
        else if (progress < 0.65) patternPrice = patternStartPrice * ((1 + swing) - swing * 0.5 * ((progress - 0.5) / 0.15));
        else if (progress < 0.8) patternPrice = patternStartPrice * ((1 + swing * 0.5) + swing * 0.5 * ((progress - 0.65) / 0.15));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.8) / 0.2);
        break;
      }
      
      case 'head_and_shoulders': {
        const swing = 0.00012 * volatilityMult; // REDUCED swing
        if (progress < 0.2) patternPrice = patternStartPrice * (1 + swing * 0.6 * (progress / 0.2));
        else if (progress < 0.35) patternPrice = patternStartPrice * ((1 + swing * 0.6) - swing * 0.6 * ((progress - 0.2) / 0.15));
        else if (progress < 0.5) patternPrice = patternStartPrice * (1 + swing * (progress - 0.35) / 0.15);
        else if (progress < 0.65) patternPrice = patternStartPrice * ((1 + swing) - swing * ((progress - 0.5) / 0.15));
        else if (progress < 0.8) patternPrice = patternStartPrice * (1 + swing * 0.6 * ((progress - 0.65) / 0.15));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.8) / 0.2);
        break;
      }
      
      case 'inverse_head_and_shoulders': {
        const swing = 0.00012 * volatilityMult; // REDUCED swing
        if (progress < 0.2) patternPrice = patternStartPrice * (1 - swing * 0.6 * (progress / 0.2));
        else if (progress < 0.35) patternPrice = patternStartPrice * ((1 - swing * 0.6) + swing * 0.6 * ((progress - 0.2) / 0.15));
        else if (progress < 0.5) patternPrice = patternStartPrice * (1 - swing * ((progress - 0.35) / 0.15));
        else if (progress < 0.65) patternPrice = patternStartPrice * ((1 - swing) + swing * ((progress - 0.5) / 0.15));
        else if (progress < 0.8) patternPrice = patternStartPrice * (1 - swing * 0.6 * ((progress - 0.65) / 0.15));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.8) / 0.2);
        break;
      }
      
      case 'cup_and_handle': {
        const depth = 0.0001 * volatilityMult; // REDUCED depth
        if (progress < 0.5) {
          const cupProgress = progress / 0.5;
          const cupCurve = Math.sin(cupProgress * Math.PI);
          patternPrice = patternStartPrice * (1 - depth * cupCurve);
        } else if (progress < 0.75) {
          const handleProgress = (progress - 0.5) / 0.25;
          patternPrice = patternStartPrice * (1 - depth * 0.3 * (1 - Math.abs(handleProgress - 0.5) * 2));
        } else {
          patternPrice = patternStartPrice + totalMove * ((progress - 0.75) / 0.25);
        }
        break;
      }
      
      case 'falling_wedge':
      case 'rising_wedge': {
        const narrowing = 1 - progress * 0.7;
        const oscillation = Math.sin(progress * Math.PI * 8) * 0.00005 * volatilityMult * narrowing; // REDUCED
        patternPrice = patternStartPrice * (1 + oscillation) + totalMove * progress;
        break;
      }
      
      case 'rounding_bottom': {
        const curveDepth = 0.0001 * volatilityMult; // REDUCED
        const curve = Math.sin(progress * Math.PI);
        patternPrice = patternStartPrice * (1 - curveDepth * curve) + totalMove * progress;
        break;
      }
      
      case 'rounding_top': {
        const curveDepth = 0.0001 * volatilityMult; // REDUCED
        const curve = Math.sin(progress * Math.PI);
        patternPrice = patternStartPrice * (1 + curveDepth * curve) + totalMove * progress;
        break;
      }
      
      case 'impulse_wave': {
        const waveCount = 5;
        const wavePhase = progress * waveCount;
        const currentWave = Math.floor(wavePhase);
        const waveProgress = wavePhase - currentWave;
        
        let waveMultiplier = 1;
        if (currentWave % 2 === 0) waveMultiplier = 1.2;
        else waveMultiplier = -0.3;
        
        const waveMove = Math.sin(waveProgress * Math.PI) * 0.00005 * volatilityMult * waveMultiplier; // REDUCED
        patternPrice = patternStartPrice + totalMove * progress + patternStartPrice * waveMove;
        break;
      }
      
      case 'corrective_wave': {
        const correction = Math.sin(progress * Math.PI * 6) * 0.00004 * volatilityMult; // REDUCED
        patternPrice = patternStartPrice * (1 + correction) + totalMove * progress * 0.3;
        break;
      }
      
      case 'zigzag': {
        const zigCount = 4;
        const zigPhase = progress * zigCount;
        const zigProgress = zigPhase - Math.floor(zigPhase);
        const zigDir = Math.floor(zigPhase) % 2 === 0 ? 1 : -1;
        const zigMove = (zigProgress * 2 - 1) * zigDir * 0.00005 * volatilityMult; // REDUCED
        patternPrice = patternStartPrice + totalMove * progress + patternStartPrice * zigMove;
        break;
      }
      
      case 'stair_step_up':
      case 'stair_step_down': {
        const stepCount = 5;
        const stepSize = totalMove / stepCount;
        const currentStep = Math.floor(progress * stepCount);
        const stepProgress = (progress * stepCount) - currentStep;
        
        const consolidation = Math.sin(stepProgress * Math.PI * 4) * 0.00002 * volatilityMult; // REDUCED
        patternPrice = patternStartPrice + stepSize * currentStep + patternStartPrice * consolidation;
        
        if (stepProgress > 0.7) {
          patternPrice += stepSize * (stepProgress - 0.7) / 0.3 * 0.5;
        }
        break;
      }
      
      case 'slow_grind': {
        const microNoise = Math.sin(progress * Math.PI * 12) * 0.00001 * volatilityMult; // REDUCED
        patternPrice = patternStartPrice + totalMove * progress + patternStartPrice * microNoise;
        break;
      }
      
      case 'channel':
      case 'consolidation':
      case 'range_bound':
      case 'symmetrical_triangle':
      default: {
        const oscillation = Math.sin(progress * Math.PI * 6) * 0.0002 * volatilityMult * (1 - progress * 0.5); // REDUCED
        patternPrice = patternStartPrice * (1 + oscillation) + totalMove * progress;
        break;
      }
    }
    
    // Apply personality-scaled noise
    const noiseAmount = patternPrice * noise * 0.0001 * volatilityMult;
    return patternPrice + noiseAmount;
  }

  static updatePatternState(state: PatternState, currentPrice: number): PatternState {
    const newProgress = state.patternProgress + (100 / state.patternDuration);
    const priceHistory = [...state.priceHistory, currentPrice].slice(-100);
    
    return {
      ...state,
      patternProgress: newProgress,
      priceHistory,
    };
  }
}

// ============== UTILITIES ==============
function gaussianRandom(mean = 0, stdDev = 1): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z0 * stdDev + mean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundToTick(price: number, tickSize: number): number {
  return Math.round(price / tickSize) * tickSize;
}

// ============== ORACLE PRICE FETCHER ==============
class PriceOracle {
  private static cache: Map<string, { price: number; timestamp: number }> = new Map();
  
  static async getGlobalPrice(symbol: string): Promise<number | null> {
    const cached = this.cache.get(symbol);
    if (cached && Date.now() - cached.timestamp < 60000) {
      return cached.price;
    }
    
    try {
      const symbolMap: Record<string, string> = {
        'BTC': 'bitcoin', 'ETH': 'ethereum', 'SOL': 'solana',
        'DOGE': 'dogecoin', 'XRP': 'ripple', 'TON': 'the-open-network'
      };
      
      const coinId = symbolMap[symbol.toUpperCase()];
      if (!coinId) return null;
      
      const response = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`,
        { headers: { 'Accept': 'application/json' } }
      );
      
      if (!response.ok) return null;
      
      const data = await response.json();
      const price = data[coinId]?.usd;
      
      if (price) {
        this.cache.set(symbol, { price, timestamp: Date.now() });
        return price;
      }
      
      return null;
    } catch {
      return null;
    }
  }
  
  static correctPrice(localPrice: number, oraclePrice: number | null, maxDeviation = 0.15): number {
    if (!oraclePrice) return localPrice;
    
    const deviation = (localPrice - oraclePrice) / oraclePrice;
    
    if (Math.abs(deviation) > maxDeviation) {
      return oraclePrice;
    }
    
    if (Math.abs(deviation) > maxDeviation * 0.7) {
      const correction = (oraclePrice - localPrice) * 0.3;
      return localPrice + correction;
    }
    
    return localPrice;
  }
}

// ============== MARKET STATE ==============
interface MarketState {
  sentiment: number;
  volatility: number;
  trend: number;
  patternState: PatternState | null;
  inventory: number;
  lastOrderMidPrice: number;
  lastManipulationTime?: number;
  manipulationPhase?: 'offload' | 'accumulate' | 'neutral';
  // Persisted state for static-less classes
  patternMemory?: string[];           // For AntiPredictionEngine
  trapHours?: number[];               // For TimeZoneTrapSystem  
  trapDate?: string;                  // For TimeZoneTrapSystem
  trapMoveAccumulated?: number;       // For TimeZoneTrapSystem
  dailyOpenPrice?: number;            // For DailyCapEnforcer
  dailyOpenDate?: string;             // For DailyCapEnforcer
  // NEW: Mean reversion state persistence (anti-pump fix)
  cumulativeGains?: number;           // For MeanReversionGuard
  consecutiveUp?: number;             // For MeanReversionGuard
  consecutiveDown?: number;           // For MeanReversionGuard
  lastTrackedPrice?: number;          // For MeanReversionGuard
}

// ============== MAIN HANDLER ==============
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    // ============== AUTO-PAUSE CHECK ==============
    // Check if bots should be paused when no real users are online
    const { data: autoPauseSettings } = await supabase
      .from('admin_settings')
      .select('setting_value')
      .eq('setting_key', 'auto_pause_settings')
      .maybeSingle();

    const pauseSettings = (autoPauseSettings?.setting_value as any) || { enabled: false };
    
    if (pauseSettings.enabled) {
      const thresholdMinutes = pauseSettings.inactivity_threshold_minutes || 5;
      const minUsers = pauseSettings.min_active_users_for_bots || 1;
      const cutoffTime = new Date(Date.now() - thresholdMinutes * 60 * 1000).toISOString();
      
      // Count active real users (exclude bot IDs)
      const { count: activeUsers } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('last_active_at', cutoffTime)
        .not('id', 'in', `(${VIRTUAL_BOT_IDS.join(',')})`);
      
      if ((activeUsers || 0) < minUsers) {
        console.log(`[Auto-Pause] Only ${activeUsers || 0} active users (min: ${minUsers}). Skipping market maker.`);
        return new Response(JSON.stringify({ 
          paused: true, 
          reason: 'No active users',
          activeUsers: activeUsers || 0,
          minRequired: minUsers
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      console.log(`[Auto-Pause] ${activeUsers} active users detected. Proceeding.`);
    }
    // ============== END AUTO-PAUSE CHECK ==============

    const { data: tokens } = await supabase.from('tokens').select('*').in('status', ['listed', 'active']);
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrders = 0;
    let totalTrades = 0;
    const results: any[] = [];
    const now = Date.now();

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      const tokenConfig = (token.algorithm_config as any) || {};
      
      // ============== FETCH BOT POOL FOR THIS TOKEN ==============
      const { data: poolData } = await supabase
        .from('bot_pools')
        .select('id, usdt_balance, token_balance, max_usdt_per_trade, max_token_per_trade')
        .eq('token_id', token.id)
        .maybeSingle();
      
      const poolDistribution = getPoolDistribution(poolData);
      const hasPool = poolData !== null;
      
      if (hasPool) {
        console.log(`[Pool] ${token.symbol}: USDT=$${poolDistribution.totalUsdt.toFixed(0)}, Tokens=${poolDistribution.totalTokens.toFixed(2)}`);
      } else {
        console.log(`[Pool] ${token.symbol}: No pool - using virtual liquidity`);
      }
      // ============== END POOL FETCH ==============
      
      // Get unique personality for this token WITH TIME MUTATION
      const personality = getTokenPersonality(token.symbol, tokenConfig, now);
      const volatilityMult = PERSONALITY_VOLATILITY[personality];
      
      console.log(`[Smart MM] ${token.symbol} @ $${currentPrice.toFixed(4)} | Personality: ${personality}`);

      const savedState = tokenConfig.market_state || {};
      let marketState: MarketState = {
        sentiment: savedState.sentiment ?? 0,
        volatility: savedState.volatility ?? 0.02,
        trend: savedState.trend ?? 0,
        patternState: savedState.patternState ?? null,
        inventory: savedState.inventory ?? 0,
        lastOrderMidPrice: savedState.lastOrderMidPrice ?? currentPrice,
        lastManipulationTime: savedState.lastManipulationTime ?? null,
        manipulationPhase: savedState.manipulationPhase ?? 'neutral',
        // Persisted state
        patternMemory: savedState.patternMemory ?? [],
        trapHours: savedState.trapHours ?? [],
        trapDate: savedState.trapDate ?? '',
        trapMoveAccumulated: savedState.trapMoveAccumulated ?? 0,
        dailyOpenPrice: savedState.dailyOpenPrice ?? 0,
        dailyOpenDate: savedState.dailyOpenDate ?? '',
        // NEW: Mean reversion state persistence (anti-pump fix)
        cumulativeGains: savedState.cumulativeGains ?? 0,
        consecutiveUp: savedState.consecutiveUp ?? 0,
        consecutiveDown: savedState.consecutiveDown ?? 0,
        lastTrackedPrice: savedState.lastTrackedPrice ?? currentPrice,
      };

      // Get last traded price
      const { data: lastTrade } = await supabase
        .from('trades')
        .select('price')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      const lastTradedPrice = lastTrade ? parseFloat(String(lastTrade.price)) : currentPrice;

      // FIX: Use actual current price as anchor, not pattern-derived price
      // This ensures orderbook stays close to the real token price
      let anchorPrice = currentPrice;
      
      // Only use oracle for real BTC/TON if needed - otherwise stick to our price
      if (token.symbol === 'BTC' || token.symbol === 'TON') {
        // For first run or price drift, reset to current price
        if (!lastTrade || Math.abs(lastTradedPrice - currentPrice) / currentPrice > 0.1) {
          anchorPrice = currentPrice;
          console.log(`[Smart MM] ${token.symbol}: Using current_price as anchor: $${anchorPrice.toFixed(4)}`);
        } else {
          anchorPrice = lastTradedPrice;
        }
      }

      // ============== REAL USER TRADE DETECTION ==============
      // Detect real trades (non-bot) in last 5 minutes and respect their price
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const { data: realTrades } = await supabase
        .from('trades')
        .select('price, amount, total, buyer_id, seller_id')
        .eq('token_id', token.id)
        .gte('created_at', fiveMinAgo)
        .not('buyer_id', 'in', `(${VIRTUAL_BOT_IDS.join(',')})`)
        .not('seller_id', 'in', `(${VIRTUAL_BOT_IDS.join(',')})`);

      if (realTrades && realTrades.length >= 3) {
        // Calculate VWAP (Volume Weighted Average Price)
        const totalVolume = realTrades.reduce((sum, t) => sum + parseFloat(String(t.total || 0)), 0);
        
        if (totalVolume >= 10) { // Only respect if minimum $10 volume threshold met
          const vwap = realTrades.reduce((sum, t) => 
            sum + parseFloat(String(t.price || 0)) * parseFloat(String(t.total || 0)), 0
          ) / totalVolume;
          
          const priceDiff = Math.abs(vwap - anchorPrice) / anchorPrice;
          
          // If real trades moved price more than 2%, update anchor
          if (priceDiff > 0.02 && vwap > 0) {
            console.log(`[Real Trade] ${token.symbol}: Detected real VWAP $${vwap.toFixed(4)} vs anchor $${anchorPrice.toFixed(4)} (${realTrades.length} trades, $${totalVolume.toFixed(2)} volume)`);
            anchorPrice = vwap;  // Shift anchor to real trade level
            
            // Also update daily open if it's a pump (to avoid fighting real pumps)
            if (vwap > (marketState.dailyOpenPrice || 0)) {
              marketState.dailyOpenPrice = vwap;
              console.log(`[Real Trade] ${token.symbol}: Daily open updated to $${vwap.toFixed(4)}`);
            }
          }
        }
      }
      // ============== END REAL USER TRADE DETECTION ==============

      // Fetch pending orders to detect imbalance
      const [pendingBuysResult, pendingSellsResult] = await Promise.all([
        supabase
          .from('orders')
          .select('price, amount, filled_amount')
          .eq('token_id', token.id)
          .eq('side', 'buy')
          .in('status', ['open', 'partial'])
          .limit(50),
        supabase
          .from('orders')
          .select('price, amount, filled_amount')
          .eq('token_id', token.id)
          .eq('side', 'sell')
          .in('status', ['open', 'partial'])
          .limit(50),
      ]);
      
      const pendingBuys = pendingBuysResult.data || [];
      const pendingSells = pendingSellsResult.data || [];
      const orderImbalance = detectOrderImbalance(pendingBuys, pendingSells);
      
      if (orderImbalance.imbalanceRatio !== 1) {
        console.log(`[Smart MM] ${token.symbol}: Order imbalance - Ratio:${orderImbalance.imbalanceRatio.toFixed(2)}`);
      }

      // Pattern management - ALWAYS start from anchor price
      if (!marketState.patternState || marketState.patternState.patternProgress >= 100) {
        marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, marketState.trend, personality, token.symbol);
        // FIX: Ensure pattern starts from anchor price
        marketState.patternState.patternStartPrice = anchorPrice;
        console.log(`[Smart MM] ${token.symbol}: New pattern=${marketState.patternState.currentPattern}, start=$${anchorPrice.toFixed(4)}`);
      }
      
      // CHECK: Should we disrupt the current pattern?
      if (AdvancedChaosEngine.shouldDisruptPattern(marketState.patternState.patternProgress, personality)) {
        marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, marketState.trend, personality, token.symbol);
        marketState.patternState.patternStartPrice = anchorPrice;
        console.log(`[Smart MM] ${token.symbol}: Pattern DISRUPTED! New: ${marketState.patternState.currentPattern}`);
      }

      const noise = gaussianRandom();
      let patternPrice = TAPatternEngine.calculatePatternPrice(marketState.patternState, noise, personality);
      
      // ============== ANTI-PREDICTION SYSTEM START ==============
      
      // 1. CRITICAL FIX: Fetch TRUE daily open from first trade of today
      // This prevents the fake pump bug where daily open kept resetting to current anchor
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      
      const { data: firstTradeToday } = await supabase
        .from('trades')
        .select('price')
        .eq('token_id', token.id)
        .gte('created_at', startOfToday.toISOString())
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      
      // Determine true daily open - database first trade takes priority
      let trueDailyOpen: number;
      const today = new Date().toDateString();
      
      if (firstTradeToday && firstTradeToday.price) {
        // USE DATABASE FIRST TRADE AS GROUND TRUTH
        trueDailyOpen = parseFloat(String(firstTradeToday.price));
        console.log(`[Daily Cap] ${token.symbol}: TRUE daily open from DB = $${trueDailyOpen.toFixed(4)}`);
      } else if (marketState.dailyOpenPrice && marketState.dailyOpenPrice > 0 && marketState.dailyOpenDate === today) {
        // Fallback to saved state if no trades yet today
        trueDailyOpen = marketState.dailyOpenPrice;
      } else {
        // New day with no trades - use current price
        trueDailyOpen = currentPrice;
        console.log(`[Daily Cap] ${token.symbol}: NEW DAY - setting open to $${trueDailyOpen.toFixed(4)}`);
      }
      
      // OVERRIDE daily open with true value - never let it drift!
      marketState.dailyOpenPrice = trueDailyOpen;
      marketState.dailyOpenDate = today;
      
      // 2. Get/update trap hours (persisted in marketState)
      const trapResult = TimeZoneTrapSystem.generateTrapHours(token.id, marketState.trapHours, marketState.trapDate);
      marketState.trapHours = trapResult.hours;
      marketState.trapDate = trapResult.date;
      
      // 3. Check if pattern should be blocked (Anti-Pattern Memory System)
      const predictedMove: 'UP' | 'DOWN' | 'FLAT' = patternPrice > anchorPrice ? 'UP' : patternPrice < anchorPrice ? 'DOWN' : 'FLAT';
      if (AntiPredictionEngine.shouldBlockPattern(predictedMove, marketState.patternMemory || [])) {
        // Reverse the pattern direction
        const originalPattern = patternPrice;
        patternPrice = anchorPrice - (patternPrice - anchorPrice);
        console.log(`[Anti-Predict] ${token.symbol}: Pattern BLOCKED! ${predictedMove} reversed to ${predictedMove === 'UP' ? 'DOWN' : 'UP'}, $${originalPattern.toFixed(4)} -> $${patternPrice.toFixed(4)}`);
      }
      
      // 4. Apply Fake-Out (15% chance)
      if (AntiPredictionEngine.shouldApplyFakeOut()) {
        const direction = patternPrice > anchorPrice ? 1 : -1;
        const fakeMove = AntiPredictionEngine.generateFakeOutMove(direction);
        const originalPrice = patternPrice;
        patternPrice = anchorPrice + (anchorPrice * fakeMove * 0.002); // 0.2% max fake-out
        console.log(`[Fake-Out] ${token.symbol}: Applied fake-out move! $${originalPrice.toFixed(4)} -> $${patternPrice.toFixed(4)}`);
      }
      
      // 5. Time-Zone Trap System
      if (TimeZoneTrapSystem.isTrapHour(marketState.trapHours || [])) {
        const trapMultiplier = TimeZoneTrapSystem.getTrapVolatilityMultiplier(marketState.trapHours || []);
        const move = patternPrice - anchorPrice;
        const originalPrice = patternPrice;
        patternPrice = anchorPrice + (move * trapMultiplier);
        // Record trap move for later reversal
        marketState.trapMoveAccumulated = (marketState.trapMoveAccumulated || 0) + move * (trapMultiplier - 1);
        console.log(`[Trap Hour] ${token.symbol}: Volatility ${trapMultiplier.toFixed(1)}x! $${originalPrice.toFixed(4)} -> $${patternPrice.toFixed(4)}`);
      } else if (TimeZoneTrapSystem.shouldReverseTrap(marketState.trapHours || [])) {
        // Reverse previous trap hour gains
        const reversalAmount = -(marketState.trapMoveAccumulated || 0) * 0.7;
        if (Math.abs(reversalAmount) > 0.0001) {
          patternPrice = anchorPrice + reversalAmount;
          marketState.trapMoveAccumulated = 0; // Reset after reversal
          console.log(`[Trap Reverse] ${token.symbol}: Reversing trap hour gains! Amount: ${reversalAmount.toFixed(4)}`);
        }
      }
      
      // ============== ANTI-PREDICTION SYSTEM END ==============
      
      // ADVANCED CHAOS ENGINE
      const orderbookDepth = pendingBuys.length + pendingSells.length;
      const priceHistory = marketState.patternState.priceHistory || [];
      const patternPhase = marketState.patternState.patternProgress / 100;
      
      const chaosFactor = AdvancedChaosEngine.generateChaosFactor(
        now,
        token.symbol,
        priceHistory,
        orderbookDepth,
        patternPhase
      );
      
      patternPrice = AdvancedChaosEngine.applyChaos(patternPrice, chaosFactor, volatilityMult, personality);
      
      // ANTI-PREDICTION: Sudden reversal
      if (AdvancedChaosEngine.shouldReverse(priceHistory)) {
        const reverseAmount = (patternPrice - anchorPrice) * -0.6;
        patternPrice = anchorPrice + reverseAmount;
        console.log(`[Smart MM] ${token.symbol}: CHAOS REVERSAL!`);
      }
      
      // EXCHANGE PROTECTION: Force correction if price has been pumping too much
      // NOW USES PERSISTED STATE instead of static Map
      const forceCorrection = MeanReversionGuard.shouldForceCorrection(
        token.id, 
        patternPrice, 
        anchorPrice,
        {
          cumulativeGains: marketState.cumulativeGains,
          consecutiveUp: marketState.consecutiveUp,
          consecutiveDown: marketState.consecutiveDown,
          lastTrackedPrice: marketState.lastTrackedPrice
        }
      );
      
      // Update persisted state from mean reversion guard
      marketState.cumulativeGains = forceCorrection.updatedState.cumulativeGains;
      marketState.consecutiveUp = forceCorrection.updatedState.consecutiveUp;
      marketState.consecutiveDown = forceCorrection.updatedState.consecutiveDown;
      marketState.lastTrackedPrice = forceCorrection.updatedState.lastTrackedPrice;
      
      if (forceCorrection.force && forceCorrection.direction) {
        const correctionAmount = (patternPrice - anchorPrice) * forceCorrection.strength;
        if (forceCorrection.direction === 'down') {
          patternPrice = anchorPrice - Math.abs(correctionAmount);
          console.log(`[Smart MM] ${token.symbol}: FORCED CORRECTION DOWN! Strength: ${(forceCorrection.strength * 100).toFixed(0)}%`);
        } else {
          patternPrice = anchorPrice + Math.abs(correctionAmount);
          console.log(`[Smart MM] ${token.symbol}: FORCED CORRECTION UP! Strength: ${(forceCorrection.strength * 100).toFixed(0)}%`);
        }
      }
      
      // Mean reversion check on price history
      if (priceHistory.length > 10) {
        const avgPrice = MeanReversionGuard.getRecentAvgPrice(priceHistory, 50);
        const reversionPressure = MeanReversionGuard.calculateMeanReversionPressure(patternPrice, avgPrice, token.id);
        
        if (reversionPressure.forceCorrection) {
          // Strong mean reversion - pull price back toward average
          const pullStrength = 0.3 + Math.random() * 0.2;
          patternPrice = patternPrice + (avgPrice - patternPrice) * pullStrength;
          console.log(`[Smart MM] ${token.symbol}: Mean reversion applied, pulling toward avg $${avgPrice.toFixed(4)}`);
        }
      }
      
      marketState.patternState = TAPatternEngine.updatePatternState(marketState.patternState, patternPrice);

      // ============== DAILY CAP ENFORCEMENT (±3%) ==============
      patternPrice = DailyCapEnforcer.enforceDailyCap(patternPrice, marketState.dailyOpenPrice || anchorPrice);
      
      // SMOOTHER CHART MOVEMENT: 0.03% per tick (reduced from 0.08% for realistic price action)
      patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, 0.0003);
      
      // ENFORCE 3% DAILY CAP relative to daily open (not just anchor)
      const dailyOpenForCap = marketState.dailyOpenPrice || anchorPrice;
      const dailyChangeRatio = Math.abs(patternPrice - dailyOpenForCap) / dailyOpenForCap;
      
      if (dailyChangeRatio > 0.03) {
        // Force pullback toward daily open
        const pullbackStrength = (dailyChangeRatio - 0.03) * 10;
        const pullbackAmount = (dailyOpenForCap - patternPrice) * Math.min(0.5, pullbackStrength);
        patternPrice = patternPrice + pullbackAmount;
        console.log(`[Daily Cap] ${token.symbol}: Daily change ${(dailyChangeRatio * 100).toFixed(2)}%, forced pullback`);
      }
      
      const dailyChangePct = DailyCapEnforcer.getDailyChangePercent(patternPrice, marketState.dailyOpenPrice || anchorPrice);
      if (Math.abs(dailyChangePct) > 3) {
        console.log(`[Daily Cap] ${token.symbol}: Daily change ${dailyChangePct.toFixed(2)}%`);
      }
      
      // Range (±3%) from anchor for pattern completion
      const minAllowed = anchorPrice * 0.97;
      const maxAllowed = anchorPrice * 1.03;
      patternPrice = Math.max(minAllowed, Math.min(maxAllowed, patternPrice));
      
      // Apply order imbalance bias
      if (orderImbalance.suggestedBias !== 0) {
        patternPrice = applyImbalanceBias(patternPrice, orderImbalance, anchorPrice);
      }
      
      // Update pattern memory with actual move (persisted in marketState)
      const actualMove: 'UP' | 'DOWN' | 'FLAT' = patternPrice > anchorPrice ? 'UP' : patternPrice < anchorPrice ? 'DOWN' : 'FLAT';
      marketState.patternMemory = AntiPredictionEngine.updateMemory(marketState.patternMemory || [], actualMove);
      console.log(`[Anti-Predict] ${token.id}: Move=${actualMove}, Memory=${marketState.patternMemory.length}`);
      
      // Update market state
      const priceChange = (patternPrice - anchorPrice) / anchorPrice;
      marketState.sentiment = clamp(marketState.sentiment * 0.9 + priceChange * 2, -1, 1); // Faster sentiment decay
      marketState.trend = clamp(marketState.trend * 0.85 + priceChange * 1.2, -1, 1); // Faster trend decay
      marketState.volatility = clamp(0.0003 + Math.abs(priceChange) * 0.3, 0.0002, 0.002);

      // Delete old bot orders
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // Select active bots
      const hour = new Date().getHours();
      const activeBots = HumanTradingBehavior.selectActiveBots(
        patternPrice,
        priceChange,
        marketState.volatility,
        hour
      );
      
      console.log(`[Smart MM] ${token.symbol}: Active bots: ${activeBots.map(b => b.name).join(', ')}`);

      // Build order book WITH POOL LIMITS AND PUMP PROTECTION
      const { buyOrders, sellOrders } = SmartOrderBook.build(
        patternPrice,
        marketState.sentiment,
        marketState.volatility,
        activeBots,
        undefined,  // tokenMultipliers - use defaults
        poolDistribution,  // NEW: Pass pool distribution for balance limits
        marketState.dailyOpenPrice || anchorPrice  // NEW: Pass open24h for pump detection
      );

      // Apply inventory manipulation if needed
      const manipulationPhase = InventoryManipulationEngine.getPhase(marketState.inventory);
      const canManipulate = InventoryManipulationEngine.shouldManipulate(marketState.lastManipulationTime ?? null);
      
      let fomoTrades: any[] = [];
      
      if (canManipulate && manipulationPhase !== 'neutral') {
        marketState.manipulationPhase = manipulationPhase;
        marketState.lastManipulationTime = Date.now();
        
        if (manipulationPhase === 'offload') {
          const strategy = InventoryManipulationEngine.generateOffloadStrategy(
            patternPrice,
            marketState.inventory,
            marketState.volatility
          );
          fomoTrades = InventoryManipulationEngine.generateFOMOTrades(
            patternPrice,
            strategy.fakeBuyTrades,
            activeBots
          );
        } else if (manipulationPhase === 'accumulate') {
          const strategy = InventoryManipulationEngine.generateAccumulationStrategy(
            patternPrice,
            marketState.inventory
          );
          
          for (const wall of strategy.sellWalls) {
            sellOrders.push({
              user_id: VIRTUAL_BOT_IDS[0],
              side: 'sell',
              order_type: 'limit',
              price: roundToTick(wall.price, SPREAD_CONFIG.TICK_SIZE),
              amount: wall.size / wall.price,
              filled_amount: 0,
              is_bot: true,
              status: 'open',
            });
          }
        }
      }

      // Insert orders
      const allOrders = [...buyOrders, ...sellOrders].map(o => ({
        ...o,
        token_id: token.id,
      }));

      if (allOrders.length > 0) {
        await supabase.from('orders').insert(allOrders);
        totalOrders += allOrders.length;
      }

      // Generate trades
      const regularTrades = HumanTradeGenerator.generateTrades(
        lastTradedPrice,
        patternPrice,
        activeBots,
        marketState.sentiment,
        marketState.volatility
      );

      const allTrades = [...regularTrades, ...fomoTrades];

      // INSERT TRADES INTO DATABASE (this was missing!)
      if (allTrades.length > 0) {
        const tradesToInsert = allTrades.map(t => ({
          token_id: token.id,
          buyer_id: t.buyer_id,
          seller_id: t.seller_id,
          price: t.price,
          amount: t.amount,
          total: t.total,
        }));
        
        await supabase.from('trades').insert(tradesToInsert);
        
        const lastTradePrice = allTrades[allTrades.length - 1].price;
        
        // Calculate 24h stats from trades (high, low, open, change%)
        const now24hAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: recentTrades } = await supabase
          .from('trades')
          .select('price, created_at')
          .eq('token_id', token.id)
          .gte('created_at', now24hAgo)
          .order('created_at', { ascending: true });
        
        const prices = recentTrades?.map(t => parseFloat(String(t.price))) || [lastTradePrice];
        const tradeHigh = Math.max(...prices, lastTradePrice);
        const tradeLow = Math.min(...prices, lastTradePrice);
        
        // IMPORTANT: Compare with existing high/low from token to preserve true 24h extremes
        // Only update if new values extend the range, don't shrink it
        const existingHigh = parseFloat(String(token.high_24h || 0));
        const existingLow = parseFloat(String(token.low_24h || Infinity));
        
        // High should be the maximum of: existing high, trade prices, current price
        const high24h = Math.max(tradeHigh, existingHigh > 0 ? existingHigh : tradeHigh, lastTradePrice);
        
        // Low should be the minimum of: existing low (if valid), trade prices, current price
        const low24h = existingLow > 0 && existingLow < Infinity 
          ? Math.min(tradeLow, existingLow, lastTradePrice)
          : Math.min(tradeLow, lastTradePrice);
        
        // Get open_24h (first trade price from 24h ago) and calculate change%
        const open24h = prices.length > 0 ? prices[0] : lastTradePrice;
        const priceChange24h = open24h > 0 ? ((lastTradePrice - open24h) / open24h) * 100 : 0;
        
        await supabase
          .from('tokens')
          .update({
            current_price: lastTradePrice,
            market_price: lastTradePrice,
            high_24h: high24h,
            low_24h: low24h,
            open_24h: open24h,
            price_change_24h: priceChange24h,
            algorithm_config: {
              ...tokenConfig,
              market_state: marketState,
              last_updated: new Date().toISOString(),
            },
          })
          .eq('id', token.id);

        // ============== UPDATE POOL BALANCE AFTER REAL USER TRADES ==============
        // Only deduct/add pool balance when bots trade with REAL users
        if (hasPool && poolData) {
          let poolUsdtChange = 0;
          let poolTokenChange = 0;
          
          for (const trade of allTrades) {
            const isBotBuyer = VIRTUAL_BOT_IDS.includes(trade.buyer_id);
            const isBotSeller = VIRTUAL_BOT_IDS.includes(trade.seller_id);
            
            // Bot bought from real user: pool loses USDT, gains tokens
            if (isBotBuyer && !isBotSeller) {
              poolUsdtChange -= trade.total;
              poolTokenChange += trade.amount;
            }
            // Bot sold to real user: pool gains USDT, loses tokens
            else if (isBotSeller && !isBotBuyer) {
              poolUsdtChange += trade.total;
              poolTokenChange -= trade.amount;
            }
            // Bot-to-bot: no pool impact (internal transfer)
          }
          
          // Update pool if there was interaction with real users
          if (poolUsdtChange !== 0 || poolTokenChange !== 0) {
            const newUsdtBalance = Math.max(0, poolDistribution.totalUsdt + poolUsdtChange);
            const newTokenBalance = Math.max(0, poolDistribution.totalTokens + poolTokenChange);
            
            await supabase
              .from('bot_pools')
              .update({
                usdt_balance: newUsdtBalance,
                token_balance: newTokenBalance,
                updated_at: new Date().toISOString(),
              })
              .eq('id', poolData.id);
            
            console.log(`[Pool Update] ${token.symbol}: USDT ${poolUsdtChange >= 0 ? '+' : ''}$${poolUsdtChange.toFixed(2)}, Tokens ${poolTokenChange >= 0 ? '+' : ''}${poolTokenChange.toFixed(4)}`);
            
            // Warn if pool is running low
            if (poolDistribution.totalUsdt > 0 && poolDistribution.totalTokens > 0) {
              const usdtPercent = (newUsdtBalance / poolDistribution.totalUsdt) * 100;
              const tokenPercent = (newTokenBalance / poolDistribution.totalTokens) * 100;
              if (usdtPercent < 20 || tokenPercent < 20) {
                console.warn(`[LOW POOL] ${token.symbol}: USDT ${usdtPercent.toFixed(0)}%, Tokens ${tokenPercent.toFixed(0)}% - Admin liquidity inject needed!`);
              }
            }
          }
        }
        // ============== END POOL BALANCE UPDATE ==============

        totalTrades += allTrades.length;
        console.log(`[Smart MM] ${token.symbol}: Inserted ${allTrades.length} trades, new price: $${lastTradePrice.toFixed(4)}`);
      } else {
        await supabase
          .from('tokens')
          .update({
            algorithm_config: {
              ...tokenConfig,
              market_state: marketState,
              last_updated: new Date().toISOString(),
            },
          })
          .eq('id', token.id);
      }

      results.push({
        symbol: token.symbol,
        orders: allOrders.length,
        trades: allTrades.length,
        price: allTrades.length > 0 ? allTrades[allTrades.length - 1].price : currentPrice,
        pattern: marketState.patternState?.currentPattern,
        patternProgress: marketState.patternState?.patternProgress?.toFixed(1),
        personality,
        chaosApplied: true,
      });
    }

    return new Response(JSON.stringify({
      success: true,
      tokens: results.length,
      totalOrders,
      totalTrades,
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Smart MM] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
