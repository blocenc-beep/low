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

// ============== POOL-VALIDATED BOT PERSONALITIES ==============
interface BotPersonality {
  id: string;
  name: string;
  minOrderPercent: number;
  maxOrderPercent: number;
  avgOrderPercent: number;
  tradingStyle: 'aggressive' | 'conservative' | 'neutral';
  preferredSide: 'buy' | 'sell' | 'both';
  activityLevel: number;
  holdDuration: 'short' | 'medium' | 'long';
  reactionSpeed: 'fast' | 'normal' | 'slow';
  riskTolerance: number;
}

const BOT_PERSONALITIES: BotPersonality[] = [
  {
    id: VIRTUAL_BOT_IDS[0],
    name: 'Whale',
    minOrderPercent: 5,
    maxOrderPercent: 15,
    avgOrderPercent: 8,
    tradingStyle: 'conservative',
    preferredSide: 'both',
    activityLevel: 0.3,
    holdDuration: 'long',
    reactionSpeed: 'slow',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[1],
    name: 'Day Trader',
    minOrderPercent: 2,
    maxOrderPercent: 6,
    avgOrderPercent: 4,
    tradingStyle: 'aggressive',
    preferredSide: 'both',
    activityLevel: 0.7,
    holdDuration: 'short',
    reactionSpeed: 'fast',
    riskTolerance: 0.7,
  },
  {
    id: VIRTUAL_BOT_IDS[2],
    name: 'Scalper',
    minOrderPercent: 1,
    maxOrderPercent: 4,
    avgOrderPercent: 2,
    tradingStyle: 'aggressive',
    preferredSide: 'both',
    activityLevel: 0.9,
    holdDuration: 'short',
    reactionSpeed: 'fast',
    riskTolerance: 0.5,
  },
  {
    id: VIRTUAL_BOT_IDS[3],
    name: 'Swing Trader',
    minOrderPercent: 3,
    maxOrderPercent: 10,
    avgOrderPercent: 5,
    tradingStyle: 'neutral',
    preferredSide: 'both',
    activityLevel: 0.4,
    holdDuration: 'long',
    reactionSpeed: 'normal',
    riskTolerance: 0.4,
  },
  {
    id: VIRTUAL_BOT_IDS[4],
    name: 'FOMO Buyer',
    minOrderPercent: 2,
    maxOrderPercent: 8,
    avgOrderPercent: 4,
    tradingStyle: 'aggressive',
    preferredSide: 'buy',
    activityLevel: 0.6,
    holdDuration: 'short',
    reactionSpeed: 'fast',
    riskTolerance: 0.8,
  },
  {
    id: VIRTUAL_BOT_IDS[5],
    name: 'Value Hunter',
    minOrderPercent: 3,
    maxOrderPercent: 10,
    avgOrderPercent: 5,
    tradingStyle: 'conservative',
    preferredSide: 'buy',
    activityLevel: 0.4,
    holdDuration: 'medium',
    reactionSpeed: 'slow',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[6],
    name: 'Profit Taker',
    minOrderPercent: 2,
    maxOrderPercent: 8,
    avgOrderPercent: 4,
    tradingStyle: 'conservative',
    preferredSide: 'sell',
    activityLevel: 0.5,
    holdDuration: 'medium',
    reactionSpeed: 'normal',
    riskTolerance: 0.4,
  },
  {
    id: VIRTUAL_BOT_IDS[7],
    name: 'Accumulator',
    minOrderPercent: 2,
    maxOrderPercent: 6,
    avgOrderPercent: 3,
    tradingStyle: 'neutral',
    preferredSide: 'buy',
    activityLevel: 0.5,
    holdDuration: 'long',
    reactionSpeed: 'normal',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[8],
    name: 'Distributor',
    minOrderPercent: 2,
    maxOrderPercent: 6,
    avgOrderPercent: 3,
    tradingStyle: 'neutral',
    preferredSide: 'sell',
    activityLevel: 0.5,
    holdDuration: 'long',
    reactionSpeed: 'normal',
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[9],
    name: 'Random Retail',
    minOrderPercent: 1,
    maxOrderPercent: 4,
    avgOrderPercent: 2,
    tradingStyle: 'neutral',
    preferredSide: 'both',
    activityLevel: 0.6,
    holdDuration: 'medium',
    reactionSpeed: 'normal',
    riskTolerance: 0.6,
  },
];

