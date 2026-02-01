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
  activityLevel: number; // 0-1, higher = more active
  holdDuration: 'short' | 'medium' | 'long';
  reactionSpeed: 'fast' | 'normal' | 'slow';
  riskTolerance: number; // 0-1
}

// ============== KUCOIN-LEVEL ULTRA-SMALL BOT PERSONALITIES ==============
// 50% smaller orders than before for smooth 1-3 cent price moves
const BOT_PERSONALITIES: BotPersonality[] = [
  {
    id: VIRTUAL_BOT_IDS[0],
    name: 'Whale',
    minOrderUsd: 50,       // Was 100
    maxOrderUsd: 250,      // Was 500
    avgOrderUsd: 125,      // Was 250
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
    minOrderUsd: 10,       // Was 20
    maxOrderUsd: 75,       // Was 150
    avgOrderUsd: 30,       // Was 60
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
    minOrderUsd: 5,        // Was 10
    maxOrderUsd: 25,       // Was 50
    avgOrderUsd: 12,       // Was 25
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
    minOrderUsd: 20,       // Was 40
    maxOrderUsd: 150,      // Was 300
    avgOrderUsd: 60,       // Was 120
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
    minOrderUsd: 10,       // Was 20
    maxOrderUsd: 50,       // Was 100
    avgOrderUsd: 25,       // Was 50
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
    minOrderUsd: 15,       // Was 30
    maxOrderUsd: 100,      // Was 200
    avgOrderUsd: 40,       // Was 80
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
    minOrderUsd: 10,       // Was 20
    maxOrderUsd: 75,       // Was 150
    avgOrderUsd: 30,       // Was 60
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
    minOrderUsd: 10,       // Was 20
    maxOrderUsd: 50,       // Was 100
    avgOrderUsd: 25,       // Was 50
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
    minOrderUsd: 10,       // Was 20
    maxOrderUsd: 50,       // Was 100
    avgOrderUsd: 25,       // Was 50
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
    minOrderUsd: 5,        // Was 10
    maxOrderUsd: 40,       // Was 80
    avgOrderUsd: 15,       // Was 30
    tradingStyle: 'neutral',
    preferredSide: 'both',
    activityLevel: 0.5,
    holdDuration: 'medium',
    reactionSpeed: 'normal',
    riskTolerance: 0.6,
  },
];

// ============== HUMAN-LIKE ORDER SIZE DISTRIBUTION ==============
// Real traders don't use perfectly rounded numbers - they use psychological sizes
class HumanOrderSizer {
  // Psychological price points humans use
  static readonly COMMON_ENDINGS = [0, 25, 50, 75, 100, 200, 250, 500, 1000];
  static readonly ROUND_NUMBERS = [100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 5000];
  
  /**
   * Generate a human-like order size based on personality
   * Humans tend to use round numbers, but with some variation
   */
  static generateOrderSize(personality: BotPersonality, marketCondition: 'normal' | 'volatile' | 'calm'): number {
    const { minOrderUsd, maxOrderUsd, avgOrderUsd, tradingStyle, riskTolerance } = personality;
    
    // Market condition adjustment
    let volatilityMultiplier = 1;
    if (marketCondition === 'volatile') {
      volatilityMultiplier = tradingStyle === 'aggressive' ? 1.5 : 0.7;
    } else if (marketCondition === 'calm') {
      volatilityMultiplier = tradingStyle === 'conservative' ? 1.3 : 0.9;
    }
    
    // Base size using log-normal distribution (most orders are medium, few are very large)
    const logMean = Math.log(avgOrderUsd);
    const logStd = 0.5 + riskTolerance * 0.5;
    const rawSize = Math.exp(this.gaussianRandom(logMean, logStd)) * volatilityMultiplier;
    
    // Clamp to personality limits
    let size = Math.max(minOrderUsd, Math.min(maxOrderUsd, rawSize));
    
    // 60% chance: round to psychological number
    if (Math.random() < 0.6) {
      size = this.roundToPsychological(size);
    }
    
    // 15% chance: add small random amount (looks like partial fill or specific calculation)
    if (Math.random() < 0.15) {
      size += Math.floor(Math.random() * 10) - 5; // ±$5
    }
    
    return Math.max(minOrderUsd, size);
  }
  
