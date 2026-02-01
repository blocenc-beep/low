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

// ============== KUCOIN-LEVEL TIGHT SPREAD CONFIGURATION ==============
const SPREAD_CONFIG = {
  TIGHT_SPREAD_ENABLED: true,
  HALF_SPREAD_PERCENT: 0.0003,
  TOTAL_SPREAD_PERCENT: 0.0006,
  PRICE_DRIFT_THRESHOLD: 0.0005,
  CLEANUP_BATCH_SIZE: 100,
  MAX_GAP_PERCENT: 0.0005,
  MAX_SPREAD_PERCENT: 0.002,
  MIN_SPREAD_PERCENT: 0.0001,
  EXCHANGE_FEE_PERCENT: 0.00005,
  MIN_PROFIT_MARGIN: 0.00002,
  GAMMA: 0.03,
  KAPPA: 1.2,
  TICK_SIZE: 0.0001,
  LEVELS_PER_SIDE: 40,
  LEVEL_INCREMENT_PERCENT: 0.00005,
  BASE_ORDER_USD: 25,
  MIN_ORDER_USD: 5,
  MAX_ORDER_USD: 100,
  WHALE_ORDER_USD: 250,
  VOLATILITY_WINDOW_MS: 60_000,
  SAFETY_SPREAD_LIMIT: 0.005,
};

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
  buyPressure: number;    // Total buy order value
  sellPressure: number;   // Total sell order value
  imbalanceRatio: number; // >1 = more buys, <1 = more sells
  suggestedBias: number;  // Pattern bias direction (-0.001 to +0.001)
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
  
  // If more buyers waiting, bias price DOWN to attract sellers
  // If more sellers waiting, bias price UP to attract buyers
  let suggestedBias = 0;
  if (imbalanceRatio > 1.5) {
    suggestedBias = -0.001; // Move price down 0.1% to find sellers
  } else if (imbalanceRatio < 0.67) {
    suggestedBias = 0.001;  // Move price up 0.1% to find buyers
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
    activeBots: BotPersonality[]
  ): { buyOrders: any[]; sellOrders: any[] } {
    const tickSize = SPREAD_CONFIG.TICK_SIZE;
    const spread = currentPrice * SPREAD_CONFIG.TOTAL_SPREAD_PERCENT;
    
    const bestBid = roundToTick(currentPrice - spread / 2, tickSize);
    const bestAsk = roundToTick(currentPrice + spread / 2, tickSize);
    
    const marketCondition: 'normal' | 'volatile' | 'calm' = 
      volatility > 0.03 ? 'volatile' : volatility < 0.01 ? 'calm' : 'normal';
    
    const { denseBuys, denseSells } = this.generateDenseOrderLadder(currentPrice, tickSize);
    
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
    
    const buyOrders = this.filterToRange(repairedBuys, currentPrice, 0.01);
    const sellOrders = this.filterToRange(repairedSells, currentPrice, 0.01);
    
    buyOrders.sort((a, b) => b.price - a.price);
    sellOrders.sort((a, b) => a.price - b.price);
    
    return { buyOrders, sellOrders };
  }
  
  static generateDenseOrderLadder(
    midPrice: number,
    tickSize: number
  ): { denseBuys: any[]; denseSells: any[] } {
    const denseBuys: any[] = [];
    const denseSells: any[] = [];
    
    const levelsPerSide = SPREAD_CONFIG.LEVELS_PER_SIDE;
    const levelIncrement = SPREAD_CONFIG.LEVEL_INCREMENT_PERCENT;
    
    const seed = Math.floor(midPrice * 10000) % 1000;
    const seededRandom = (index: number) => {
      const x = Math.sin((seed + index) * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    
    for (let i = 0; i < levelsPerSide; i++) {
      const offset = midPrice * levelIncrement * (i + 1);
      
      const buyPrice = roundToTick(midPrice - offset, tickSize);
      const buyUsd = 30 + seededRandom(i) * 30;
      const buyAmount = buyUsd / buyPrice;
      const buyBotIdx = (i * 3) % VIRTUAL_BOT_IDS.length;
      
      denseBuys.push({
        user_id: VIRTUAL_BOT_IDS[buyBotIdx],
        side: 'buy',
        order_type: 'limit',
        price: buyPrice,
        amount: buyAmount,
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
      
      const sellPrice = roundToTick(midPrice + offset, tickSize);
      const sellUsd = 30 + seededRandom(i + 100) * 30;
      const sellAmount = sellUsd / sellPrice;
      const sellBotIdx = (i * 3 + 1) % VIRTUAL_BOT_IDS.length;
      
      denseSells.push({
        user_id: VIRTUAL_BOT_IDS[sellBotIdx],
        side: 'sell',
        order_type: 'limit',
        price: sellPrice,
        amount: sellAmount,
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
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

// ============== HUMAN-LIKE TRADE GENERATOR (ULTRA-MICRO steps) ==============
class HumanTradeGenerator {
  /**
   * Generate realistic trades between bots with ULTRA-MICRO price steps
   * FIXED: Max 0.002% price change per trade for super-smooth candles
   */
  static generateTrades(
    lastPrice: number,
    targetPrice: number,
    activeBots: BotPersonality[],
    sentiment: number,
    volatility: number
  ): any[] {
    const trades: any[] = [];
    
    if (activeBots.length < 2) return trades;
    
    // More trades with smaller steps for smoother movement
    const baseTradeCount = 8 + Math.floor(Math.random() * 8);
    const volatilityBonus = Math.floor(volatility * 20);
    const tradeCount = Math.min(baseTradeCount + volatilityBonus, 20);
    
    let currentPrice = lastPrice;
    
    // ULTRA-MICRO step: max 0.002% per trade (was 0.005%)
    const MAX_STEP_PERCENT = 0.00002; // 0.002% max per trade - TIGHTER!
    const rawStep = (targetPrice - lastPrice) / (tradeCount + 1);
    const maxStep = lastPrice * MAX_STEP_PERCENT;
    
    // Clamp step to ultra-micro level
    const priceStep = Math.sign(rawStep) * Math.min(Math.abs(rawStep), maxStep);
    
    for (let i = 0; i < tradeCount; i++) {
      const buyerCandidates = activeBots.filter(b => b.preferredSide !== 'sell');
      const sellerCandidates = activeBots.filter(b => b.preferredSide !== 'buy');
      
      if (buyerCandidates.length === 0 || sellerCandidates.length === 0) continue;
      
      const buyer = buyerCandidates[Math.floor(Math.random() * buyerCandidates.length)];
      let seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
      
      while (seller.id === buyer.id && sellerCandidates.length > 1) {
        seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
      }
      
      if (seller.id === buyer.id) continue;
      
      // Ultra-micro step with minimal noise
      const microNoise = HumanOrderSizer.gaussianRandom(0, Math.abs(priceStep) * 0.05);
      currentPrice += priceStep + microNoise;
      
      // Smaller trade sizes for more frequent, gentler trades
      const buyerSize = HumanOrderSizer.generateOrderSize(buyer, 'normal') * 0.25;
      const sellerSize = HumanOrderSizer.generateOrderSize(seller, 'normal') * 0.25;
      const tradeUsd = Math.min(buyerSize, sellerSize) * (0.1 + Math.random() * 0.3);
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
      // REDUCED: 0.02% per FOMO trade (was 0.05-0.1%)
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

// ============== MEAN REVERSION GUARD ==============
class MeanReversionGuard {
  static calculateMeanReversionPressure(
    currentPrice: number,
    recentAvgPrice: number
  ): { buyPressure: number; sellPressure: number; shouldCounter: boolean } {
    if (recentAvgPrice <= 0) {
      return { buyPressure: 1, sellPressure: 1, shouldCounter: false };
    }
    
    const deviation = (currentPrice - recentAvgPrice) / recentAvgPrice;
    
    if (deviation > 0.03) {
      const pressure = Math.min(2.5, 1 + (deviation - 0.03) * 20);
      return { 
        buyPressure: 1 / pressure, 
        sellPressure: pressure, 
        shouldCounter: true 
      };
    }
    
    if (deviation < -0.03) {
      const pressure = Math.min(2.5, 1 + (Math.abs(deviation) - 0.03) * 20);
      return { 
        buyPressure: pressure, 
        sellPressure: 1 / pressure, 
        shouldCounter: true 
      };
    }
    
    return { buyPressure: 1, sellPressure: 1, shouldCounter: false };
  }
  
  /**
   * Clamp the target price to prevent oversized moves
   * ULTRA-MICRO: Max move per tick: 0.002% (was 0.01%)
   * For $3.78 token: max $0.000076 per tick = ultra-smooth sub-cent candles
   */
  static clampPriceMove(
    currentPrice: number,
    targetPrice: number,
    maxMovePercent: number = 0.00002 // 0.002% max move per tick - TIGHTER!
  ): number {
    const maxMove = currentPrice * maxMovePercent;
    const actualMove = targetPrice - currentPrice;
    
    if (Math.abs(actualMove) > maxMove) {
      return currentPrice + (actualMove > 0 ? maxMove : -maxMove);
    }
    
    return targetPrice;
  }
  
  static getRecentAvgPrice(priceHistory: number[], lookback: number = 20): number {
    if (!priceHistory || priceHistory.length === 0) return 0;
    
    const recent = priceHistory.slice(-lookback);
    return recent.reduce((sum, p) => sum + p, 0) / recent.length;
  }
}

// ============== PROFESSIONAL TA PATTERN ENGINE ==============
type TAPattern = 
  | 'ascending_triangle' | 'descending_triangle' | 'symmetrical_triangle'
  | 'double_bottom' | 'double_top' | 'head_and_shoulders'
  | 'bull_flag' | 'bear_flag' | 'channel' | 'consolidation'
  | 'breakout_up' | 'breakout_down' | 'accumulation' | 'distribution';

interface PatternState {
  currentPattern: TAPattern;
  patternProgress: number;
  patternDuration: number;
  patternStartPrice: number;
  patternTargetPrice: number;
  priceHistory: number[];
  trendDirection: number; // NEW: Track trend for momentum continuation
}

class TAPatternEngine {
  static patterns: TAPattern[] = [
    'ascending_triangle', 'descending_triangle', 'symmetrical_triangle',
    'double_bottom', 'double_top', 'head_and_shoulders',
    'bull_flag', 'bear_flag', 'channel', 'consolidation',
    'breakout_up', 'breakout_down', 'accumulation', 'distribution',
  ];

  static bullishPatterns: TAPattern[] = [
    'ascending_triangle', 'double_bottom', 'bull_flag',
    'breakout_up', 'accumulation',
  ];

  /**
   * Select new pattern with LONGER durations for professional look
   * NEW: Duration 100-300 ticks (was 30-100)
   */
  static selectNewPattern(currentPrice: number, trend: number): PatternState {
    const trendRandom = trend + (Math.random() - 0.5) * 0.4;
    
    let patternPool: TAPattern[];
    if (trendRandom > 0.3) {
      patternPool = this.bullishPatterns;
    } else if (trendRandom < -0.3) {
      patternPool = this.patterns.filter(p => !this.bullishPatterns.includes(p));
    } else {
      patternPool = this.patterns;
    }
    
    const pattern = patternPool[Math.floor(Math.random() * patternPool.length)];
    
    // LONGER DURATION: 100-300 ticks (was 30-100)
    const duration = 100 + Math.floor(Math.random() * 200);
    const targetMove = this.getPatternTargetMove(pattern);
    
    return {
      currentPattern: pattern,
      patternProgress: 0,
      patternDuration: duration,
      patternStartPrice: currentPrice,
      patternTargetPrice: currentPrice * (1 + targetMove),
      priceHistory: [currentPrice],
      trendDirection: trend > 0 ? 1 : trend < 0 ? -1 : 0,
    };
  }

  /**
   * Check if trend should continue (momentum)
   * 70% chance to continue current trend, 30% to reverse
   */
  static shouldContinueTrend(priceHistory: number[]): boolean {
    if (priceHistory.length < 3) return Math.random() > 0.5;
    
    const last3 = priceHistory.slice(-3);
    const isUpTrend = last3[2] > last3[1] && last3[1] > last3[0];
    const isDownTrend = last3[2] < last3[1] && last3[1] < last3[0];
    
    // 70% chance to continue trend, 30% to reverse
    if (isUpTrend || isDownTrend) return Math.random() < 0.7;
    return Math.random() > 0.5;
  }

  // ULTRA-MICRO PATTERN MOVES (50% smaller than before)
  static getPatternTargetMove(pattern: TAPattern): number {
    const randomizer = 0.8 + Math.random() * 0.4;
    
    switch (pattern) {
      // Ultra-micro moves: 0.005-0.015%
      case 'ascending_triangle': return (0.00005 + Math.random() * 0.0001) * randomizer;
      case 'descending_triangle': return -(0.00005 + Math.random() * 0.0001) * randomizer;
      case 'symmetrical_triangle': return (Math.random() > 0.5 ? 1 : -1) * (0.00005 + Math.random() * 0.00007) * randomizer;
      
      // Ultra-micro moves: 0.01-0.025%
      case 'double_bottom': return (0.0001 + Math.random() * 0.00015) * randomizer;
      case 'double_top': return -(0.0001 + Math.random() * 0.00015) * randomizer;
      case 'head_and_shoulders': return -(0.0001 + Math.random() * 0.00015) * randomizer;
      
      // Ultra-micro moves: 0.005-0.01%
      case 'bull_flag': return (0.00005 + Math.random() * 0.00005) * randomizer;
      case 'bear_flag': return -(0.00005 + Math.random() * 0.00005) * randomizer;
      
      // Ultra-micro moves: ±0.005%
      case 'channel': return (Math.random() - 0.5) * 0.00005 * randomizer;
      // Ultra-micro moves: ±0.0025%
      case 'consolidation': return (Math.random() - 0.5) * 0.000025 * randomizer;
      
      // Ultra-micro moves: 0.01-0.02%
      case 'breakout_up': return (0.0001 + Math.random() * 0.0001) * randomizer;
      case 'breakout_down': return -(0.0001 + Math.random() * 0.0001) * randomizer;
      
      // Ultra-micro moves: 0.005-0.0125%
      case 'accumulation': return (0.00005 + Math.random() * 0.000075) * randomizer;
      case 'distribution': return -(0.00005 + Math.random() * 0.000075) * randomizer;
      
      default: return 0;
    }
  }

  static calculatePatternPrice(state: PatternState, noise: number): number {
    const progress = state.patternProgress / 100;
    const { currentPattern, patternStartPrice, patternTargetPrice } = state;
    const totalMove = patternTargetPrice - patternStartPrice;
    
    let patternPrice: number;
    
    // MICRO-STEP pattern calculation - all oscillations reduced
    switch (currentPattern) {
      case 'ascending_triangle':
      case 'bull_flag':
      case 'accumulation':
      case 'breakout_up': {
        const eased = progress < 0.7 
          ? progress * 0.3 + Math.sin(progress * Math.PI * 4) * 0.001
          : 0.3 + (progress - 0.7) / 0.3 * 0.7;
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      case 'descending_triangle':
      case 'bear_flag':
      case 'distribution':
      case 'breakout_down': {
        const eased = progress < 0.7
          ? progress * 0.3 + Math.sin(progress * Math.PI * 4) * 0.001
          : 0.3 + (progress - 0.7) / 0.3 * 0.7;
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      // MICRO double_bottom: 0.025% swing
      case 'double_bottom': {
        if (progress < 0.3) patternPrice = patternStartPrice * (1 - 0.00025 * (progress / 0.3));
        else if (progress < 0.5) patternPrice = patternStartPrice * (0.99975 + 0.00015 * ((progress - 0.3) / 0.2));
        else if (progress < 0.7) patternPrice = patternStartPrice * (0.9999 - 0.00015 * ((progress - 0.5) / 0.2));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.7) / 0.3);
        break;
      }
      
      // MICRO double_top: 0.025% swing
      case 'double_top': {
        if (progress < 0.3) patternPrice = patternStartPrice * (1 + 0.00025 * (progress / 0.3));
        else if (progress < 0.5) patternPrice = patternStartPrice * (1.00025 - 0.00015 * ((progress - 0.3) / 0.2));
        else if (progress < 0.7) patternPrice = patternStartPrice * (1.0001 + 0.00015 * ((progress - 0.5) / 0.2));
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.7) / 0.3);
        break;
      }
      
      case 'channel':
      case 'consolidation':
      case 'symmetrical_triangle':
      default: {
        const oscillation = Math.sin(progress * Math.PI * 6) * 0.00075 * (1 - progress * 0.5);
        patternPrice = patternStartPrice * (1 + oscillation) + totalMove * progress;
        break;
      }
    }
    
    // MICRO noise: 0.01% max
    const noiseAmount = patternPrice * noise * 0.0001;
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
        'DOGE': 'dogecoin', 'XRP': 'ripple',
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
    const { data: tokens } = await supabase.from('tokens').select('*').eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrders = 0;
    let totalTrades = 0;
    const results: any[] = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      const tokenConfig = (token.algorithm_config as any) || {};
      
      console.log(`[Human-Like MM] ${token.symbol} @ $${currentPrice.toFixed(4)}`);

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

      // Oracle price correction
      const oraclePrice = await PriceOracle.getGlobalPrice(token.symbol);
      let anchorPrice = PriceOracle.correctPrice(lastTradedPrice, oraclePrice);

      // NEW: Fetch pending orders to detect imbalance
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
        console.log(`[Human-Like MM] ${token.symbol}: Order imbalance detected - Buy:$${orderImbalance.buyPressure.toFixed(0)} Sell:$${orderImbalance.sellPressure.toFixed(0)} Ratio:${orderImbalance.imbalanceRatio.toFixed(2)}`);
      }

      // Pattern management with longer durations
      if (!marketState.patternState || marketState.patternState.patternProgress >= 100) {
        marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, marketState.trend);
        console.log(`[Human-Like MM] ${token.symbol}: New pattern=${marketState.patternState.currentPattern}, duration=${marketState.patternState.patternDuration}`);
      }

      const noise = gaussianRandom();
      let patternPrice = TAPatternEngine.calculatePatternPrice(marketState.patternState, noise);
      marketState.patternState = TAPatternEngine.updatePatternState(marketState.patternState, patternPrice);

      // ULTRA-TIGHT CLAMP: Max 0.002% per tick (was 0.01%)
      patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, 0.00002);
      
      // Apply order imbalance bias to guide price toward liquidity
      if (orderImbalance.suggestedBias !== 0) {
        patternPrice = applyImbalanceBias(patternPrice, orderImbalance, anchorPrice);
        console.log(`[Human-Like MM] ${token.symbol}: Applied imbalance bias ${(orderImbalance.suggestedBias * 100).toFixed(2)}%`);
      }
      
      // Update market state with ULTRA-MICRO volatility controls
      const priceChange = (patternPrice - anchorPrice) / anchorPrice;
      marketState.sentiment = clamp(marketState.sentiment * 0.95 + priceChange * 3, -1, 1);
      marketState.trend = clamp(marketState.trend * 0.97 + priceChange * 1.5, -1, 1);
      // Ultra-micro volatility cap: max 0.05% (was 0.1%)
      marketState.volatility = clamp(0.0002 + Math.abs(priceChange) * 0.1, 0.0001, 0.0005);

      // Delete old bot orders
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // Select active bots based on conditions
      const hour = new Date().getHours();
      const activeBots = HumanTradingBehavior.selectActiveBots(
        patternPrice,
        priceChange,
        marketState.volatility,
        hour
      );
      
      console.log(`[Human-Like MM] ${token.symbol}: Active bots: ${activeBots.map(b => b.name).join(', ')}`);

      // Build order book with human-like orders
      const { buyOrders, sellOrders } = SmartOrderBook.build(
        patternPrice,
        marketState.sentiment,
        marketState.volatility,
        activeBots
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

      // Generate human-like trades with ultra-micro steps
      const regularTrades = HumanTradeGenerator.generateTrades(
        lastTradedPrice,
        patternPrice,
        activeBots,
        marketState.sentiment,
        marketState.volatility
      );

      const allTrades = [...regularTrades, ...fomoTrades];

      if (allTrades.length > 0) {
        const lastTradePrice = allTrades[allTrades.length - 1].price;
        
        await supabase
          .from('tokens')
          .update({
            current_price: lastTradePrice,
            market_price: lastTradePrice,
            algorithm_config: {
              ...tokenConfig,
              market_state: marketState,
              last_updated: new Date().toISOString(),
            },
          })
          .eq('id', token.id);

        totalTrades += allTrades.length;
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
    console.error('[Human-Like MM] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