// ============== STRICT POOL-VALIDATED ORDER SIZING ==============
// CRITICAL: All orders MUST be validated against REAL pool balance
const SPREAD_CONFIG = {
  TIGHT_SPREAD_ENABLED: true,
  HALF_SPREAD_PERCENT: 0.001,
  TOTAL_SPREAD_PERCENT: 0.002,
  PRICE_DRIFT_THRESHOLD: 0.002,
  MAX_GAP_PERCENT: 0.001, // 0.1% max gap between orders (dense ladder)
  // Default tick size; actual tick is chosen dynamically per token price
  TICK_SIZE: 0.01,
  LEVELS_PER_SIDE: 15, // More levels for denser book
  LEVEL_INCREMENT_PERCENT: 0.0001, // 0.01% between each level
  
  // LOWERED MINIMUM ORDER SIZE - Denser orderbook
  MIN_ORDER_USD: 50, // Was 200, now 50 for more orders
  MAX_ORDER_PERCENT_OF_POOL: 0.10, // Max 10% of pool per order (smaller chunks)
  VOLATILITY_WINDOW_MS: 60_000,
  SAFETY_SPREAD_LIMIT: 0.02,
};

// Utility functions
function roundToTick(value: number, tickSize: number): number {
  return Math.round(value / tickSize) * tickSize;
}

function getTickSize(price: number): number {
  if (price <= 0) return SPREAD_CONFIG.TICK_SIZE;
  if (price < 0.1) return 0.0001;
  if (price < 1) return 0.001;
  if (price < 10) return 0.005;
  if (price < 100) return 0.01;
  if (price < 1000) return 0.1;
  if (price < 10000) return 1;
  return 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function gaussianRandom(mean = 0, stdDev = 1): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z0 * stdDev + mean;
}

// ============== STRICT POOL-VALIDATED ORDER SIZER ==============
class PoolValidatedOrderSizer {
  static readonly ROUND_NUMBERS = [50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000];
  
  /**
   * CRITICAL: Generate order size that is STRICTLY validated against pool
   * Returns 0 if pool doesn't have enough funds
   */
  static generateOrderSize(
    personality: BotPersonality, 
    poolUsdtBalance: number,
    poolTokenValue: number,
    side: 'buy' | 'sell',
    currentPrice: number,
    marketCondition: 'normal' | 'volatile' | 'calm'
  ): { usdSize: number; tokenAmount: number; isValid: boolean } {
    // STRICT VALIDATION: Check if pool has funds
    const availableFunds = side === 'buy' ? poolUsdtBalance : poolTokenValue;
    
    // If pool doesn't have minimum required funds, reject
    if (availableFunds < SPREAD_CONFIG.MIN_ORDER_USD) {
      console.log(`[Pool Sizer] REJECTED: ${side} order - pool only has $${availableFunds.toFixed(2)}, need $${SPREAD_CONFIG.MIN_ORDER_USD}`);
      return { usdSize: 0, tokenAmount: 0, isValid: false };
    }
    
    const { minOrderPercent, maxOrderPercent, avgOrderPercent, tradingStyle, riskTolerance } = personality;
    
    // Market condition adjustment
    let volatilityMultiplier = 1;
    if (marketCondition === 'volatile') {
      volatilityMultiplier = tradingStyle === 'aggressive' ? 1.2 : 0.7;
    } else if (marketCondition === 'calm') {
      volatilityMultiplier = tradingStyle === 'conservative' ? 1.1 : 0.9;
    }
    
    // Calculate percentage of available funds
    const basePercent = avgOrderPercent / 100;
    const minPercent = minOrderPercent / 100;
    const maxPercent = Math.min(maxOrderPercent / 100, SPREAD_CONFIG.MAX_ORDER_PERCENT_OF_POOL);
    
    // Use distribution for natural variance
    const logMean = Math.log(basePercent * availableFunds);
    const logStd = 0.3 + riskTolerance * 0.2;
    let rawSize = Math.exp(gaussianRandom(logMean, logStd)) * volatilityMultiplier;
    
    // Clamp to personality limits
    const minSize = Math.max(SPREAD_CONFIG.MIN_ORDER_USD, availableFunds * minPercent);
    const maxSize = Math.min(availableFunds * maxPercent, availableFunds * 0.4); // Never more than 40% of pool in one order
    let usdSize = clamp(rawSize, minSize, maxSize);
    
    // STRICT: Ensure we don't exceed available funds
    usdSize = Math.min(usdSize, availableFunds * 0.95); // Leave 5% buffer
    
    // Round to psychological number
    if (Math.random() < 0.6) {
      usdSize = this.roundToPsychological(usdSize);
    }
    
    // Final validation
    if (usdSize < SPREAD_CONFIG.MIN_ORDER_USD) {
      return { usdSize: 0, tokenAmount: 0, isValid: false };
    }
    
    const tokenAmount = usdSize / currentPrice;
    
    return { usdSize, tokenAmount, isValid: true };
  }
  