  /**
   * Round to a psychologically common number
   */
  static roundToPsychological(value: number): number {
    // Find nearest round number
    const nearest = this.ROUND_NUMBERS.reduce((prev, curr) => 
      Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
    );
    
    // 70% use the round number, 30% stay close to original
    if (Math.random() < 0.7) {
      return nearest;
    }
    
    // Round to nearest 25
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
// 50% smaller order sizes for micro price movements
const SPREAD_CONFIG = {
  // Ultra-tight spread mode for realistic trading
  TIGHT_SPREAD_ENABLED: true,
  HALF_SPREAD_PERCENT: 0.0003,  // 0.03% per side (KuCoin-level)
  TOTAL_SPREAD_PERCENT: 0.0006, // 0.06% total spread (ultra-tight)
  
  // Price drift guard - ultra-tight
  PRICE_DRIFT_THRESHOLD: 0.0005, // 0.05% max drift (was 0.1%)
  CLEANUP_BATCH_SIZE: 100,
  
  // Deviation guard - KuCoin-level to prevent gaps
  MAX_GAP_PERCENT: 0.0005, // 0.05% max gap (was 0.1%)
  
  // Legacy spread parameters
  MAX_SPREAD_PERCENT: 0.002,
  MIN_SPREAD_PERCENT: 0.0001,
  EXCHANGE_FEE_PERCENT: 0.00005,
  MIN_PROFIT_MARGIN: 0.00002,
  
  // A-S parameters
  GAMMA: 0.03,
  KAPPA: 1.2,
  
  // Order book - ULTRA-PRECISE TICK SIZE
  TICK_SIZE: 0.0001,        // 4 decimal precision
  LEVELS_PER_SIDE: 40,      // More levels for denser book
  LEVEL_INCREMENT_PERCENT: 0.00005, // 0.005% between levels (was 0.01%)
  
  // KUCOIN-LEVEL ultra-small order sizes
  BASE_ORDER_USD: 25,       // Was 50
  MIN_ORDER_USD: 5,         // Was 10
  MAX_ORDER_USD: 100,       // Was 200
  WHALE_ORDER_USD: 250,     // Was 500
  
  // Volatility lookback
  VOLATILITY_WINDOW_MS: 60_000,
  
  // Safety
  SAFETY_SPREAD_LIMIT: 0.005,
};

// ============== INVENTORY MANIPULATION CONFIGURATION ==============
const INVENTORY_MANIPULATION_CONFIG = {
  TARGET_INVENTORY: 50000,
  HIGH_THRESHOLD: 75000,
  LOW_THRESHOLD: 25000,
  
  FOMO_BUY_MULTIPLIER: 2.5,
  SELL_WALL_SIZE_USD: 1000, // Larger walls
  OFFLOAD_ASK_DISCOUNT: 0.003,
  ACCUMULATION_BID_PREMIUM: 0.002,
  
  MANIPULATION_COOLDOWN_MS: 30000,
};

// ============== HUMAN-LIKE TRADING BEHAVIOR ENGINE ==============
class HumanTradingBehavior {
  /**
   * Decide which bots should trade based on current market conditions
   * Not all bots trade every tick - humans don't do that
   */
  static selectActiveBots(
    currentPrice: number,
    priceChange: number,
    volatility: number,
    hour: number
  ): BotPersonality[] {
    const activeBots: BotPersonality[] = [];
    
    // Market condition assessment
    const isVolatile = volatility > 0.03;
    const isCalm = volatility < 0.01;
    const isBullish = priceChange > 0.005;
    const isBearish = priceChange < -0.005;
    const isPeakHour = (hour >= 9 && hour <= 11) || (hour >= 14 && hour <= 16); // Trading hours
    
    for (const bot of BOT_PERSONALITIES) {
      let activationChance = bot.activityLevel;
      
      // Time-based adjustment (less trading at night)
      if (hour >= 22 || hour <= 6) {
        activationChance *= 0.3;
      } else if (isPeakHour) {
        activationChance *= 1.5;
      }
      
      // Volatility-based adjustment
      if (isVolatile) {
        if (bot.tradingStyle === 'aggressive') activationChance *= 1.5;
        if (bot.tradingStyle === 'conservative') activationChance *= 0.5;
      }
      
      // Sentiment-based adjustment
      if (isBullish && bot.preferredSide === 'buy') activationChance *= 1.3;
      if (isBearish && bot.preferredSide === 'sell') activationChance *= 1.3;
      
      // FOMO buyer activates on momentum
      if (bot.name === 'FOMO Buyer' && isBullish) activationChance *= 2;
      
      // Value hunter activates on dips
      if (bot.name === 'Value Hunter' && isBearish) activationChance *= 2;
      
      // Profit taker activates on rallies
      if (bot.name === 'Profit Taker' && isBullish) activationChance *= 1.8;
      
      // Random element (humans are unpredictable)
      activationChance *= 0.7 + Math.random() * 0.6;
      
      if (Math.random() < activationChance) {
        activeBots.push(bot);
      }
    }
    
    // Ensure at least 2-4 bots are active for market liquidity
    if (activeBots.length < 2) {
      const inactiveBots = BOT_PERSONALITIES.filter(b => !activeBots.includes(b));
      const shuffled = inactiveBots.sort(() => Math.random() - 0.5);
      activeBots.push(...shuffled.slice(0, 2 - activeBots.length));
    }
    
    // Cap at 6 active bots (not everyone trades at once)
    return activeBots.slice(0, 6);
  }
  
  /**
   * Generate human-like order placement pattern
   * Humans don't place orders at exact intervals
   */
  static generateOrderTiming(): { delay: number; shouldPlace: boolean } {
    // 30% chance to skip this tick entirely (human hesitation)
    if (Math.random() < 0.3) {
      return { delay: 0, shouldPlace: false };
    }
    
    // Random delay 0-500ms to simulate human reaction time
    const delay = Math.floor(Math.random() * 500);
    
    return { delay, shouldPlace: true };
  }
  
  /**
   * Determine order side based on bot personality and market conditions
   */
  static determineOrderSide(
    bot: BotPersonality,
    sentiment: number,
    priceChange: number
  ): 'buy' | 'sell' {
    if (bot.preferredSide === 'buy') {
      // Buy-focused bot, but might sell 20% of the time
      return Math.random() < 0.8 ? 'buy' : 'sell';
    }
    if (bot.preferredSide === 'sell') {
      return Math.random() < 0.8 ? 'sell' : 'buy';
    }
    
    // Neutral bots follow sentiment with some noise
    const buyProbability = 0.5 + sentiment * 0.2 + (Math.random() - 0.5) * 0.3;
    
    // Aggressive traders might counter-trade
    if (bot.tradingStyle === 'aggressive' && Math.random() < 0.2) {
      return priceChange > 0 ? 'sell' : 'buy'; // Contrarian
    }
    
    return Math.random() < buyProbability ? 'buy' : 'sell';
  }
  
  /**
   * Calculate price offset for limit orders
   * Humans don't always place at exact market price
   */
  static calculatePriceOffset(
    bot: BotPersonality,
    side: 'buy' | 'sell',
    currentPrice: number,
    spread: number
  ): number {
    const halfSpread = spread / 2;
    
    // Base offset (within spread)
    let offset = halfSpread * (0.5 + Math.random() * 0.5);
    
    // Aggressive traders place closer to market
    if (bot.tradingStyle === 'aggressive') {
      offset *= 0.5;
    }
    
    // Conservative traders place further
    if (bot.tradingStyle === 'conservative') {
      offset *= 1.5;
    }
    
    // Add human-like imprecision
    offset += currentPrice * (Math.random() - 0.5) * 0.0005;
    
    return side === 'buy' ? -offset : offset;
  }
}

// ============== SMART ORDER BOOK GENERATOR ==============
class SmartOrderBook {
  /**
   * Build a realistic order book with human-like characteristics
   * Now includes DENSE ORDER LADDER and GAP REPAIR for ultra-tight spreads
   */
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
    
    // Determine market condition
    const marketCondition: 'normal' | 'volatile' | 'calm' = 
      volatility > 0.03 ? 'volatile' : volatility < 0.01 ? 'calm' : 'normal';
    
    // Step 1: Generate DENSE BASE LAYER first (NEW - gap prevention)
    const { denseBuys, denseSells } = this.generateDenseOrderLadder(currentPrice, tickSize);
    
    // Step 2: Generate personality-based orders from active bots
    const personalityBuys: any[] = [];
    const personalitySells: any[] = [];
    
    for (const bot of activeBots) {
      const orderCount = bot.tradingStyle === 'aggressive' ? 
        Math.floor(1 + Math.random() * 3) : 
        Math.floor(1 + Math.random() * 2);
      
      for (let i = 0; i < orderCount; i++) {
        const side = HumanTradingBehavior.determineOrderSide(bot, sentiment, 0);
        const orderSizeUsd = HumanOrderSizer.generateOrderSize(bot, marketCondition);
        
        // Price offset from best bid/ask
        const priceOffset = HumanTradingBehavior.calculatePriceOffset(bot, side, currentPrice, spread);
        const basePrice = side === 'buy' ? bestBid : bestAsk;
        const orderPrice = roundToTick(basePrice + priceOffset, tickSize);
        
        // Some orders go deeper in the book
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
    
    // Step 3: Merge dense + personality orders
    const mergedBuys = this.mergeAndDedupe([...denseBuys, ...personalityBuys], currentPrice, tickSize);
    const mergedSells = this.mergeAndDedupe([...denseSells, ...personalitySells], currentPrice, tickSize);
    
    // Step 4: Repair any remaining gaps
    const repairedBuys = this.repairGaps(mergedBuys, 'buy', currentPrice, tickSize);
    const repairedSells = this.repairGaps(mergedSells, 'sell', currentPrice, tickSize);
    
    // Step 5: Add support/resistance levels with large orders
    this.addSupportResistanceLevels(repairedBuys, repairedSells, currentPrice, tickSize);
    
    // Step 6: Filter to ±1% range for display efficiency and sort
    const buyOrders = this.filterToRange(repairedBuys, currentPrice, 0.01);
    const sellOrders = this.filterToRange(repairedSells, currentPrice, 0.01);
    
    // Sort orders
    buyOrders.sort((a, b) => b.price - a.price);
    sellOrders.sort((a, b) => a.price - b.price);
    
    return { buyOrders, sellOrders };
  }
  
  /**
   * Generate a DENSE ORDER LADDER to fill the order book with tight gaps
   * Creates 30 levels per side with 0.01% spacing
   */
  static generateDenseOrderLadder(
    midPrice: number,
    tickSize: number
  ): { denseBuys: any[]; denseSells: any[] } {
    const denseBuys: any[] = [];
    const denseSells: any[] = [];
    
    const levelsPerSide = SPREAD_CONFIG.LEVELS_PER_SIDE; // 40
    const levelIncrement = SPREAD_CONFIG.LEVEL_INCREMENT_PERCENT; // 0.005% = 0.00005
    
    // Use price-seeded pseudo-random for stable order sizes
    // This prevents orderbook from flickering between refreshes
    const seed = Math.floor(midPrice * 10000) % 1000;
    const seededRandom = (index: number) => {
      const x = Math.sin((seed + index) * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    
    for (let i = 0; i < levelsPerSide; i++) {
      const offset = midPrice * levelIncrement * (i + 1);
      
      // Buy side (below mid price)
      const buyPrice = roundToTick(midPrice - offset, tickSize);
      // Stable order size based on level index: $30-$60
      const buyUsd = 30 + seededRandom(i) * 30;
      const buyAmount = buyUsd / buyPrice;
      
      // Stable bot assignment based on level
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
      
      // Sell side (above mid price)
      const sellPrice = roundToTick(midPrice + offset, tickSize);
      // Stable order size based on level index: $30-$60
      const sellUsd = 30 + seededRandom(i + 100) * 30;
      const sellAmount = sellUsd / sellPrice;
      
      // Stable bot assignment based on level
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
  
  /**
   * Merge orders and deduplicate by price (combine amounts at same price level)
   */
  static mergeAndDedupe(orders: any[], midPrice: number, tickSize: number): any[] {
    const priceMap = new Map<number, any>();
    
    for (const order of orders) {
      const priceKey = roundToTick(order.price, tickSize);
      
      if (priceMap.has(priceKey)) {
        // Combine amounts at same price level
        const existing = priceMap.get(priceKey);
        existing.amount += order.amount;
      } else {
        priceMap.set(priceKey, { ...order, price: priceKey });
      }
    }
    
    return Array.from(priceMap.values());
  }
  
  /**
   * Repair gaps in order book by inserting filler orders
   * Ensures maximum gap of 0.1% between adjacent orders
   */
  static repairGaps(
    orders: any[],
    side: 'buy' | 'sell',
    midPrice: number,
    tickSize: number
  ): any[] {
    const maxGapPercent = SPREAD_CONFIG.MAX_GAP_PERCENT; // 0.1% = 0.001
    
    // Sort orders: buy = descending (highest first), sell = ascending (lowest first)
    const sorted = [...orders].sort((a, b) => 
      side === 'buy' ? b.price - a.price : a.price - b.price
    );
    
    const repairedOrders: any[] = [];
    let lastPrice = midPrice;
    
    for (const order of sorted) {
      const gap = Math.abs(order.price - lastPrice) / lastPrice;
      
      if (gap > maxGapPercent) {
        // Insert filler orders to close the gap
        const steps = Math.ceil(gap / maxGapPercent);
        const stepSize = (order.price - lastPrice) / steps;
        
        for (let i = 1; i < steps; i++) {
          const fillerPrice = roundToTick(lastPrice + stepSize * i, tickSize);
          
          // Random filler order size $25-$50
          const fillerUsd = 25 + Math.random() * 25;
          const fillerAmount = fillerUsd / fillerPrice;
          
          // Pick random bot ID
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
  
  /**
   * Filter orders to within a specified percentage range from mid price
   */
  static filterToRange(orders: any[], midPrice: number, rangePercent: number): any[] {
    const minPrice = midPrice * (1 - rangePercent);
    const maxPrice = midPrice * (1 + rangePercent);
    
    return orders.filter(o => o.price >= minPrice && o.price <= maxPrice);
  }
  
  /**
   * Add psychological support and resistance levels
   */
  static addSupportResistanceLevels(
    buyOrders: any[],
    sellOrders: any[],
    currentPrice: number,
    tickSize: number
  ): void {
    // Find round number levels near current price
    const levels = [
      Math.floor(currentPrice * 0.95 / 0.1) * 0.1, // -5% rounded
      Math.floor(currentPrice * 0.97 / 0.1) * 0.1, // -3% rounded
      Math.ceil(currentPrice * 1.03 / 0.1) * 0.1,  // +3% rounded
      Math.ceil(currentPrice * 1.05 / 0.1) * 0.1,  // +5% rounded
    ];
    
    // Add large orders at these levels (support/resistance)
    for (const level of levels) {
      if (level < currentPrice) {
        // Support level - large buy order
        const orderSize = SPREAD_CONFIG.WHALE_ORDER_USD * (0.5 + Math.random() * 1);
        buyOrders.push({
          user_id: VIRTUAL_BOT_IDS[0], // Whale
          side: 'buy',
          order_type: 'limit',
          price: roundToTick(level, tickSize),
          amount: orderSize / level,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      } else {
        // Resistance level - large sell order
        const orderSize = SPREAD_CONFIG.WHALE_ORDER_USD * (0.5 + Math.random() * 1);
        sellOrders.push({
          user_id: VIRTUAL_BOT_IDS[0], // Whale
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
   * Max 0.005% price change per trade for super-smooth candles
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
    const baseTradeCount = 6 + Math.floor(Math.random() * 6);
    const volatilityBonus = Math.floor(volatility * 30);
    const tradeCount = Math.min(baseTradeCount + volatilityBonus, 15);
    
    let currentPrice = lastPrice;
    
    // ULTRA-MICRO step: max 0.005% per trade (was 0.01%)
    const MAX_STEP_PERCENT = 0.00005; // 0.005% max per trade
    const rawStep = (targetPrice - lastPrice) / (tradeCount + 1);
    const maxStep = lastPrice * MAX_STEP_PERCENT;
    
    // Clamp step to ultra-micro level
    const priceStep = Math.sign(rawStep) * Math.min(Math.abs(rawStep), maxStep);
    
    for (let i = 0; i < tradeCount; i++) {
      // Select buyer and seller from active bots
      const buyerCandidates = activeBots.filter(b => b.preferredSide !== 'sell');
      const sellerCandidates = activeBots.filter(b => b.preferredSide !== 'buy');
      
      if (buyerCandidates.length === 0 || sellerCandidates.length === 0) continue;
      
      const buyer = buyerCandidates[Math.floor(Math.random() * buyerCandidates.length)];
      let seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
      
      // Ensure buyer and seller are different
      while (seller.id === buyer.id && sellerCandidates.length > 1) {
        seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
      }
      
      if (seller.id === buyer.id) continue;
      
      // Ultra-micro step with minimal noise
      const microNoise = HumanOrderSizer.gaussianRandom(0, Math.abs(priceStep) * 0.1); // Reduced noise
      currentPrice += priceStep + microNoise;
      
      // Smaller trade sizes for more frequent, gentler trades
      const buyerSize = HumanOrderSizer.generateOrderSize(buyer, 'normal') * 0.3; // Smaller trades
      const sellerSize = HumanOrderSizer.generateOrderSize(seller, 'normal') * 0.3;
      const tradeUsd = Math.min(buyerSize, sellerSize) * (0.15 + Math.random() * 0.35);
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
      const priceIncrease = 0.0005 + Math.random() * 0.001;
      const tradePrice = currentPrice * (1 + priceIncrease * (i + 1));
      
      const buyer = buyerBots[i % buyerBots.length];
      const seller = sellerBots[i % sellerBots.length];
      
      if (buyer.id === seller.id) continue;
      
      const baseUsd = HumanOrderSizer.generateOrderSize(buyer, 'volatile') * 0.5;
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

// ============== MEAN REVERSION GUARD (NEW) ==============
// Prevents oversized moves by applying counter-pressure
class MeanReversionGuard {
  /**
   * Calculate pressure to apply when price deviates too far from recent average
   * This prevents unrealistic pumps/dumps by making bots counter-trade
   */
  static calculateMeanReversionPressure(
    currentPrice: number,
    recentAvgPrice: number
  ): { buyPressure: number; sellPressure: number; shouldCounter: boolean } {
    if (recentAvgPrice <= 0) {
      return { buyPressure: 1, sellPressure: 1, shouldCounter: false };
    }
    
    const deviation = (currentPrice - recentAvgPrice) / recentAvgPrice;
    
    // If price is more than 3% above recent average, increase sell pressure
    if (deviation > 0.03) {
      const pressure = Math.min(2.5, 1 + (deviation - 0.03) * 20);
      return { 
        buyPressure: 1 / pressure, 
        sellPressure: pressure, 
        shouldCounter: true 
      };
    }
    
    // If price is more than 3% below recent average, increase buy pressure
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
   * ULTRA-MICRO: Max move per tick: 0.01% (10x tighter than before)
   * For $14 token: max $0.0014 per tick = smooth sub-cent candles
   */
  static clampPriceMove(
    currentPrice: number,
    targetPrice: number,
    maxMovePercent: number = 0.0001 // 0.01% max move per tick (ULTRA-MICRO)
  ): number {
    const maxMove = currentPrice * maxMovePercent;
    const actualMove = targetPrice - currentPrice;
    
    if (Math.abs(actualMove) > maxMove) {
      return currentPrice + (actualMove > 0 ? maxMove : -maxMove);
    }
    
    return targetPrice;
  }
  
  /**
   * Get the recent average price from history
   */
  static getRecentAvgPrice(priceHistory: number[], lookback: number = 20): number {
    if (!priceHistory || priceHistory.length === 0) return 0;
    
    const recent = priceHistory.slice(-lookback);
    return recent.reduce((sum, p) => sum + p, 0) / recent.length;
  }
}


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
    const duration = 30 + Math.floor(Math.random() * 70);
    const targetMove = this.getPatternTargetMove(pattern);
    
    return {
      currentPattern: pattern,
      patternProgress: 0,
      patternDuration: duration,
      patternStartPrice: currentPrice,
      patternTargetPrice: currentPrice * (1 + targetMove),
      priceHistory: [currentPrice],
    };
  }

  // ULTRA-MICRO PATTERN MOVES (KuCoin-level: max 0.05% per pattern)
  // Prevents big candles by keeping pattern moves microscopic
  static getPatternTargetMove(pattern: TAPattern): number {
    const randomizer = 0.8 + Math.random() * 0.4;
    
    switch (pattern) {
      // Micro moves: 0.01-0.03% (was 0.1-0.3%)
      case 'ascending_triangle': return (0.0001 + Math.random() * 0.0002) * randomizer;
      case 'descending_triangle': return -(0.0001 + Math.random() * 0.0002) * randomizer;
      case 'symmetrical_triangle': return (Math.random() > 0.5 ? 1 : -1) * (0.0001 + Math.random() * 0.00015) * randomizer;
      
      // Micro moves: 0.02-0.05% (was 0.2-0.5%)
      case 'double_bottom': return (0.0002 + Math.random() * 0.0003) * randomizer;
      case 'double_top': return -(0.0002 + Math.random() * 0.0003) * randomizer;
      case 'head_and_shoulders': return -(0.0002 + Math.random() * 0.0003) * randomizer;
      
      // Micro moves: 0.01-0.02% (was 0.1-0.2%)
      case 'bull_flag': return (0.0001 + Math.random() * 0.0001) * randomizer;
      case 'bear_flag': return -(0.0001 + Math.random() * 0.0001) * randomizer;
      
      // Micro moves: ±0.01% (was ±0.1%)
      case 'channel': return (Math.random() - 0.5) * 0.0001 * randomizer;
      // Micro moves: ±0.005% (was ±0.05%)
      case 'consolidation': return (Math.random() - 0.5) * 0.00005 * randomizer;
      
      // Micro moves: 0.02-0.04% (was 0.2-0.4%)
      case 'breakout_up': return (0.0002 + Math.random() * 0.0002) * randomizer;
      case 'breakout_down': return -(0.0002 + Math.random() * 0.0002) * randomizer;
      
      // Micro moves: 0.01-0.025% (was 0.1-0.25%)
      case 'accumulation': return (0.0001 + Math.random() * 0.00015) * randomizer;
      case 'distribution': return -(0.0001 + Math.random() * 0.00015) * randomizer;
      
      default: return 0;
    }
  }

  static calculatePatternPrice(state: PatternState, noise: number): number {
    const progress = state.patternProgress / 100;
    const { currentPattern, patternStartPrice, patternTargetPrice } = state;
    const totalMove = patternTargetPrice - patternStartPrice;
    
    let patternPrice: number;
    
    // MICRO-STEP pattern calculation - all oscillations reduced 10x
    switch (currentPattern) {
      case 'ascending_triangle':
      case 'bull_flag':
      case 'accumulation':
      case 'breakout_up': {
        const eased = progress < 0.7 
          ? progress * 0.3 + Math.sin(progress * Math.PI * 4) * 0.002 // Was 0.02
          : 0.3 + (progress - 0.7) / 0.3 * 0.7;
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      case 'descending_triangle':
      case 'bear_flag':
      case 'distribution':
      case 'breakout_down': {
        const eased = progress < 0.7
          ? progress * 0.3 + Math.sin(progress * Math.PI * 4) * 0.002 // Was 0.02
          : 0.3 + (progress - 0.7) / 0.3 * 0.7;
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      // MICRO double_bottom: 0.5% swing reduced to 0.05%
      case 'double_bottom': {
        if (progress < 0.3) patternPrice = patternStartPrice * (1 - 0.005 * (progress / 0.3)); // Was 0.05
        else if (progress < 0.5) patternPrice = patternStartPrice * (0.995 + 0.003 * ((progress - 0.3) / 0.2)); // Was 0.95 + 0.03
        else if (progress < 0.7) patternPrice = patternStartPrice * (0.998 - 0.003 * ((progress - 0.5) / 0.2)); // Was 0.98 - 0.03
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.7) / 0.3);
        break;
      }
      
      // MICRO double_top: 0.5% swing reduced to 0.05%
      case 'double_top': {
        if (progress < 0.3) patternPrice = patternStartPrice * (1 + 0.005 * (progress / 0.3)); // Was 0.05
        else if (progress < 0.5) patternPrice = patternStartPrice * (1.005 - 0.003 * ((progress - 0.3) / 0.2)); // Was 1.05 - 0.03
        else if (progress < 0.7) patternPrice = patternStartPrice * (1.002 + 0.003 * ((progress - 0.5) / 0.2)); // Was 1.02 + 0.03
        else patternPrice = patternStartPrice + totalMove * ((progress - 0.7) / 0.3);
        break;
      }
      
      case 'channel':
      case 'consolidation':
      case 'symmetrical_triangle':
      default: {
        const oscillation = Math.sin(progress * Math.PI * 6) * 0.0015 * (1 - progress * 0.5); // Was 0.015
        patternPrice = patternStartPrice * (1 + oscillation) + totalMove * progress;
        break;
      }
    }
    
    // MICRO noise: 0.02% max (was 0.2%)
    const noiseAmount = patternPrice * noise * 0.0002;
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

      // Pattern management
      if (!marketState.patternState || marketState.patternState.patternProgress >= 100) {
        marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, marketState.trend);
        console.log(`[Human-Like MM] ${token.symbol}: New pattern=${marketState.patternState.currentPattern}`);
      }

      const noise = gaussianRandom();
      let patternPrice = TAPatternEngine.calculatePatternPrice(marketState.patternState, noise);
      marketState.patternState = TAPatternEngine.updatePatternState(marketState.patternState, patternPrice);

      // CLAMP pattern price to prevent big jumps
      patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, 0.0001); // Max 0.01% per tick
      
      // Update market state with ULTRA-MICRO volatility controls
      const priceChange = (patternPrice - anchorPrice) / anchorPrice;
      marketState.sentiment = clamp(marketState.sentiment * 0.95 + priceChange * 3, -1, 1);
      marketState.trend = clamp(marketState.trend * 0.97 + priceChange * 1.5, -1, 1);
      // Ultra-micro volatility cap: max 0.1% (was 0.3%)
      marketState.volatility = clamp(0.0005 + Math.abs(priceChange) * 0.2, 0.0002, 0.001);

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
          
          // Add sell walls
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

      // Generate human-like trades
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
        
        // SAVE BOT TRADES to trades table for visibility
        const tradesToInsert = allTrades.map(trade => ({
          token_id: token.id,
          buyer_id: trade.buyer_id,
          seller_id: trade.seller_id,
          price: trade.price,
          amount: trade.amount,
          total: trade.total,
        }));
        
        // Insert trades in batches
        if (tradesToInsert.length > 0) {
          await supabase.from('trades').insert(tradesToInsert);
          console.log(`[Human-Like MM] ${token.symbol}: Saved ${tradesToInsert.length} bot trades`);
        }
        
        // Calculate total trade volume for pool tracking
        const totalBuyVolume = allTrades.reduce((sum, t) => sum + t.total, 0);
        const totalSellVolume = allTrades.reduce((sum, t) => sum + t.total, 0);
        
        // Update bot pool stats if exists (track bot activity)
        const { data: poolData } = await supabase
          .from('bot_pools')
          .select('id, usdt_balance, token_balance')
          .eq('token_id', token.id)
          .maybeSingle();
        
        if (poolData) {
          // Calculate net token/USDT flow from bot trades
          const netTokenChange = allTrades.reduce((sum, t) => {
            // If bot is buyer, tokens increase; if seller, tokens decrease
            const isBotBuyer = VIRTUAL_BOT_IDS.includes(t.buyer_id);
            const isBotSeller = VIRTUAL_BOT_IDS.includes(t.seller_id);
            if (isBotBuyer && !isBotSeller) return sum + t.amount; // Bot bought
            if (!isBotBuyer && isBotSeller) return sum - t.amount; // Bot sold
            return sum; // Bot to bot, no net change
          }, 0);
          
          const netUsdtChange = allTrades.reduce((sum, t) => {
            const isBotBuyer = VIRTUAL_BOT_IDS.includes(t.buyer_id);
            const isBotSeller = VIRTUAL_BOT_IDS.includes(t.seller_id);
            if (isBotBuyer && !isBotSeller) return sum - t.total; // Bot spent USDT
            if (!isBotBuyer && isBotSeller) return sum + t.total; // Bot received USDT
            return sum;
          }, 0);
          
          // Update pool balances (only if there's real change with users)
          if (netTokenChange !== 0 || netUsdtChange !== 0) {
            await supabase
              .from('bot_pools')
              .update({
                token_balance: Math.max(0, (poolData.token_balance || 0) + netTokenChange),
                usdt_balance: Math.max(0, (poolData.usdt_balance || 0) + netUsdtChange),
                updated_at: new Date().toISOString(),
              })
              .eq('id', poolData.id);
          }
        }
        
        await supabase
          .from('tokens')
          .update({
            current_price: lastTradePrice,
            market_price: lastTradePrice,
            volume_24h: (parseFloat(String(token.volume_24h || 0)) + totalBuyVolume),
            algorithm_config: {
              ...tokenConfig,
              market_state: marketState,
              last_updated: new Date().toISOString(),
            },
          })
          .eq('id', token.id);

        totalTrades += allTrades.length;
      } else {
        // Just save state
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
        activeBots: activeBots.length,
        pattern: marketState.patternState?.currentPattern,
        newPrice: patternPrice,
      });
    }

    return new Response(JSON.stringify({ 
      success: true, 
      totalOrders, 
      totalTrades,
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Human-Like MM] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