  static roundToPsychological(value: number): number {
    const nearest = this.ROUND_NUMBERS.reduce((prev, curr) => 
      Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
    );
    
    if (Math.random() < 0.5 && nearest <= value * 1.5 && nearest >= value * 0.7) {
      return nearest;
    }
    
    if (value >= 500) {
      return Math.round(value / 100) * 100;
    }
    return Math.round(value / 50) * 50;
  }
}

// ============== BALANCED TRADING BEHAVIOR ==============
class BalancedTradingBehavior {
  /**
   * Select active bots and ENSURE balanced buy/sell distribution
   */
  static selectActiveBots(
    priceChange: number,
    volatility: number,
    hour: number
  ): BotPersonality[] {
    const activeBots: BotPersonality[] = [];
    
    const isVolatile = volatility > 0.03;
    const isPeakHour = (hour >= 9 && hour <= 11) || (hour >= 14 && hour <= 16);
    
    for (const bot of BOT_PERSONALITIES) {
      let activationChance = bot.activityLevel;
      
      if (hour >= 22 || hour <= 6) {
        activationChance *= 0.4;
      } else if (isPeakHour) {
        activationChance *= 1.3;
      }
      
      if (isVolatile) {
        if (bot.tradingStyle === 'aggressive') activationChance *= 1.3;
        if (bot.tradingStyle === 'conservative') activationChance *= 0.6;
      }
      
      activationChance *= 0.8 + Math.random() * 0.4;
      
      if (Math.random() < activationChance) {
        activeBots.push(bot);
      }
    }
    
    // Ensure at least 3 bots for liquidity
    if (activeBots.length < 3) {
      const inactiveBots = BOT_PERSONALITIES.filter(b => !activeBots.includes(b));
      const shuffled = inactiveBots.sort(() => Math.random() - 0.5);
      activeBots.push(...shuffled.slice(0, 3 - activeBots.length));
    }
    
    return activeBots.slice(0, 6);
  }
  
  /**
   * BALANCED order side - prevent all-buy or all-sell
   * Returns both a side for order AND ensures the order book stays balanced
   */
  static determineBalancedOrderSide(
    bot: BotPersonality,
    sentiment: number,
    currentBuyCount: number,
    currentSellCount: number
  ): 'buy' | 'sell' {
    // Force balance if one side is too heavy
    const totalOrders = currentBuyCount + currentSellCount;
    if (totalOrders > 0) {
      const buyRatio = currentBuyCount / totalOrders;
      
      // If buys are > 65%, force a sell
      if (buyRatio > 0.65 && Math.random() < 0.7) {
        return 'sell';
      }
      // If sells are > 65%, force a buy
      if (buyRatio < 0.35 && Math.random() < 0.7) {
        return 'buy';
      }
    }
    
    // Natural preference based on personality
    if (bot.preferredSide === 'buy') {
      return Math.random() < 0.65 ? 'buy' : 'sell';
    }
    if (bot.preferredSide === 'sell') {
      return Math.random() < 0.65 ? 'sell' : 'buy';
    }
    
    // Neutral bots follow sentiment with noise
    const buyProbability = 0.5 + sentiment * 0.15 + (Math.random() - 0.5) * 0.2;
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
      offset *= 0.6;
    } else if (bot.tradingStyle === 'conservative') {
      offset *= 1.3;
    }
    
    offset += currentPrice * (Math.random() - 0.5) * 0.0003;
    
    return side === 'buy' ? -offset : offset;
  }
}

// ============== POOL-VALIDATED ORDER BOOK ==============
class PoolValidatedOrderBook {
  /**
   * Build order book with STRICT pool validation
   * No order exceeds what the pool actually has
   */
  static build(
    currentPrice: number,
    sentiment: number,
    volatility: number,
    activeBots: BotPersonality[],
    poolUsdtBalance: number,
    poolTokenValue: number
  ): { buyOrders: any[]; sellOrders: any[] } {
    const buyOrders: any[] = [];
    const sellOrders: any[] = [];
    
    // Track cumulative usage to never exceed pool
    let cumulativeBuyUsed = 0;
    let cumulativeSellUsed = 0;
    
    const tickSize = getTickSize(currentPrice);
    const spread = currentPrice * SPREAD_CONFIG.TOTAL_SPREAD_PERCENT;
    const bestBid = roundToTick(currentPrice - spread / 2, tickSize);
    const bestAsk = roundToTick(currentPrice + spread / 2, tickSize);
    
    const marketCondition: 'normal' | 'volatile' | 'calm' = 
      volatility > 0.03 ? 'volatile' : volatility < 0.01 ? 'calm' : 'normal';
    
    // Track order counts for balance
    let buyCount = 0;
    let sellCount = 0;
    
    for (const bot of activeBots) {
      const orderCount = bot.tradingStyle === 'aggressive' ? 
        Math.floor(1 + Math.random() * 2) : 
        Math.floor(1 + Math.random() * 1.5);
      
      for (let i = 0; i < orderCount; i++) {
        // Get balanced side
        const side = BalancedTradingBehavior.determineBalancedOrderSide(
          bot, sentiment, buyCount, sellCount
        );
        
        // Calculate remaining pool for this side
        const remainingBuyPool = poolUsdtBalance - cumulativeBuyUsed;
        const remainingSellPool = poolTokenValue - cumulativeSellUsed;
        
        const availableForOrder = side === 'buy' ? remainingBuyPool : remainingSellPool;
        
        // Skip if not enough remaining
        if (availableForOrder < SPREAD_CONFIG.MIN_ORDER_USD) {
          continue;
        }
        
        // Generate VALIDATED order size
        const orderResult = PoolValidatedOrderSizer.generateOrderSize(
          bot, 
          side === 'buy' ? remainingBuyPool : poolUsdtBalance,
          side === 'sell' ? remainingSellPool : poolTokenValue,
          side,
          currentPrice,
          marketCondition
        );
        
        if (!orderResult.isValid || orderResult.usdSize < SPREAD_CONFIG.MIN_ORDER_USD) {
          continue;
        }
        
        // ============== MARKET-CROSSING ORDERS FOR TRADES ==============
        // Aggressive bots place orders that cross the spread to execute trades
        const isAggressive = bot.tradingStyle === 'aggressive' || bot.name === 'FOMO Buyer' || bot.name === 'Scalper';
        const shouldCrossMarket = isAggressive && Math.random() < 0.5; // 50% chance for aggressive bots
        
        let finalPrice: number;
        
        if (shouldCrossMarket) {
          // MARKET-CROSSING: Buy at ask, Sell at bid to guarantee execution
          if (side === 'buy') {
            // Buy slightly above current price to match with sells
            const crossOffset = currentPrice * (0.0005 + Math.random() * 0.0015); // 0.05-0.20% above
            finalPrice = roundToTick(currentPrice + crossOffset, tickSize);
          } else {
            // Sell slightly below current price to match with buys
            const crossOffset = currentPrice * (0.0005 + Math.random() * 0.0015); // 0.05-0.20% below
            finalPrice = roundToTick(currentPrice - crossOffset, tickSize);
          }
          console.log(`[MM] ${bot.name} placing MARKET-CROSSING ${side} at $${finalPrice.toFixed(4)}`);
        } else {
          // Regular limit order with spread
          const priceOffset = BalancedTradingBehavior.calculatePriceOffset(bot, side, currentPrice, spread);
          const basePrice = side === 'buy' ? bestBid : bestAsk;
          const orderPrice = roundToTick(basePrice + priceOffset, tickSize);
          
          // Add depth for some orders
          const depthMultiplier = 1 + Math.random() * bot.riskTolerance;
          finalPrice = side === 'buy' ?
            roundToTick(orderPrice - spread * i * depthMultiplier * 0.5, tickSize) :
            roundToTick(orderPrice + spread * i * depthMultiplier * 0.5, tickSize);
        }
        
        const order = {
          user_id: bot.id,
          side,
          order_type: shouldCrossMarket ? 'market' : 'limit',
          price: finalPrice,
          amount: orderResult.tokenAmount,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        };
        
        if (side === 'buy') {
          buyOrders.push(order);
          cumulativeBuyUsed += orderResult.usdSize;
          buyCount++;
        } else {
          sellOrders.push(order);
          cumulativeSellUsed += orderResult.usdSize;
          sellCount++;
        }
      }
    }

    // ============== DENSE LADDER WITHIN ±1% (matches UI filter) ==============
    // The UI shows only ±1% around market price. If we don't intentionally place levels
    // inside that band, users will see large gaps like 10.91 -> 10.82.
    const maxVisibleRangePercent = 0.01;
    const stepPercent = Math.max(tickSize / currentPrice, 0.0005); // at least ~0.05%
    const maxLevelsByRange = Math.floor(maxVisibleRangePercent / stepPercent);
    const targetLevels = clamp(
      Math.min(SPREAD_CONFIG.LEVELS_PER_SIDE, maxLevelsByRange),
      8,
      20
    );

    const buyPriceSet = new Set<number>(buyOrders.map(o => o.price));
    const sellPriceSet = new Set<number>(sellOrders.map(o => o.price));

    const pickLadderUsd = (remaining: number) => {
      if (remaining < SPREAD_CONFIG.MIN_ORDER_USD) return 0;
      const raw = SPREAD_CONFIG.MIN_ORDER_USD * (0.9 + Math.random() * 2.2); // ~45-155 when min=50
      const capped = Math.min(raw, remaining * 0.06);
      return capped >= SPREAD_CONFIG.MIN_ORDER_USD ? capped : 0;
    };

    const pickBotId = () => {
      const b = activeBots[Math.floor(Math.random() * activeBots.length)];
      return b?.id || VIRTUAL_BOT_IDS[9];
    };

    for (let lvl = 1; lvl <= targetLevels; lvl++) {
      // Buy ladder
      const buyPrice = roundToTick(currentPrice * (1 - stepPercent * lvl), tickSize);
      if (buyPrice > 0 && buyPrice >= currentPrice * (1 - maxVisibleRangePercent) && !buyPriceSet.has(buyPrice)) {
        const remainingBuy = poolUsdtBalance - cumulativeBuyUsed;
        const usdSize = pickLadderUsd(remainingBuy);
        if (usdSize > 0) {
          buyOrders.push({
            user_id: pickBotId(),
            side: 'buy',
            order_type: 'limit',
            price: buyPrice,
            amount: usdSize / buyPrice,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
          cumulativeBuyUsed += usdSize;
          buyPriceSet.add(buyPrice);
        }
      }

      // Sell ladder
      const sellPrice = roundToTick(currentPrice * (1 + stepPercent * lvl), tickSize);
      if (sellPrice > 0 && sellPrice <= currentPrice * (1 + maxVisibleRangePercent) && !sellPriceSet.has(sellPrice)) {
        const remainingSell = poolTokenValue - cumulativeSellUsed;
        const usdSize = pickLadderUsd(remainingSell);
        if (usdSize > 0) {
          sellOrders.push({
            user_id: pickBotId(),
            side: 'sell',
            order_type: 'limit',
            price: sellPrice,
            amount: usdSize / sellPrice,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
          cumulativeSellUsed += usdSize;
          sellPriceSet.add(sellPrice);
        }
      }
    }

    // ============== GUARANTEE AT LEAST ONE MATCHABLE PAIR ==============
    // To keep the chart alive, place one small crossing pair near the mid.
    // (Engine fills at sell price; we ensure buy >= sell)
    const remainingBuy = poolUsdtBalance - cumulativeBuyUsed;
    const remainingSell = poolTokenValue - cumulativeSellUsed;
    if (remainingBuy >= SPREAD_CONFIG.MIN_ORDER_USD && remainingSell >= SPREAD_CONFIG.MIN_ORDER_USD) {
      const buyP = roundToTick(currentPrice * (1 + stepPercent), tickSize);
      const sellP = roundToTick(currentPrice * (1 - stepPercent), tickSize);

      // Only add if not already present
      if (!buyPriceSet.has(buyP)) {
        const usdSize = SPREAD_CONFIG.MIN_ORDER_USD;
        buyOrders.push({
          user_id: VIRTUAL_BOT_IDS[1],
          side: 'buy',
          order_type: 'limit',
          price: buyP,
          amount: usdSize / buyP,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
        cumulativeBuyUsed += usdSize;
        buyPriceSet.add(buyP);
      }

      if (!sellPriceSet.has(sellP)) {
        const usdSize = SPREAD_CONFIG.MIN_ORDER_USD;
        sellOrders.push({
          user_id: VIRTUAL_BOT_IDS[2],
          side: 'sell',
          order_type: 'limit',
          price: sellP,
          amount: usdSize / sellP,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
        cumulativeSellUsed += usdSize;
        sellPriceSet.add(sellP);
      }
    }
    
    // Add support/resistance levels if we have remaining pool
    if (poolUsdtBalance - cumulativeBuyUsed >= SPREAD_CONFIG.MIN_ORDER_USD) {
      this.addSupportLevel(buyOrders, currentPrice, tickSize, poolUsdtBalance - cumulativeBuyUsed);
    }
    if (poolTokenValue - cumulativeSellUsed >= SPREAD_CONFIG.MIN_ORDER_USD) {
      this.addResistanceLevel(sellOrders, currentPrice, tickSize, poolTokenValue - cumulativeSellUsed);
    }
    
    buyOrders.sort((a, b) => b.price - a.price);
    sellOrders.sort((a, b) => a.price - b.price);
    
    console.log(`[Order Book] Built ${buyOrders.length} buys ($${cumulativeBuyUsed.toFixed(0)}), ${sellOrders.length} sells ($${cumulativeSellUsed.toFixed(0)})`);
    
    return { buyOrders, sellOrders };
  }
  
  static addSupportLevel(buyOrders: any[], currentPrice: number, tickSize: number, remainingPool: number): void {
    const level = Math.floor(currentPrice * 0.97 / 0.1) * 0.1;
    if (level <= 0) return;
    
    const orderPercent = 0.05 + Math.random() * 0.08;
    const orderSize = Math.min(remainingPool * orderPercent, remainingPool * 0.3);
    
    if (orderSize >= SPREAD_CONFIG.MIN_ORDER_USD) {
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
    }
  }
  
  static addResistanceLevel(sellOrders: any[], currentPrice: number, tickSize: number, remainingPool: number): void {
    const level = Math.ceil(currentPrice * 1.03 / 0.1) * 0.1;
    
    const orderPercent = 0.05 + Math.random() * 0.08;
    const orderSize = Math.min(remainingPool * orderPercent, remainingPool * 0.3);
    
    if (orderSize >= SPREAD_CONFIG.MIN_ORDER_USD) {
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

// ============== POOL-VALIDATED TRADE GENERATOR ==============
class PoolValidatedTradeGenerator {
  static generateTrades(
    lastPrice: number,
    targetPrice: number,
    activeBots: BotPersonality[],
    sentiment: number,
    volatility: number,
    poolUsdtBalance: number,
    poolTokenValue: number
  ): any[] {
    const trades: any[] = [];
    
    // STRICT: Need minimum pool to generate trades
    if (poolUsdtBalance < SPREAD_CONFIG.MIN_ORDER_USD || poolTokenValue < SPREAD_CONFIG.MIN_ORDER_USD) {
      console.log(`[Trade Gen] Skipping - insufficient pool (USDT: $${poolUsdtBalance.toFixed(0)}, Token: $${poolTokenValue.toFixed(0)})`);
      return trades;
    }
    
    if (activeBots.length < 2) return trades;
    
    // Determine trade count
    const baseTradeCount = 1 + Math.floor(Math.random() * 2);
    const volatilityBonus = Math.floor(volatility * 15);
    const tradeCount = Math.min(baseTradeCount + volatilityBonus, 4);
    
    let currentPrice = lastPrice;
    const priceStep = (targetPrice - lastPrice) / (tradeCount + 1);
    const marketCondition: 'normal' | 'volatile' | 'calm' = 
      volatility > 0.03 ? 'volatile' : volatility < 0.01 ? 'calm' : 'normal';
    
    // Track usage
    let usedBuyPool = 0;
    let usedSellPool = 0;
    
    for (let i = 0; i < tradeCount; i++) {
      // Select buyer (prefers buy) and seller (prefers sell)
      const buyerCandidates = activeBots.filter(b => b.preferredSide !== 'sell');
      const sellerCandidates = activeBots.filter(b => b.preferredSide !== 'buy');
      
      if (buyerCandidates.length === 0 || sellerCandidates.length === 0) continue;
      
      const buyer = buyerCandidates[Math.floor(Math.random() * buyerCandidates.length)];
      let seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
      
      // Ensure different bots
      let attempts = 0;
      while (seller.id === buyer.id && attempts < 5) {
        seller = sellerCandidates[Math.floor(Math.random() * sellerCandidates.length)];
        attempts++;
      }
      if (seller.id === buyer.id) continue;
      
      // Calculate trade price
      currentPrice += priceStep + gaussianRandom(0, Math.abs(priceStep) * 0.2);
      if (currentPrice <= 0) currentPrice = lastPrice;
      
      // Check remaining pool
      const remainingBuyPool = poolUsdtBalance - usedBuyPool;
      const remainingSellPool = poolTokenValue - usedSellPool;
      
      if (remainingBuyPool < SPREAD_CONFIG.MIN_ORDER_USD || remainingSellPool < SPREAD_CONFIG.MIN_ORDER_USD) {
        break;
      }
      
      // Generate trade sizes from both sides
      const buyerResult = PoolValidatedOrderSizer.generateOrderSize(
        buyer, remainingBuyPool, poolTokenValue, 'buy', currentPrice, marketCondition
      );
      const sellerResult = PoolValidatedOrderSizer.generateOrderSize(
        seller, poolUsdtBalance, remainingSellPool, 'sell', currentPrice, marketCondition
      );
      
      if (!buyerResult.isValid || !sellerResult.isValid) continue;
      
      // Trade at the smaller of two sizes
      const tradeUsd = Math.min(buyerResult.usdSize, sellerResult.usdSize) * (0.4 + Math.random() * 0.4);
      
      if (tradeUsd < SPREAD_CONFIG.MIN_ORDER_USD) continue;
      
      const tradeAmount = tradeUsd / currentPrice;
      
      trades.push({
        price: currentPrice,
        amount: tradeAmount,
        total: currentPrice * tradeAmount,
        buyer_id: buyer.id,
        seller_id: seller.id,
      });
      
      usedBuyPool += tradeUsd;
      usedSellPool += tradeUsd;
    }
    
    return trades;
  }
}

// ============== SIMPLE PATTERN ENGINE ==============
interface PatternState {
  currentPattern: string;
  patternProgress: number;
  basePrice: number;
  targetPrice: number;
  volatility: number;
}

class SimplePatternEngine {
  static readonly PATTERNS = [
    'sideways', 'uptrend', 'downtrend', 'breakout_up', 'breakout_down'
  ];
  
  static selectNewPattern(basePrice: number, trend: number): PatternState {
    const patterns = trend > 0.2 ? ['uptrend', 'breakout_up', 'sideways'] :
                     trend < -0.2 ? ['downtrend', 'breakout_down', 'sideways'] :
                     this.PATTERNS;
    
    const pattern = patterns[Math.floor(Math.random() * patterns.length)];
    
    let targetMultiplier = 1;
    switch (pattern) {
      case 'uptrend': targetMultiplier = 1 + Math.random() * 0.02; break;
      case 'downtrend': targetMultiplier = 1 - Math.random() * 0.02; break;
      case 'breakout_up': targetMultiplier = 1 + 0.02 + Math.random() * 0.02; break;
      case 'breakout_down': targetMultiplier = 1 - 0.02 - Math.random() * 0.02; break;
      default: targetMultiplier = 1 + (Math.random() - 0.5) * 0.01;
    }
    
    return {
      currentPattern: pattern,
      patternProgress: 0,
      basePrice,
      targetPrice: basePrice * targetMultiplier,
      volatility: 0.01 + Math.random() * 0.02,
    };
  }
  
  static calculatePatternPrice(state: PatternState, noise: number): number {
    const progress = state.patternProgress / 100;
    const priceRange = state.targetPrice - state.basePrice;
    const patternPrice = state.basePrice + priceRange * progress;
    
    return patternPrice * (1 + noise * state.volatility * 0.5);
  }
  
  static updatePatternState(state: PatternState, newPrice: number): PatternState {
    return {
      ...state,
      patternProgress: Math.min(state.patternProgress + 5 + Math.random() * 10, 100),
      basePrice: newPrice,
    };
  }
}

// ============== MARKET STATE ==============
interface MarketState {
  sentiment: number;
  volatility: number;
  trend: number;
  patternState: PatternState | null;
  lastOrderMidPrice: number;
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
      
      console.log(`[Pool-Based MM] ${token.symbol} @ $${currentPrice.toFixed(4)}`);

      // ========== STRICT POOL VALIDATION ==========
      // Fetch REAL pool data - if no pool, NO BOT ACTIVITY
      const { data: pool } = await supabase
        .from('bot_pools')
        .select('*')
        .eq('token_id', token.id)
        .maybeSingle();
      
      const poolUsdtBalance = pool?.usdt_balance || 0;
      const tokenAllocationPercent = parseFloat(String(token.bot_token_allocation_percent || 0));
      const totalSupply = parseFloat(String(token.total_supply || 1000000));
      const botTokenAmount = (totalSupply * tokenAllocationPercent) / 100;
      const poolTokenValue = botTokenAmount * currentPrice;
      
      // STRICT: No pool = No bots
      if (!pool || (poolUsdtBalance < SPREAD_CONFIG.MIN_ORDER_USD && poolTokenValue < SPREAD_CONFIG.MIN_ORDER_USD)) {
        console.log(`[Pool-Based MM] ${token.symbol}: SKIPPED - No pool or insufficient balance (USDT: $${poolUsdtBalance.toFixed(0)}, Token Value: $${poolTokenValue.toFixed(0)})`);
        
        // Clear any existing bot orders for this token
        await supabase
          .from('orders')
          .delete()
          .eq('token_id', token.id)
          .eq('is_bot', true)
          .in('status', ['open', 'partial']);
        
        results.push({
          symbol: token.symbol,
          orders: 0,
          trades: 0,
          activeBots: 0,
          skipped: true,
          reason: 'No pool or insufficient balance',
        });
        continue;
      }
      
      console.log(`[Pool-Based MM] ${token.symbol}: Pool USDT $${poolUsdtBalance.toFixed(2)}, Token Value $${poolTokenValue.toFixed(2)}`);

      // Load market state
      const savedState = tokenConfig.market_state || {};
      let marketState: MarketState = {
        sentiment: savedState.sentiment ?? 0,
        volatility: savedState.volatility ?? 0.02,
        trend: savedState.trend ?? 0,
        patternState: savedState.patternState ?? null,
        lastOrderMidPrice: savedState.lastOrderMidPrice ?? currentPrice,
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

      // Pattern management
      if (!marketState.patternState || marketState.patternState.patternProgress >= 100) {
        marketState.patternState = SimplePatternEngine.selectNewPattern(lastTradedPrice, marketState.trend);
        console.log(`[Pool-Based MM] ${token.symbol}: New pattern=${marketState.patternState.currentPattern}`);
      }

      const noise = gaussianRandom();
      let patternPrice = SimplePatternEngine.calculatePatternPrice(marketState.patternState, noise);
      marketState.patternState = SimplePatternEngine.updatePatternState(marketState.patternState, patternPrice);

      // Update market state
      const priceChange = (patternPrice - lastTradedPrice) / lastTradedPrice;
      marketState.sentiment = clamp(marketState.sentiment * 0.9 + priceChange * 5, -1, 1);
      marketState.trend = clamp(marketState.trend * 0.95 + priceChange * 2, -1, 1);
      marketState.volatility = clamp(0.01 + Math.abs(priceChange) * 2, 0.005, 0.1);

      // Delete old bot orders
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // Select active bots
      const hour = new Date().getHours();
      const activeBots = BalancedTradingBehavior.selectActiveBots(
        priceChange,
        marketState.volatility,
        hour
      );
      
      console.log(`[Pool-Based MM] ${token.symbol}: Active bots: ${activeBots.map(b => b.name).join(', ')}`);

      // Build POOL-VALIDATED order book around LAST TRADED PRICE (keeps the visible book tight)
      // Pattern affects sentiment/trend, which biases which side gets more aggressive orders.
      const { buyOrders, sellOrders } = PoolValidatedOrderBook.build(
        lastTradedPrice,
        marketState.sentiment,
        marketState.volatility,
        activeBots,
        poolUsdtBalance,
        poolTokenValue
      );

      // Insert orders
      const allOrders = [...buyOrders, ...sellOrders].map(o => ({
        ...o,
        token_id: token.id,
      }));

      if (allOrders.length > 0) {
        await supabase.from('orders').insert(allOrders);
        totalOrders += allOrders.length;
      }

      // IMPORTANT: Do NOT move token price here.
      // Price movement must come from the matching engine so trades are recorded and candles can be derived.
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

      results.push({
        symbol: token.symbol,
        orders: allOrders.length,
        trades: 0,
        activeBots: activeBots.length,
        pattern: marketState.patternState?.currentPattern,
        newPrice: patternPrice,
        poolUsdt: poolUsdtBalance,
        poolTokenValue: poolTokenValue,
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
    console.error('[Pool-Based MM] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
