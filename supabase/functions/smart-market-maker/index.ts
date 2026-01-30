import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs for market making (10 distinct bots)
const VIRTUAL_BOT_IDS = [
  '00000000-0001-0000-0000-000000000001',
  '00000000-0001-0000-0000-000000000002',
  '00000000-0001-0000-0000-000000000003',
  '00000000-0001-0000-0000-000000000004',
  '00000000-0001-0000-0000-000000000005',
  '00000000-0001-0000-0000-000000000006',
  '00000000-0001-0000-0000-000000000007',
  '00000000-0001-0000-0000-000000000008',
  '00000000-0001-0000-0000-000000000009',
  '00000000-0001-0000-0000-000000000010',
];

// ============== ADAPTIVE TIGHT SPREAD CONFIGURATION ==============
const SPREAD_CONFIG = {
  // ===== TIGHT SPREAD PARAMETERS (NEW) =====
  TIGHT_SPREAD_ENABLED: true,      // Enable fixed tight spread mode
  HALF_SPREAD_PERCENT: 0.001,      // 0.1% each side (BID = P×0.999, ASK = P×1.001)
  TOTAL_SPREAD_PERCENT: 0.002,     // 0.2% total spread
  
  // ===== PRICE DRIFT GUARD (NEW) =====
  PRICE_DRIFT_THRESHOLD: 0.002,    // 0.2% drift triggers order cleanup
  CLEANUP_BATCH_SIZE: 100,         // Max orders to cancel per cleanup
  
  // ===== DEVIATION GUARD (NEW) =====
  MAX_GAP_PERCENT: 0.003,          // 0.3% max gap from last trade price
  
  // Legacy spread parameters (used when TIGHT_SPREAD_ENABLED = false)
  MAX_SPREAD_PERCENT: 0.02,        // Maximum 2% spread - Safety switch
  MIN_SPREAD_PERCENT: 0.0002,      // Minimum spread = exchange fee + 0.01% profit
  EXCHANGE_FEE_PERCENT: 0.0001,    // 0.01% exchange fee
  MIN_PROFIT_MARGIN: 0.0001,       // 0.01% minimum profit margin
  
  // Avellaneda-Stoikov parameters (reduced gamma for tighter spreads)
  GAMMA: 0.05,                     // Risk aversion parameter (lower = tighter spreads)
  KAPPA: 1.5,                      // Order arrival intensity
  
  // Order book parameters
  TICK_SIZE: 0.01,
  LEVELS_PER_SIDE: 30,
  LEVEL_INCREMENT_PERCENT: 0.0001, // Reduced from 0.00015 for tighter book
  BASE_ORDER_USD: 50,
  WHALE_MULTIPLIER: 10,
  MIN_ORDER_USD: 5,                // Minimum $5 order size
  
  // Volatility lookback
  VOLATILITY_WINDOW_MS: 60_000,    // 1 minute for volatility calculation
  
  // Safety parameters
  SAFETY_SPREAD_LIMIT: 0.02,       // Stop trading if spread > 2%
};

// ============== INVENTORY MANIPULATION CONFIGURATION ==============
const INVENTORY_MANIPULATION_CONFIG = {
  // Inventory thresholds (in token units)
  TARGET_INVENTORY: 50000,         // Ideal inventory level
  HIGH_THRESHOLD: 75000,           // Start offloading above this
  LOW_THRESHOLD: 25000,            // Start accumulating below this
  
  // Manipulation parameters
  FOMO_BUY_MULTIPLIER: 2.5,        // Fake buy volume multiplier
  SELL_WALL_SIZE_USD: 500,         // Large sell wall size
  OFFLOAD_ASK_DISCOUNT: 0.003,     // 0.3% lower Ask to attract buyers
  ACCUMULATION_BID_PREMIUM: 0.002, // 0.2% higher Bid for faster accumulation
  
  // Timing
  MANIPULATION_COOLDOWN_MS: 30000, // 30s between manipulation phases
};

// ============== INVENTORY MANIPULATION ENGINE ==============
class InventoryManipulationEngine {
  /**
   * Determine current inventory phase based on token holdings
   */
  static getPhase(inventory: number): 'offload' | 'accumulate' | 'neutral' {
    if (inventory > INVENTORY_MANIPULATION_CONFIG.HIGH_THRESHOLD) {
      return 'offload';
    }
    if (inventory < INVENTORY_MANIPULATION_CONFIG.LOW_THRESHOLD) {
      return 'accumulate';
    }
    return 'neutral';
  }

  /**
   * OFFLOAD PHASE: Bot has too many tokens
   * Strategy: Attract retail buyers, then dump
   */
  static generateOffloadStrategy(
    midPrice: number,
    inventory: number,
    volatility: number
  ): {
    askAdjustment: number;
    fakeBuyTrades: number;
    sellPressure: number;
  } {
    const target = INVENTORY_MANIPULATION_CONFIG.TARGET_INVENTORY;
    const excessRatio = Math.max(0, (inventory - target) / target);
    
    // Adjust ask discount based on volatility (lower spread in low vol markets)
    const volMultiplier = 1 + volatility * 2;
    
    return {
      // Lower Ask to attract retail (0.1% - 0.5%)
      askAdjustment: -midPrice * 0.001 * Math.min(excessRatio, 5) * volMultiplier,
      
      // Generate fake "buy volume" to trigger FOMO (3-10 trades)
      fakeBuyTrades: Math.floor(3 + excessRatio * 2),
      
      // Increased sell pressure multiplier
      sellPressure: 1 + excessRatio * 0.5,
    };
  }

  /**
   * ACCUMULATE PHASE: Bot needs more tokens
   * Strategy: Scare retail into selling, buy cheap
   */
  static generateAccumulationStrategy(
    midPrice: number,
    inventory: number
  ): {
    bidAdjustment: number;
    sellWalls: { price: number; size: number }[];
    buyPressure: number;
  } {
    const lowThreshold = INVENTORY_MANIPULATION_CONFIG.LOW_THRESHOLD;
    const deficitRatio = Math.max(0, (lowThreshold - inventory) / lowThreshold);
    
    // Create scary sell walls 1-3% above current price
    const sellWalls: { price: number; size: number }[] = [];
    for (let i = 0; i < 3; i++) {
      sellWalls.push({
        price: midPrice * (1.01 + i * 0.01),
        size: INVENTORY_MANIPULATION_CONFIG.SELL_WALL_SIZE_USD * (1 + deficitRatio),
      });
    }
    
    return {
      // Slightly higher Bid to grab tokens faster (0.1% - 0.3%)
      bidAdjustment: midPrice * 0.001 * deficitRatio,
      
      sellWalls,
      
      // Increased buy pressure multiplier
      buyPressure: 1 + deficitRatio * 0.5,
    };
  }

  /**
   * Generate FOMO-inducing fake trades to attract retail buyers
   * Creates a sequence of slightly increasing prices to show "momentum"
   */
  static generateFOMOTrades(
    currentPrice: number,
    count: number,
    botIds: string[]
  ): any[] {
    const trades: any[] = [];
    
    // Randomize count slightly (±30%)
    const randomizedCount = Math.max(2, Math.floor(count * (0.7 + Math.random() * 0.6)));
    
    for (let i = 0; i < randomizedCount; i++) {
      // Slightly increasing prices to show "momentum" (0.05% - 0.15% per trade)
      const priceIncrease = 0.0005 + Math.random() * 0.001;
      const tradePrice = currentPrice * (1 + priceIncrease * (i + 1));
      
      // Randomize trade sizes ($50 - $150)
      const baseUsd = 50 + Math.random() * 100;
      const amount = baseUsd / tradePrice;
      
      // Use different bot IDs for buyer and seller
      const buyerIdx = i % botIds.length;
      let sellerIdx = (i + 5) % botIds.length;
      if (sellerIdx === buyerIdx) {
        sellerIdx = (sellerIdx + 1) % botIds.length;
      }
      
      trades.push({
        price: tradePrice,
        amount,
        total: tradePrice * amount,
        buyer_id: botIds[buyerIdx],
        seller_id: botIds[sellerIdx],
        isFOMO: true, // Internal flag for logging
      });
    }
    
    return trades;
  }

  /**
   * Check if manipulation should be active based on cooldown
   */
  static shouldManipulate(lastManipulationTime: number | null): boolean {
    if (!lastManipulationTime) return true;
    return Date.now() - lastManipulationTime >= INVENTORY_MANIPULATION_CONFIG.MANIPULATION_COOLDOWN_MS;
  }
}

// ============== AVELLANEDA-STOIKOV SPREAD ENGINE ==============
class AvellanedaStoikovEngine {
  /**
   * Calculate Mid-Price from best bid and ask
   * Formula: S = (Best Bid + Best Ask) / 2
   */
  static calculateMidPrice(bestBid: number, bestAsk: number): number {
    if (bestBid <= 0 || bestAsk <= 0) {
      return bestAsk > 0 ? bestAsk : bestBid;
    }
    return (bestBid + bestAsk) / 2;
  }

  /**
   * Calculate Volatility (σ) using Standard Deviation of recent prices
   * Uses last 1-minute price action
   */
  static calculateVolatility(priceHistory: number[]): number {
    if (priceHistory.length < 2) return 0.02; // Default 2% volatility
    
    // Calculate returns
    const returns: number[] = [];
    for (let i = 1; i < priceHistory.length; i++) {
      const ret = (priceHistory[i] - priceHistory[i - 1]) / priceHistory[i - 1];
      returns.push(ret);
    }
    
    if (returns.length === 0) return 0.02;
    
    // Calculate mean return
    const meanReturn = returns.reduce((sum, r) => sum + r, 0) / returns.length;
    
    // Calculate variance
    const variance = returns.reduce((sum, r) => sum + Math.pow(r - meanReturn, 2), 0) / returns.length;
    
    // Standard deviation (annualized)
    const stdDev = Math.sqrt(variance);
    
    // Clamp volatility between 0.5% and 10%
    return Math.max(0.005, Math.min(0.10, stdDev));
  }

  /**
   * Calculate Reservation Price (r)
   * Avellaneda-Stoikov Formula: r = S - q * γ * σ² * T
   * 
   * Where:
   * - S = Mid price
   * - q = Current inventory (positive = long, negative = short)
   * - γ = Risk aversion parameter
   * - σ = Volatility
   * - T = Time horizon (simplified to 1 for continuous MM)
   * 
   * If q > 0 (holding tokens): Lower price to incentivize selling
   * If q < 0 (short tokens): Raise price to incentivize buying
   */
  static calculateReservationPrice(
    midPrice: number,
    inventory: number,
    volatility: number,
    gamma: number = SPREAD_CONFIG.GAMMA
  ): number {
    // Normalize inventory to a -1 to 1 scale based on typical position size
    const normalizedInventory = Math.tanh(inventory / 10000);
    
    // Reservation price adjustment
    const adjustment = normalizedInventory * gamma * Math.pow(volatility, 2) * midPrice;
    
    return midPrice - adjustment;
  }

  /**
   * Calculate Optimal Spread using Avellaneda-Stoikov model
   * OR use fixed tight spread if enabled
   * 
   * Spread Formula: δ = γ * σ² * T + (2/γ) * ln(1 + γ/κ)
   * 
   * The spread widens during high volatility and tightens during low volatility
   */
  static calculateOptimalSpread(
    midPrice: number,
    volatility: number,
    gamma: number = SPREAD_CONFIG.GAMMA,
    kappa: number = SPREAD_CONFIG.KAPPA
  ): number {
    // ===== NEW: Use fixed tight spread if enabled =====
    if (SPREAD_CONFIG.TIGHT_SPREAD_ENABLED) {
      return midPrice * SPREAD_CONFIG.TOTAL_SPREAD_PERCENT;
    }
    
    // Legacy A-S formula (fallback)
    const term1 = gamma * Math.pow(volatility, 2);
    const term2 = (2 / gamma) * Math.log(1 + gamma / kappa);
    
    let spreadPercent = term1 + term2;
    
    // Apply constraints
    const minSpread = SPREAD_CONFIG.EXCHANGE_FEE_PERCENT + SPREAD_CONFIG.MIN_PROFIT_MARGIN;
    
    // Clamp spread between minimum and maximum
    spreadPercent = Math.max(minSpread, Math.min(SPREAD_CONFIG.MAX_SPREAD_PERCENT, spreadPercent));
    
    return midPrice * spreadPercent;
  }

  /**
   * Check if spread exceeds safety limit
   * Returns true if trading should stop
   */
  static checkSafetySwitch(spread: number, midPrice: number): boolean {
    const spreadPercent = spread / midPrice;
    if (spreadPercent > SPREAD_CONFIG.SAFETY_SPREAD_LIMIT) {
      console.log(`[SAFETY] Spread ${(spreadPercent * 100).toFixed(3)}% exceeds ${SPREAD_CONFIG.SAFETY_SPREAD_LIMIT * 100}% limit - STOPPING`);
      return true;
    }
    return false;
  }

  /**
   * Check if order size meets minimum requirement
   */
  static validateOrderSize(amount: number, price: number): boolean {
    const usdValue = amount * price;
    return usdValue >= SPREAD_CONFIG.MIN_ORDER_USD;
  }

  /**
   * Calculate bid and ask prices from reservation price and spread
   */
  static calculateQuotes(
    reservationPrice: number,
    spread: number
  ): { bidPrice: number; askPrice: number } {
    const halfSpread = spread / 2;
    return {
      bidPrice: reservationPrice - halfSpread,
      askPrice: reservationPrice + halfSpread,
    };
  }

  /**
   * Check if market has moved significantly and orders need replacement
   * NEW: Uses PRICE_DRIFT_THRESHOLD (0.2%) instead of 50% of spread
   */
  static shouldReplaceOrders(
    currentMidPrice: number,
    lastOrderMidPrice: number,
    spread: number
  ): boolean {
    const priceMove = Math.abs(currentMidPrice - lastOrderMidPrice);
    const driftThreshold = currentMidPrice * SPREAD_CONFIG.PRICE_DRIFT_THRESHOLD;
    
    // Use tighter drift threshold if enabled, otherwise legacy 50% of spread
    if (SPREAD_CONFIG.TIGHT_SPREAD_ENABLED) {
      return priceMove > driftThreshold;
    }
    return priceMove > spread * 0.5;
  }

  /**
   * DEVIATION GUARD: Check if order price is within bounds
   * Blocks orders that exceed MAX_GAP_PERCENT (0.3%) from last trade
   */
  static isOrderWithinBounds(orderPrice: number, lastTradePrice: number): boolean {
    if (lastTradePrice <= 0) return true;
    
    const maxPrice = lastTradePrice * (1 + SPREAD_CONFIG.MAX_GAP_PERCENT);
    const minPrice = lastTradePrice * (1 - SPREAD_CONFIG.MAX_GAP_PERCENT);
    
    return orderPrice >= minPrice && orderPrice <= maxPrice;
  }

  /**
   * Calculate tight spread quotes directly from mid price
   * BID = midPrice × (1 - 0.001) = 0.1% below
   * ASK = midPrice × (1 + 0.001) = 0.1% above
   */
  static calculateTightQuotes(midPrice: number): { bidPrice: number; askPrice: number } {
    return {
      bidPrice: midPrice * (1 - SPREAD_CONFIG.HALF_SPREAD_PERCENT),
      askPrice: midPrice * (1 + SPREAD_CONFIG.HALF_SPREAD_PERCENT),
    };
  }

  /**
   * Main entry point: Calculate full spread parameters
   */
  static calculateSpreadParameters(
    bestBid: number,
    bestAsk: number,
    inventory: number,
    priceHistory: number[],
    sentiment: number
  ): {
    midPrice: number;
    volatility: number;
    reservationPrice: number;
    spread: number;
    bidPrice: number;
    askPrice: number;
    shouldStop: boolean;
    spreadPercent: number;
  } {
    // Step 1: Calculate mid-price
    const midPrice = this.calculateMidPrice(bestBid, bestAsk);
    
    // Step 2: Calculate volatility from recent prices
    const volatility = this.calculateVolatility(priceHistory);
    
    // Step 3: Adjust gamma based on sentiment (more risk-averse in uncertain markets)
    const adjustedGamma = SPREAD_CONFIG.GAMMA * (1 + Math.abs(sentiment) * 0.5);
    
    // Step 4: Calculate reservation price (inventory-adjusted mid)
    const reservationPrice = this.calculateReservationPrice(
      midPrice,
      inventory,
      volatility,
      adjustedGamma
    );
    
    // Step 5: Calculate optimal spread
    const spread = this.calculateOptimalSpread(
      midPrice,
      volatility,
      adjustedGamma
    );
    
    // Step 6: Check safety switch
    const shouldStop = this.checkSafetySwitch(spread, midPrice);
    
    // Step 7: Calculate final quotes
    const quotes = this.calculateQuotes(reservationPrice, spread);
    
    const spreadPercent = spread / midPrice;
    
    console.log(`[A-S Engine] Mid=$${midPrice.toFixed(4)}, Vol=${(volatility * 100).toFixed(2)}%, ` +
      `Inv=${inventory.toFixed(2)}, Res=$${reservationPrice.toFixed(4)}, ` +
      `Spread=${(spreadPercent * 100).toFixed(4)}%, Bid=$${quotes.bidPrice.toFixed(4)}, Ask=$${quotes.askPrice.toFixed(4)}`);
    
    return {
      midPrice,
      volatility,
      reservationPrice,
      spread,
      bidPrice: quotes.bidPrice,
      askPrice: quotes.askPrice,
      shouldStop,
      spreadPercent,
    };
  }
}

// ============== 45 TA PATTERNS ==============
type TAPattern = 
  // Classic Patterns (15)
  | 'ascending_triangle'
  | 'descending_triangle'
  | 'symmetrical_triangle'
  | 'double_bottom'
  | 'double_top'
  | 'triple_bottom'
  | 'triple_top'
  | 'head_and_shoulders'
  | 'inverse_head_and_shoulders'
  | 'rising_wedge'
  | 'falling_wedge'
  | 'bull_flag'
  | 'bear_flag'
  | 'bull_pennant'
  | 'bear_pennant'
  // Continuation Patterns (8)
  | 'ascending_channel'
  | 'descending_channel'
  | 'horizontal_channel'
  | 'cup_and_handle'
  | 'inverse_cup_and_handle'
  | 'rectangle_bullish'
  | 'rectangle_bearish'
  | 'rounding_bottom'
  // Harmonic Patterns (8)
  | 'gartley_bullish'
  | 'gartley_bearish'
  | 'butterfly_bullish'
  | 'butterfly_bearish'
  | 'bat_bullish'
  | 'bat_bearish'
  | 'crab_bullish'
  | 'crab_bearish'
  // Reversal & Momentum (8)
  | 'support_bounce'
  | 'resistance_rejection'
  | 'breakout_up'
  | 'breakout_down'
  | 'fakeout_up'
  | 'fakeout_down'
  | 'v_bottom'
  | 'v_top'
  // Consolidation & Range (6)
  | 'consolidation'
  | 'accumulation'
  | 'distribution'
  | 'range_expansion'
  | 'squeeze_breakout'
  | 'volatility_contraction';

interface PatternState {
  currentPattern: TAPattern;
  patternProgress: number;
  patternDuration: number;
  patternStartPrice: number;
  patternTargetPrice: number;
  patternPhase: 'setup' | 'trigger' | 'execution' | 'completion';
  priceHistory: number[];
  // Anti-exploit fields
  isFakeout?: boolean;
  fakeoutTriggered?: boolean;
  originalTarget?: number;
  chaosInjected?: boolean;
  interruptionSeed?: number;
}

// ============== ANTI-EXPLOIT ENGINE ==============
class AntiExploitEngine {
  // Obvious patterns that exploiters target most
  static obviousPatterns: TAPattern[] = [
    'double_bottom', 'double_top', 'triple_bottom', 'triple_top',
    'head_and_shoulders', 'inverse_head_and_shoulders',
    'cup_and_handle', 'ascending_triangle', 'descending_triangle',
    'bull_flag', 'bear_flag', 'breakout_up', 'breakout_down',
  ];

  // Part 1: Random Pattern Interruption (15-40% chance)
  static shouldCancelPattern(progress: number, seed: number): boolean {
    if (progress < 30) return false; // Min 30% completion before cancel possible
    if (progress > 85) return false; // Don't cancel near completion
    
    // 15% base + up to 25% more based on progress
    const cancelChance = 0.15 + (progress / 100) * 0.25;
    
    // Use seed for deterministic randomness per pattern instance
    const randomValue = (Math.sin(seed * 9999 + progress * 123) + 1) / 2;
    
    return randomValue < cancelChance / 100 * 3; // ~3% per tick chance
  }

  // Part 2: Fakeout Decision (20-35% chance for obvious patterns)
  static shouldTriggerFakeout(pattern: TAPattern, progress: number): boolean {
    if (progress < 60) return false; // Only near breakout point
    if (progress > 85) return false; // Don't fakeout at very end
    
    const baseFakeoutChance = 0.22; // 22% base
    
    // Higher chance for "obvious" patterns that exploiters target
    const isObvious = this.obviousPatterns.includes(pattern);
    const modifier = isObvious ? 1.5 : 1.0; // 50% higher for obvious patterns
    
    const finalChance = baseFakeoutChance * modifier;
    
    // Random check with progress-based seed
    return Math.random() < finalChance / 10; // ~2-3% per tick
  }

  // Part 3: Variable Duration with Noise (30-200+ candles instead of 50-100)
  static calculateVariableDuration(): number {
    // Base: 30-150 candles
    let duration = 30 + Math.floor(Math.random() * 120);
    
    // 10% chance of extended duration (add 30-80 more)
    if (Math.random() < 0.10) {
      duration += 30 + Math.floor(Math.random() * 50);
      console.log(`[Anti-Exploit] Extended duration triggered: ${duration} candles`);
    }
    
    // 5% chance of very short pattern (25-40 candles)
    if (Math.random() < 0.05) {
      duration = 25 + Math.floor(Math.random() * 15);
      console.log(`[Anti-Exploit] Short pattern triggered: ${duration} candles`);
    }
    
    return duration;
  }

  // Part 4: User Trade Counter-Action Detection
  static async detectUserExploitAttempt(
    supabase: any,
    tokenId: string,
    currentPattern: TAPattern,
    patternProgress: number
  ): Promise<'counter' | 'fakeout' | 'continue'> {
    try {
      // Get recent user trades (last 2 minutes, non-bot)
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      
      const { data: recentTrades } = await supabase
        .from('trades')
        .select('buyer_id, seller_id, amount, total, price')
        .eq('token_id', tokenId)
        .gte('created_at', twoMinutesAgo)
        .order('created_at', { ascending: false })
        .limit(20);
      
      if (!recentTrades || recentTrades.length < 3) {
        return 'continue';
      }
      
      // Check if any non-bot large trades exist
      const nonBotTrades = recentTrades.filter((t: any) => 
        !VIRTUAL_BOT_IDS.includes(t.buyer_id) || !VIRTUAL_BOT_IDS.includes(t.seller_id)
      );
      
      if (nonBotTrades.length === 0) return 'continue';
      
      // Calculate total user volume
      const userVolume = nonBotTrades.reduce((sum: number, t: any) => sum + parseFloat(t.total || 0), 0);
      
      // Large user trade detected (> $100 in 2 min during pattern)
      if (userVolume > 100 && patternProgress > 30 && patternProgress < 80) {
        // Determine if user is trading WITH the pattern direction
        const isBullishPattern = this.obviousPatterns.slice(0, 6).some(p => 
          currentPattern.includes('bullish') || currentPattern.includes('bottom') || 
          currentPattern.includes('up') || currentPattern === 'ascending_triangle'
        );
        
        // Check dominant side of user trades
        const buyVolume = nonBotTrades.filter((t: any) => !VIRTUAL_BOT_IDS.includes(t.buyer_id))
          .reduce((sum: number, t: any) => sum + parseFloat(t.total || 0), 0);
        const sellVolume = userVolume - buyVolume;
        
        const userIsBuying = buyVolume > sellVolume * 1.5;
        const userIsSelling = sellVolume > buyVolume * 1.5;
        
        // If user is trading WITH pattern → counter them
        if ((isBullishPattern && userIsBuying) || (!isBullishPattern && userIsSelling)) {
          const roll = Math.random();
          if (roll < 0.25) {
            console.log(`[Anti-Exploit] Large user trade detected WITH pattern - triggering COUNTER`);
            return 'counter';
          } else if (roll < 0.45) {
            console.log(`[Anti-Exploit] Large user trade detected WITH pattern - triggering FAKEOUT`);
            return 'fakeout';
          }
        }
      }
      
      return 'continue';
    } catch (e) {
      console.error('[Anti-Exploit] Error detecting user trades:', e);
      return 'continue';
    }
  }

  // Part 5: Chaos Injection (2% chance of sudden spike)
  static shouldInjectChaos(): { inject: boolean; magnitude: number; direction: number } {
    if (Math.random() < 0.02) { // 2% chance per tick
      const direction = Math.random() > 0.5 ? 1 : -1;
      const magnitude = 0.02 + Math.random() * 0.03; // 2-5% spike
      
      console.log(`[Anti-Exploit] CHAOS EVENT: ${direction > 0 ? '+' : '-'}${(magnitude * 100).toFixed(2)}%`);
      
      return { 
        inject: true, 
        magnitude,
        direction,
      };
    }
    return { inject: false, magnitude: 0, direction: 0 };
  }

  // Part 6: Multi-Timeframe Desync (make different timeframes show different patterns)
  static getTimeframeNoise(timeframeIndex: number): number {
    // Different noise multipliers for different "virtual timeframes"
    const noises = [1.0, -0.5, 0.3, -0.2, 0.7, -0.4];
    return noises[timeframeIndex % noises.length];
  }

  // Calculate fakeout price (reverse of expected breakout)
  static calculateFakeoutPrice(
    state: PatternState,
    normalPrice: number
  ): number {
    const { patternStartPrice, patternTargetPrice, patternProgress } = state;
    const progress = patternProgress / 100;
    
    if (progress < 0.65) {
      // Before fakeout trigger - normal price
      return normalPrice;
    }
    
    // Fakeout phase: first go towards target, then sharply reverse
    const fakeoutPhase = (progress - 0.65) / 0.35;
    
    if (fakeoutPhase < 0.3) {
      // Initial move towards breakout (trap users)
      const breakoutTease = (patternTargetPrice - patternStartPrice) * 0.3 * (fakeoutPhase / 0.3);
      return patternStartPrice + breakoutTease;
    } else {
      // Sharp reversal (opposite direction)
      const reversalPhase = (fakeoutPhase - 0.3) / 0.7;
      const reverseMove = (patternStartPrice - patternTargetPrice) * 0.5; // 50% of original move, opposite direction
      const teaseLevel = patternStartPrice + (patternTargetPrice - patternStartPrice) * 0.3;
      return teaseLevel + reverseMove * reversalPhase;
    }
  }
}

class TAPatternEngine {
  static patterns: TAPattern[] = [
    // Classic Patterns
    'ascending_triangle', 'descending_triangle', 'symmetrical_triangle',
    'double_bottom', 'double_top', 'triple_bottom', 'triple_top',
    'head_and_shoulders', 'inverse_head_and_shoulders',
    'rising_wedge', 'falling_wedge', 'bull_flag', 'bear_flag',
    'bull_pennant', 'bear_pennant',
    // Continuation
    'ascending_channel', 'descending_channel', 'horizontal_channel',
    'cup_and_handle', 'inverse_cup_and_handle',
    'rectangle_bullish', 'rectangle_bearish', 'rounding_bottom',
    // Harmonic
    'gartley_bullish', 'gartley_bearish', 'butterfly_bullish', 'butterfly_bearish',
    'bat_bullish', 'bat_bearish', 'crab_bullish', 'crab_bearish',
    // Reversal & Momentum
    'support_bounce', 'resistance_rejection', 'breakout_up', 'breakout_down',
    'fakeout_up', 'fakeout_down', 'v_bottom', 'v_top',
    // Consolidation
    'consolidation', 'accumulation', 'distribution',
    'range_expansion', 'squeeze_breakout', 'volatility_contraction',
  ];

  static bullishPatterns: TAPattern[] = [
    'ascending_triangle', 'double_bottom', 'triple_bottom',
    'inverse_head_and_shoulders', 'falling_wedge', 'bull_flag', 'bull_pennant',
    'ascending_channel', 'cup_and_handle', 'rectangle_bullish', 'rounding_bottom',
    'gartley_bullish', 'butterfly_bullish', 'bat_bullish', 'crab_bullish',
    'support_bounce', 'breakout_up', 'v_bottom', 'accumulation', 'squeeze_breakout',
  ];

  static bearishPatterns: TAPattern[] = [
    'descending_triangle', 'double_top', 'triple_top',
    'head_and_shoulders', 'rising_wedge', 'bear_flag', 'bear_pennant',
    'descending_channel', 'inverse_cup_and_handle', 'rectangle_bearish',
    'gartley_bearish', 'butterfly_bearish', 'bat_bearish', 'crab_bearish',
    'resistance_rejection', 'breakout_down', 'v_top', 'distribution',
  ];

  static selectNewPattern(currentPrice: number, trend: number): PatternState {
    let patternPool: TAPattern[];
    
    // Add randomness to pattern selection (don't always follow trend)
    const trendRandom = trend + (Math.random() - 0.5) * 0.4; // Add ±20% randomness
    
    if (trendRandom > 0.3) {
      patternPool = this.bullishPatterns;
    } else if (trendRandom < -0.3) {
      patternPool = this.bearishPatterns;
    } else {
      patternPool = this.patterns;
    }
    
    const pattern = patternPool[Math.floor(Math.random() * patternPool.length)];
    
    // Use variable duration instead of fixed 50-100
    const duration = AntiExploitEngine.calculateVariableDuration();
    const targetMove = this.getPatternTargetMove(pattern);
    
    // Random seed for this pattern instance (for deterministic anti-exploit decisions)
    const interruptionSeed = Math.random() * 10000;
    
    return {
      currentPattern: pattern,
      patternProgress: 0,
      patternDuration: duration,
      patternStartPrice: currentPrice,
      patternTargetPrice: currentPrice * (1 + targetMove),
      patternPhase: 'setup',
      priceHistory: [currentPrice],
      isFakeout: false,
      fakeoutTriggered: false,
      originalTarget: currentPrice * (1 + targetMove),
      chaosInjected: false,
      interruptionSeed,
    };
  }

  static getPatternTargetMove(pattern: TAPattern): number {
    // Add some randomness to target moves (±20%)
    const randomizer = 0.8 + Math.random() * 0.4;
    
    switch (pattern) {
      // Classic Patterns
      case 'ascending_triangle': return (0.03 + Math.random() * 0.05) * randomizer;
      case 'descending_triangle': return -(0.03 + Math.random() * 0.05) * randomizer;
      case 'symmetrical_triangle': return (Math.random() > 0.5 ? 1 : -1) * (0.03 + Math.random() * 0.04) * randomizer;
      case 'double_bottom': return (0.05 + Math.random() * 0.08) * randomizer;
      case 'double_top': return -(0.05 + Math.random() * 0.08) * randomizer;
      case 'triple_bottom': return (0.06 + Math.random() * 0.10) * randomizer;
      case 'triple_top': return -(0.06 + Math.random() * 0.10) * randomizer;
      case 'head_and_shoulders': return -(0.08 + Math.random() * 0.12) * randomizer;
      case 'inverse_head_and_shoulders': return (0.08 + Math.random() * 0.12) * randomizer;
      case 'rising_wedge': return -(0.04 + Math.random() * 0.06) * randomizer;
      case 'falling_wedge': return (0.04 + Math.random() * 0.06) * randomizer;
      case 'bull_flag': return (0.02 + Math.random() * 0.04) * randomizer;
      case 'bear_flag': return -(0.02 + Math.random() * 0.04) * randomizer;
      case 'bull_pennant': return (0.03 + Math.random() * 0.05) * randomizer;
      case 'bear_pennant': return -(0.03 + Math.random() * 0.05) * randomizer;
      // Continuation
      case 'ascending_channel': return (0.02 + Math.random() * 0.03) * randomizer;
      case 'descending_channel': return -(0.02 + Math.random() * 0.03) * randomizer;
      case 'horizontal_channel': return (Math.random() - 0.5) * 0.02 * randomizer;
      case 'cup_and_handle': return (0.06 + Math.random() * 0.10) * randomizer;
      case 'inverse_cup_and_handle': return -(0.06 + Math.random() * 0.10) * randomizer;
      case 'rectangle_bullish': return (0.03 + Math.random() * 0.04) * randomizer;
      case 'rectangle_bearish': return -(0.03 + Math.random() * 0.04) * randomizer;
      case 'rounding_bottom': return (0.08 + Math.random() * 0.12) * randomizer;
      // Harmonic Patterns (larger moves)
      case 'gartley_bullish': return (0.05 + Math.random() * 0.08) * randomizer;
      case 'gartley_bearish': return -(0.05 + Math.random() * 0.08) * randomizer;
      case 'butterfly_bullish': return (0.08 + Math.random() * 0.12) * randomizer;
      case 'butterfly_bearish': return -(0.08 + Math.random() * 0.12) * randomizer;
      case 'bat_bullish': return (0.04 + Math.random() * 0.06) * randomizer;
      case 'bat_bearish': return -(0.04 + Math.random() * 0.06) * randomizer;
      case 'crab_bullish': return (0.10 + Math.random() * 0.15) * randomizer;
      case 'crab_bearish': return -(0.10 + Math.random() * 0.15) * randomizer;
      // Reversal & Momentum
      case 'support_bounce': return (0.015 + Math.random() * 0.03) * randomizer;
      case 'resistance_rejection': return -(0.015 + Math.random() * 0.03) * randomizer;
      case 'breakout_up': return (0.08 + Math.random() * 0.12) * randomizer;
      case 'breakout_down': return -(0.08 + Math.random() * 0.12) * randomizer;
      case 'fakeout_up': return -(0.02 + Math.random() * 0.03) * randomizer;
      case 'fakeout_down': return (0.02 + Math.random() * 0.03) * randomizer;
      case 'v_bottom': return (0.06 + Math.random() * 0.08) * randomizer;
      case 'v_top': return -(0.06 + Math.random() * 0.08) * randomizer;
      // Consolidation
      case 'consolidation': return (Math.random() - 0.5) * 0.02 * randomizer;
      case 'accumulation': return (0.04 + Math.random() * 0.06) * randomizer;
      case 'distribution': return -(0.04 + Math.random() * 0.06) * randomizer;
      case 'range_expansion': return (Math.random() > 0.5 ? 1 : -1) * (0.05 + Math.random() * 0.08) * randomizer;
      case 'squeeze_breakout': return (0.06 + Math.random() * 0.10) * randomizer;
      case 'volatility_contraction': return (Math.random() - 0.5) * 0.015 * randomizer;
      default: return 0;
    }
  }

  static calculatePatternPrice(state: PatternState, noise: number): number {
    const progress = state.patternProgress / 100;
    const { currentPattern, patternStartPrice, patternTargetPrice, isFakeout } = state;
    const totalMove = patternTargetPrice - patternStartPrice;
    
    let patternPrice: number;
    
    switch (currentPattern) {
      // === CLASSIC TRIANGLES ===
      case 'ascending_triangle': {
        const basePrice = patternStartPrice;
        const resistance = patternStartPrice * 1.02;
        if (progress < 0.7) {
          const oscillation = Math.sin(progress * Math.PI * 5);
          const compression = 1 - progress * 0.8;
          const midPoint = (basePrice + resistance) / 2;
          patternPrice = midPoint + oscillation * (resistance - basePrice) / 2 * compression;
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = resistance + (patternTargetPrice - resistance) * phase;
        }
        break;
      }

      case 'descending_triangle': {
        const support = patternStartPrice * 0.98;
        const basePrice = patternStartPrice;
        if (progress < 0.7) {
          const oscillation = Math.sin(progress * Math.PI * 5);
          const compression = 1 - progress * 0.8;
          const midPoint = (support + basePrice) / 2;
          patternPrice = midPoint + oscillation * (basePrice - support) / 2 * compression;
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = support + (patternTargetPrice - support) * phase;
        }
        break;
      }

      case 'symmetrical_triangle': {
        if (progress < 0.75) {
          const oscillation = Math.sin(progress * Math.PI * 6);
          const compression = 1 - progress * 0.9;
          patternPrice = patternStartPrice * (1 + oscillation * 0.02 * compression);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      // === DOUBLE/TRIPLE PATTERNS ===
      case 'double_bottom': {
        if (progress < 0.25) {
          patternPrice = patternStartPrice * (1 - 0.05 * (progress / 0.25));
        } else if (progress < 0.5) {
          const phase = (progress - 0.25) / 0.25;
          patternPrice = patternStartPrice * (0.95 + 0.03 * phase);
        } else if (progress < 0.75) {
          const phase = (progress - 0.5) / 0.25;
          patternPrice = patternStartPrice * (0.98 - 0.03 * phase);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice * 0.95 + (patternTargetPrice - patternStartPrice * 0.95) * phase;
        }
        break;
      }

      case 'double_top': {
        if (progress < 0.25) {
          patternPrice = patternStartPrice * (1 + 0.05 * (progress / 0.25));
        } else if (progress < 0.5) {
          const phase = (progress - 0.25) / 0.25;
          patternPrice = patternStartPrice * (1.05 - 0.03 * phase);
        } else if (progress < 0.75) {
          const phase = (progress - 0.5) / 0.25;
          patternPrice = patternStartPrice * (1.02 + 0.03 * phase);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice * 1.05 + (patternTargetPrice - patternStartPrice * 1.05) * phase;
        }
        break;
      }

      case 'triple_bottom': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 - 0.06 * (progress / 0.2));
        } else if (progress < 0.35) {
          const phase = (progress - 0.2) / 0.15;
          patternPrice = patternStartPrice * (0.94 + 0.03 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.35) / 0.15;
          patternPrice = patternStartPrice * (0.97 - 0.03 * phase);
        } else if (progress < 0.65) {
          const phase = (progress - 0.5) / 0.15;
          patternPrice = patternStartPrice * (0.94 + 0.02 * phase);
        } else if (progress < 0.8) {
          const phase = (progress - 0.65) / 0.15;
          patternPrice = patternStartPrice * (0.96 - 0.02 * phase);
        } else {
          const phase = (progress - 0.8) / 0.2;
          patternPrice = patternStartPrice * 0.94 + (patternTargetPrice - patternStartPrice * 0.94) * phase;
        }
        break;
      }

      case 'triple_top': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 + 0.06 * (progress / 0.2));
        } else if (progress < 0.35) {
          const phase = (progress - 0.2) / 0.15;
          patternPrice = patternStartPrice * (1.06 - 0.03 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.35) / 0.15;
          patternPrice = patternStartPrice * (1.03 + 0.03 * phase);
        } else if (progress < 0.65) {
          const phase = (progress - 0.5) / 0.15;
          patternPrice = patternStartPrice * (1.06 - 0.02 * phase);
        } else if (progress < 0.8) {
          const phase = (progress - 0.65) / 0.15;
          patternPrice = patternStartPrice * (1.04 + 0.02 * phase);
        } else {
          const phase = (progress - 0.8) / 0.2;
          patternPrice = patternStartPrice * 1.06 + (patternTargetPrice - patternStartPrice * 1.06) * phase;
        }
        break;
      }

      // === HEAD AND SHOULDERS ===
      case 'head_and_shoulders': {
        if (progress < 0.15) {
          patternPrice = patternStartPrice * (1 + 0.03 * (progress / 0.15));
        } else if (progress < 0.3) {
          const phase = (progress - 0.15) / 0.15;
          patternPrice = patternStartPrice * (1.03 - 0.02 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.3) / 0.2;
          patternPrice = patternStartPrice * (1.01 + 0.05 * Math.sin(phase * Math.PI));
        } else if (progress < 0.65) {
          const phase = (progress - 0.5) / 0.15;
          patternPrice = patternStartPrice * (1.01 + 0.02 * phase);
        } else if (progress < 0.8) {
          const phase = (progress - 0.65) / 0.15;
          patternPrice = patternStartPrice * (1.03 - 0.03 * phase);
        } else {
          const phase = (progress - 0.8) / 0.2;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'inverse_head_and_shoulders': {
        if (progress < 0.15) {
          patternPrice = patternStartPrice * (1 - 0.03 * (progress / 0.15));
        } else if (progress < 0.3) {
          const phase = (progress - 0.15) / 0.15;
          patternPrice = patternStartPrice * (0.97 + 0.02 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.3) / 0.2;
          patternPrice = patternStartPrice * (0.99 - 0.05 * Math.sin(phase * Math.PI));
        } else if (progress < 0.65) {
          const phase = (progress - 0.5) / 0.15;
          patternPrice = patternStartPrice * (0.99 - 0.02 * phase);
        } else if (progress < 0.8) {
          const phase = (progress - 0.65) / 0.15;
          patternPrice = patternStartPrice * (0.97 + 0.03 * phase);
        } else {
          const phase = (progress - 0.8) / 0.2;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      // === WEDGES ===
      case 'rising_wedge': {
        if (progress < 0.75) {
          const trend = progress * 0.04;
          const oscillation = Math.sin(progress * Math.PI * 4) * 0.015 * (1 - progress);
          patternPrice = patternStartPrice * (1 + trend + oscillation);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice * 1.04 + (patternTargetPrice - patternStartPrice * 1.04) * phase;
        }
        break;
      }

      case 'falling_wedge': {
        if (progress < 0.75) {
          const trend = progress * -0.04;
          const oscillation = Math.sin(progress * Math.PI * 4) * 0.015 * (1 - progress);
          patternPrice = patternStartPrice * (1 + trend + oscillation);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice * 0.96 + (patternTargetPrice - patternStartPrice * 0.96) * phase;
        }
        break;
      }

      // === FLAGS ===
      case 'bull_flag': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 + 0.04 * (progress / 0.2));
        } else if (progress < 0.7) {
          const phase = (progress - 0.2) / 0.5;
          const oscillation = Math.sin(phase * Math.PI * 3) * 0.01;
          patternPrice = patternStartPrice * (1.04 - 0.02 * phase + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 1.02 + (patternTargetPrice - patternStartPrice * 1.02) * phase;
        }
        break;
      }

      case 'bear_flag': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 - 0.04 * (progress / 0.2));
        } else if (progress < 0.7) {
          const phase = (progress - 0.2) / 0.5;
          const oscillation = Math.sin(phase * Math.PI * 3) * 0.01;
          patternPrice = patternStartPrice * (0.96 + 0.02 * phase + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 0.98 + (patternTargetPrice - patternStartPrice * 0.98) * phase;
        }
        break;
      }

      // === PENNANTS ===
      case 'bull_pennant': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 + 0.05 * (progress / 0.2));
        } else if (progress < 0.7) {
          const phase = (progress - 0.2) / 0.5;
          const oscillation = Math.sin(phase * Math.PI * 4) * 0.015 * (1 - phase);
          patternPrice = patternStartPrice * 1.05 * (1 + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 1.05 + (patternTargetPrice - patternStartPrice * 1.05) * phase;
        }
        break;
      }

      case 'bear_pennant': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 - 0.05 * (progress / 0.2));
        } else if (progress < 0.7) {
          const phase = (progress - 0.2) / 0.5;
          const oscillation = Math.sin(phase * Math.PI * 4) * 0.015 * (1 - phase);
          patternPrice = patternStartPrice * 0.95 * (1 + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 0.95 + (patternTargetPrice - patternStartPrice * 0.95) * phase;
        }
        break;
      }

      // === CHANNELS ===
      case 'ascending_channel': {
        const trend = progress * 0.03;
        const oscillation = Math.sin(progress * Math.PI * 6) * 0.01;
        patternPrice = patternStartPrice * (1 + trend + oscillation);
        break;
      }

      case 'descending_channel': {
        const trend = progress * -0.03;
        const oscillation = Math.sin(progress * Math.PI * 6) * 0.01;
        patternPrice = patternStartPrice * (1 + trend + oscillation);
        break;
      }

      case 'horizontal_channel': {
        const oscillation = Math.sin(progress * Math.PI * 8) * 0.02;
        patternPrice = patternStartPrice * (1 + oscillation);
        break;
      }

      // === CUP AND HANDLE ===
      case 'cup_and_handle': {
        if (progress < 0.5) {
          const cupPhase = progress / 0.5;
          const cupDepth = 0.08 * Math.sin(cupPhase * Math.PI);
          patternPrice = patternStartPrice * (1 - cupDepth);
        } else if (progress < 0.7) {
          const handlePhase = (progress - 0.5) / 0.2;
          patternPrice = patternStartPrice * (1 - 0.02 * Math.sin(handlePhase * Math.PI));
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'inverse_cup_and_handle': {
        if (progress < 0.5) {
          const cupPhase = progress / 0.5;
          const cupHeight = 0.08 * Math.sin(cupPhase * Math.PI);
          patternPrice = patternStartPrice * (1 + cupHeight);
        } else if (progress < 0.7) {
          const handlePhase = (progress - 0.5) / 0.2;
          patternPrice = patternStartPrice * (1 + 0.02 * Math.sin(handlePhase * Math.PI));
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      // === RECTANGLES ===
      case 'rectangle_bullish':
      case 'rectangle_bearish': {
        if (progress < 0.75) {
          const oscillation = Math.sin(progress * Math.PI * 4) * 0.02;
          patternPrice = patternStartPrice * (1 + oscillation);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'rounding_bottom': {
        if (progress < 0.7) {
          const curve = Math.cos(progress / 0.7 * Math.PI);
          patternPrice = patternStartPrice * (1 - 0.06 * (1 - curve) / 2);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 0.97 + (patternTargetPrice - patternStartPrice * 0.97) * phase;
        }
        break;
      }

      // === HARMONIC PATTERNS ===
      case 'gartley_bullish': {
        if (progress < 0.236) {
          patternPrice = patternStartPrice * (1 - 0.618 * 0.05 * (progress / 0.236));
        } else if (progress < 0.382) {
          const phase = (progress - 0.236) / 0.146;
          patternPrice = patternStartPrice * (0.969 + 0.886 * 0.031 * phase);
        } else if (progress < 0.618) {
          const phase = (progress - 0.382) / 0.236;
          patternPrice = patternStartPrice * (0.996 - 0.786 * 0.031 * phase);
        } else if (progress < 0.786) {
          const phase = (progress - 0.618) / 0.168;
          patternPrice = patternStartPrice * (0.972 + 0.05 * phase);
        } else {
          const phase = (progress - 0.786) / 0.214;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'gartley_bearish': {
        if (progress < 0.236) {
          patternPrice = patternStartPrice * (1 + 0.618 * 0.05 * (progress / 0.236));
        } else if (progress < 0.382) {
          const phase = (progress - 0.236) / 0.146;
          patternPrice = patternStartPrice * (1.031 - 0.886 * 0.031 * phase);
        } else if (progress < 0.618) {
          const phase = (progress - 0.382) / 0.236;
          patternPrice = patternStartPrice * (1.004 + 0.786 * 0.031 * phase);
        } else if (progress < 0.786) {
          const phase = (progress - 0.618) / 0.168;
          patternPrice = patternStartPrice * (1.028 - 0.05 * phase);
        } else {
          const phase = (progress - 0.786) / 0.214;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'butterfly_bullish':
      case 'butterfly_bearish': {
        const isBullish = currentPattern === 'butterfly_bullish';
        const dir = isBullish ? -1 : 1;
        if (progress < 0.236) {
          patternPrice = patternStartPrice * (1 + dir * 0.786 * 0.06 * (progress / 0.236));
        } else if (progress < 0.5) {
          const phase = (progress - 0.236) / 0.264;
          patternPrice = patternStartPrice * (1 + dir * 0.047 * (1 - 0.886 * phase));
        } else if (progress < 0.786) {
          const phase = (progress - 0.5) / 0.286;
          patternPrice = patternStartPrice * (1 + dir * 0.005 + dir * 1.27 * 0.047 * phase);
        } else {
          const phase = (progress - 0.786) / 0.214;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'bat_bullish':
      case 'bat_bearish': {
        const isBullish = currentPattern === 'bat_bullish';
        const dir = isBullish ? -1 : 1;
        if (progress < 0.382) {
          patternPrice = patternStartPrice * (1 + dir * 0.382 * 0.04 * (progress / 0.382));
        } else if (progress < 0.5) {
          const phase = (progress - 0.382) / 0.118;
          patternPrice = patternStartPrice * (1 + dir * 0.015 * (1 - 0.886 * phase));
        } else if (progress < 0.886) {
          const phase = (progress - 0.5) / 0.386;
          patternPrice = patternStartPrice * (1 + dir * 0.002 + dir * 0.886 * 0.04 * phase);
        } else {
          const phase = (progress - 0.886) / 0.114;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'crab_bullish':
      case 'crab_bearish': {
        const isBullish = currentPattern === 'crab_bullish';
        const dir = isBullish ? -1 : 1;
        if (progress < 0.382) {
          patternPrice = patternStartPrice * (1 + dir * 0.618 * 0.06 * (progress / 0.382));
        } else if (progress < 0.618) {
          const phase = (progress - 0.382) / 0.236;
          patternPrice = patternStartPrice * (1 + dir * 0.037 * (1 - 0.886 * phase));
        } else if (progress < 0.886) {
          const phase = (progress - 0.618) / 0.268;
          patternPrice = patternStartPrice * (1 + dir * 0.004 + dir * 1.618 * 0.037 * phase);
        } else {
          const phase = (progress - 0.886) / 0.114;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      // === REVERSAL & MOMENTUM ===
      case 'support_bounce':
      case 'resistance_rejection': {
        const eased = Math.sin(progress * Math.PI / 2);
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      case 'breakout_up':
      case 'breakout_down': {
        if (progress < 0.6) {
          const amplitude = 0.01;
          patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 8) * amplitude);
        } else {
          const phase = (progress - 0.6) / 0.4;
          const acceleration = phase * phase;
          patternPrice = patternStartPrice + totalMove * acceleration;
        }
        break;
      }

      case 'fakeout_up': {
        if (progress < 0.3) {
          patternPrice = patternStartPrice * (1 + 0.04 * (progress / 0.3));
        } else if (progress < 0.5) {
          const phase = (progress - 0.3) / 0.2;
          patternPrice = patternStartPrice * (1.04 - 0.01 * phase);
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 1.03 + (patternTargetPrice - patternStartPrice * 1.03) * phase;
        }
        break;
      }

      case 'fakeout_down': {
        if (progress < 0.3) {
          patternPrice = patternStartPrice * (1 - 0.04 * (progress / 0.3));
        } else if (progress < 0.5) {
          const phase = (progress - 0.3) / 0.2;
          patternPrice = patternStartPrice * (0.96 + 0.01 * phase);
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 0.97 + (patternTargetPrice - patternStartPrice * 0.97) * phase;
        }
        break;
      }

      case 'v_bottom': {
        if (progress < 0.5) {
          patternPrice = patternStartPrice * (1 - 0.06 * (progress / 0.5));
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 0.94 + (patternTargetPrice - patternStartPrice * 0.94) * phase;
        }
        break;
      }

      case 'v_top': {
        if (progress < 0.5) {
          patternPrice = patternStartPrice * (1 + 0.06 * (progress / 0.5));
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 1.06 + (patternTargetPrice - patternStartPrice * 1.06) * phase;
        }
        break;
      }

      // === CONSOLIDATION ===
      case 'consolidation': {
        const oscillation = Math.sin(progress * Math.PI * 10) * 0.01 * (1 - progress * 0.5);
        patternPrice = patternStartPrice * (1 + oscillation);
        break;
      }

      case 'accumulation': {
        if (progress < 0.7) {
          const oscillation = Math.sin(progress * Math.PI * 6) * 0.015;
          patternPrice = patternStartPrice * (1 + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'distribution': {
        if (progress < 0.7) {
          const oscillation = Math.sin(progress * Math.PI * 6) * 0.015;
          patternPrice = patternStartPrice * (1 + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'range_expansion': {
        if (progress < 0.6) {
          const oscillation = Math.sin(progress * Math.PI * 5) * 0.01;
          patternPrice = patternStartPrice * (1 + oscillation);
        } else {
          const phase = (progress - 0.6) / 0.4;
          const eased = phase * phase;
          patternPrice = patternStartPrice + totalMove * eased;
        }
        break;
      }

      case 'squeeze_breakout': {
        if (progress < 0.8) {
          const oscillation = Math.sin(progress * Math.PI * 8) * 0.01 * (1 - progress);
          patternPrice = patternStartPrice * (1 + oscillation);
        } else {
          const phase = (progress - 0.8) / 0.2;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'volatility_contraction': {
        const oscillation = Math.sin(progress * Math.PI * 12) * 0.02 * (1 - progress);
        patternPrice = patternStartPrice * (1 + oscillation);
        if (progress > 0.9) {
          const phase = (progress - 0.9) / 0.1;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      default:
        patternPrice = patternStartPrice;
    }
    
    // Apply fakeout price calculation if fakeout is triggered
    if (isFakeout) {
      patternPrice = AntiExploitEngine.calculateFakeoutPrice(state, patternPrice);
    }
    
    const noiseAmount = patternPrice * noise * 0.003;
    return patternPrice + noiseAmount;
  }

  static updatePatternState(state: PatternState, currentPrice: number): PatternState {
    const newProgress = state.patternProgress + (100 / state.patternDuration);
    
    let phase: 'setup' | 'trigger' | 'execution' | 'completion' = 'setup';
    if (newProgress > 25) phase = 'trigger';
    if (newProgress > 60) phase = 'execution';
    if (newProgress > 90) phase = 'completion';
    
    const priceHistory = [...state.priceHistory, currentPrice].slice(-100);
    
    return {
      ...state,
      patternProgress: newProgress,
      patternPhase: phase,
      priceHistory,
    };
  }
}

// ============== MATH UTILITIES ==============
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

// ============== DYNAMIC SPREAD ORDER BOOK BUILDER ==============
class DynamicSpreadOrderBook {
  /**
   * Build order book using tight spread formula
   * NEW: Uses fixed 0.1% spread each side with deviation guard
   */
  static build(
    lastTradedPrice: number,
    sentiment: number,
    volatility: number,
    priceHistory: number[],
    inventory: number = 0
  ): { buyOrders: any[]; sellOrders: any[]; spreadParams: any } {
    const buyOrders: any[] = [];
    const sellOrders: any[] = [];
    
    // Calculate spread parameters (now uses tight spread if enabled)
    const spreadParams = AvellanedaStoikovEngine.calculateSpreadParameters(
      lastTradedPrice * 0.9999,
      lastTradedPrice * 1.0001,
      inventory,
      priceHistory,
      sentiment
    );
    
    // Safety switch - stop if spread too wide
    if (spreadParams.shouldStop) {
      console.log(`[OrderBook] SAFETY STOP - Spread too wide, returning empty book`);
      return { buyOrders: [], sellOrders: [], spreadParams };
    }
    
    const tickSize = Math.max(SPREAD_CONFIG.TICK_SIZE, lastTradedPrice * 0.00001);
    
    // ===== NEW: Use tight spread quotes if enabled =====
    let bestBid: number;
    let bestAsk: number;
    
    if (SPREAD_CONFIG.TIGHT_SPREAD_ENABLED) {
      const tightQuotes = AvellanedaStoikovEngine.calculateTightQuotes(lastTradedPrice);
      bestBid = roundToTick(tightQuotes.bidPrice, tickSize);
      bestAsk = roundToTick(tightQuotes.askPrice, tickSize);
    } else {
      bestBid = roundToTick(spreadParams.bidPrice, tickSize);
      bestAsk = roundToTick(spreadParams.askPrice, tickSize);
    }
    
    // ===== DEVIATION GUARD: Clamp best bid/ask within bounds =====
    const maxAllowedPrice = lastTradedPrice * (1 + SPREAD_CONFIG.MAX_GAP_PERCENT);
    const minAllowedPrice = lastTradedPrice * (1 - SPREAD_CONFIG.MAX_GAP_PERCENT);
    
    bestBid = Math.max(minAllowedPrice, Math.min(bestBid, maxAllowedPrice));
    bestAsk = Math.max(minAllowedPrice, Math.min(bestAsk, maxAllowedPrice));
    
    // Adjust level increment (tighter for tight spread mode)
    const levelIncrement = lastTradedPrice * SPREAD_CONFIG.LEVEL_INCREMENT_PERCENT * (1 + volatility * 3);
    
    // Build order levels
    for (let i = 0; i < SPREAD_CONFIG.LEVELS_PER_SIDE; i++) {
      const depth = i * levelIncrement;
      
      // Exponential decay for order sizes at deeper levels
      const baseSizeMultiplier = Math.exp(-i * 0.05) * (0.7 + Math.random() * 0.6);
      
      // Inventory-based bias
      const inventoryBias = Math.tanh(inventory / 5000);
      const buyBias = 1 + sentiment * 0.2 - inventoryBias * 0.3;
      const sellBias = 1 - sentiment * 0.2 + inventoryBias * 0.3;
      
      // Volatility increases order sizes
      const volMultiplier = 1 + volatility * 2;
      
      let buyPrice = roundToTick(bestBid - depth, tickSize);
      let sellPrice = roundToTick(bestAsk + depth, tickSize);
      
      // ===== DEVIATION GUARD: Skip orders outside bounds =====
      if (!AvellanedaStoikovEngine.isOrderWithinBounds(buyPrice, lastTradedPrice) && i < 5) {
        buyPrice = roundToTick(minAllowedPrice, tickSize);
      }
      if (!AvellanedaStoikovEngine.isOrderWithinBounds(sellPrice, lastTradedPrice) && i < 5) {
        sellPrice = roundToTick(maxAllowedPrice, tickSize);
      }
      
      // Calculate USD amounts
      const baseUsd = SPREAD_CONFIG.BASE_ORDER_USD * baseSizeMultiplier * volMultiplier;
      
      // Ensure minimum order size
      const buyUsd = Math.max(SPREAD_CONFIG.MIN_ORDER_USD, baseUsd * buyBias);
      const sellUsd = Math.max(SPREAD_CONFIG.MIN_ORDER_USD, baseUsd * sellBias);
      
      const buyAmount = buyUsd / buyPrice;
      const sellAmount = sellUsd / sellPrice;
      
      // More orders at tighter levels
      const ordersAtLevel = i < 5 ? 3 : (i < 15 ? 2 : 1);
      
      for (let j = 0; j < ordersAtLevel; j++) {
        const priceJitter = (Math.random() - 0.5) * tickSize * 0.5;
        const sizeJitter = 0.8 + Math.random() * 0.4;
        
        const finalBuyPrice = roundToTick(buyPrice + priceJitter, tickSize);
        const finalSellPrice = roundToTick(sellPrice + priceJitter, tickSize);
        
        // Only add orders within deviation bounds
        if (AvellanedaStoikovEngine.isOrderWithinBounds(finalBuyPrice, lastTradedPrice) || i >= 5) {
          buyOrders.push({
            user_id: VIRTUAL_BOT_IDS[(i + j) % VIRTUAL_BOT_IDS.length],
            side: 'buy',
            order_type: 'limit',
            price: finalBuyPrice,
            amount: buyAmount * sizeJitter,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
        }
        
        if (AvellanedaStoikovEngine.isOrderWithinBounds(finalSellPrice, lastTradedPrice) || i >= 5) {
          sellOrders.push({
            user_id: VIRTUAL_BOT_IDS[(i + j + 5) % VIRTUAL_BOT_IDS.length],
            side: 'sell',
            order_type: 'limit',
            price: finalSellPrice,
            amount: sellAmount * sizeJitter,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
        }
      }
    }
    
    // Add whale orders at deeper levels
    for (let i = 0; i < 3; i++) {
      const whaleDepth = (15 + i * 5) * levelIncrement;
      const whaleSize = SPREAD_CONFIG.BASE_ORDER_USD * SPREAD_CONFIG.WHALE_MULTIPLIER / lastTradedPrice;
      
      buyOrders.push({
        user_id: VIRTUAL_BOT_IDS[0],
        side: 'buy',
        order_type: 'limit',
        price: roundToTick(bestBid - whaleDepth, tickSize),
        amount: whaleSize * (0.8 + Math.random() * 0.4),
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
      
      sellOrders.push({
        user_id: VIRTUAL_BOT_IDS[1],
        side: 'sell',
        order_type: 'limit',
        price: roundToTick(bestAsk + whaleDepth, tickSize),
        amount: whaleSize * (0.8 + Math.random() * 0.4),
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
    }
    
    // Sort orders by price
    buyOrders.sort((a, b) => b.price - a.price);
    sellOrders.sort((a, b) => a.price - b.price);
    
    return { buyOrders, sellOrders, spreadParams };
  }
}

// ============== TRADE GENERATOR ==============
class RealisticTradeGenerator {
  static generateTrades(
    lastPrice: number,
    patternPrice: number,
    sentiment: number,
    volatility: number
  ): any[] {
    const trades: any[] = [];
    const tradeCount = Math.floor(3 + volatility * 10 + Math.random() * 5);
    
    let currentPrice = lastPrice;
    const targetDelta = patternPrice - lastPrice;
    const stepDelta = targetDelta / (tradeCount + 1);
    
    for (let i = 0; i < tradeCount; i++) {
      const noise = gaussianRandom(0, Math.abs(stepDelta) * 0.3);
      currentPrice += stepDelta + noise;
      
      const sizeZ = Math.abs(gaussianRandom(0, 1));
      const baseUsd = Math.max(SPREAD_CONFIG.MIN_ORDER_USD, 20 * Math.exp(sizeZ * 0.7));
      const amount = baseUsd / currentPrice;
      
      const buyProb = 0.5 + sentiment * 0.1;
      const isBuy = Math.random() < buyProb;
      
      const buyerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      let sellerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      while (sellerId === buyerId) {
        sellerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      }
      
      trades.push({
        price: currentPrice,
        amount,
        total: currentPrice * amount,
        buyer_id: isBuy ? buyerId : sellerId,
        seller_id: isBuy ? sellerId : buyerId,
      });
    }
    
    return trades;
  }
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
        'BTC': 'bitcoin',
        'ETH': 'ethereum',
        'SOL': 'solana',
        'DOGE': 'dogecoin',
        'XRP': 'ripple',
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
        console.log(`[Oracle] ${symbol}: $${price}`);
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
      console.log(`[Oracle] EXTREME deviation ${(deviation * 100).toFixed(2)}% - snapping to oracle`);
      return oraclePrice;
    }
    
    if (Math.abs(deviation) > maxDeviation * 0.7) {
      const correction = (oraclePrice - localPrice) * 0.3;
      console.log(`[Oracle] Correcting ${(deviation * 100).toFixed(2)}% deviation`);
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
  inventory: number; // Bot's net inventory position
  lastOrderMidPrice: number; // For order replacement logic
  lastManipulationTime?: number; // Cooldown tracker for manipulation phases
  manipulationPhase?: 'offload' | 'accumulate' | 'neutral'; // Current manipulation phase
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
      
      console.log(`[MM v4 A-S] ${token.symbol} @ $${currentPrice.toFixed(4)}`);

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

      const { data: lastTrade } = await supabase
        .from('trades')
        .select('price')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      const lastTradedPrice = lastTrade ? parseFloat(String(lastTrade.price)) : currentPrice;

      const oraclePrice = await PriceOracle.getGlobalPrice(token.symbol);
      let anchorPrice = PriceOracle.correctPrice(lastTradedPrice, oraclePrice);

      // ===== ANTI-EXPLOIT: Check for pattern interruption =====
      let patternInterrupted = false;
      if (marketState.patternState && marketState.patternState.patternProgress < 100) {
        const progress = marketState.patternState.patternProgress;
        const seed = marketState.patternState.interruptionSeed || Math.random() * 10000;
        
        if (AntiExploitEngine.shouldCancelPattern(progress, seed)) {
          console.log(`[Anti-Exploit] ${token.symbol}: Pattern INTERRUPTED at ${progress.toFixed(0)}%! Selecting new pattern...`);
          patternInterrupted = true;
          marketState.patternState = null;
        }
      }

      // ===== ANTI-EXPLOIT: Check for fakeout trigger =====
      if (marketState.patternState && !marketState.patternState.isFakeout && !patternInterrupted) {
        const { currentPattern, patternProgress } = marketState.patternState;
        
        if (AntiExploitEngine.shouldTriggerFakeout(currentPattern, patternProgress)) {
          console.log(`[Anti-Exploit] ${token.symbol}: FAKEOUT triggered for ${currentPattern}!`);
          marketState.patternState = {
            ...marketState.patternState,
            isFakeout: true,
            fakeoutTriggered: true,
            originalTarget: marketState.patternState.patternTargetPrice,
          };
        }
      }

      // ===== ANTI-EXPLOIT: Detect user exploit attempts =====
      if (marketState.patternState && !patternInterrupted) {
        const exploitAction = await AntiExploitEngine.detectUserExploitAttempt(
          supabase,
          token.id,
          marketState.patternState.currentPattern,
          marketState.patternState.patternProgress
        );
        
        if (exploitAction === 'counter') {
          console.log(`[Anti-Exploit] ${token.symbol}: Counter-action triggered!`);
          const currentPattern = marketState.patternState.currentPattern;
          const isBullish = TAPatternEngine.bullishPatterns.includes(currentPattern);
          
          const oppositePool = isBullish ? TAPatternEngine.bearishPatterns : TAPatternEngine.bullishPatterns;
          const newPattern = oppositePool[Math.floor(Math.random() * oppositePool.length)];
          
          marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, isBullish ? -0.5 : 0.5);
          marketState.patternState.currentPattern = newPattern;
        } else if (exploitAction === 'fakeout') {
          marketState.patternState = {
            ...marketState.patternState,
            isFakeout: true,
            fakeoutTriggered: true,
          };
        }
      }

      // Select new pattern if needed
      if (!marketState.patternState || marketState.patternState.patternProgress >= 100) {
        console.log(`[MM v4] ${token.symbol}: Selecting new TA pattern...`);
        marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, marketState.trend);
        console.log(`[MM v4] ${token.symbol}: Pattern=${marketState.patternState.currentPattern}, Duration=${marketState.patternState.patternDuration}, Target=${(marketState.patternState.patternTargetPrice / anchorPrice * 100 - 100).toFixed(2)}%`);
      }

      const noise = gaussianRandom();
      let patternPrice = TAPatternEngine.calculatePatternPrice(marketState.patternState, noise);
      
      // ===== ANTI-EXPLOIT: Chaos injection =====
      const chaos = AntiExploitEngine.shouldInjectChaos();
      if (chaos.inject && !marketState.patternState.chaosInjected) {
        patternPrice = patternPrice * (1 + chaos.magnitude * chaos.direction);
        marketState.patternState.chaosInjected = true;
        console.log(`[Anti-Exploit] ${token.symbol}: Chaos injected! Price spike: ${(chaos.magnitude * chaos.direction * 100).toFixed(2)}%`);
      } else if (!chaos.inject) {
        if (marketState.patternState.chaosInjected && Math.random() < 0.1) {
          marketState.patternState.chaosInjected = false;
        }
      }
      
      marketState.patternState = TAPatternEngine.updatePatternState(marketState.patternState, patternPrice);

      const priceChange = (patternPrice - anchorPrice) / anchorPrice;
      marketState.sentiment = clamp(marketState.sentiment * 0.9 + priceChange * 5, -1, 1);
      marketState.trend = clamp(marketState.trend * 0.95 + priceChange * 2, -1, 1);
      marketState.volatility = clamp(0.01 + Math.abs(priceChange) * 2, 0.005, 0.1);

      // Calculate A-S volatility from price history
      const priceHistory = marketState.patternState.priceHistory || [patternPrice];
      const asVolatility = AvellanedaStoikovEngine.calculateVolatility(priceHistory);

      // Delete old bot orders
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // Build order book with A-S spread management
      const orderBookAnchor = patternPrice;
      let { buyOrders, sellOrders, spreadParams } = DynamicSpreadOrderBook.build(
        orderBookAnchor,
        marketState.sentiment,
        asVolatility,
        priceHistory,
        marketState.inventory
      );
      
      // ===== INVENTORY MANIPULATION ENGINE =====
      const manipulationPhase = InventoryManipulationEngine.getPhase(marketState.inventory);
      const canManipulate = InventoryManipulationEngine.shouldManipulate(marketState.lastManipulationTime ?? null);
      
      let askAdjustment = 0;
      let bidAdjustment = 0;
      let fomoTrades: any[] = [];
      
      if (canManipulate && manipulationPhase !== 'neutral') {
        marketState.manipulationPhase = manipulationPhase;
        marketState.lastManipulationTime = Date.now();
        
        if (manipulationPhase === 'offload') {
          console.log(`[Manipulation] ${token.symbol}: OFFLOAD phase - Inventory=${marketState.inventory.toFixed(0)}`);
          
          const strategy = InventoryManipulationEngine.generateOffloadStrategy(
            patternPrice,
            marketState.inventory,
            asVolatility
          );
          
          askAdjustment = strategy.askAdjustment;
          
          // Generate FOMO trades to attract retail buyers
          fomoTrades = InventoryManipulationEngine.generateFOMOTrades(
            patternPrice,
            strategy.fakeBuyTrades,
            VIRTUAL_BOT_IDS
          );
          
          console.log(`[Manipulation] ${token.symbol}: Ask adjusted by $${askAdjustment.toFixed(4)}, FOMO trades: ${fomoTrades.length}`);
          
        } else if (manipulationPhase === 'accumulate') {
          console.log(`[Manipulation] ${token.symbol}: ACCUMULATE phase - Inventory=${marketState.inventory.toFixed(0)}`);
          
          const strategy = InventoryManipulationEngine.generateAccumulationStrategy(
            patternPrice,
            marketState.inventory
          );
          
          bidAdjustment = strategy.bidAdjustment;
          
          // Add sell walls to scare retail into selling
          for (const wall of strategy.sellWalls) {
            sellOrders.unshift({
              user_id: VIRTUAL_BOT_IDS[0],
              side: 'sell',
              order_type: 'limit',
              price: wall.price,
              amount: wall.size / wall.price,
              filled_amount: 0,
              is_bot: true,
              status: 'open',
            });
          }
          
          console.log(`[Manipulation] ${token.symbol}: Bid adjusted by $${bidAdjustment.toFixed(4)}, Sell walls: ${strategy.sellWalls.length}`);
        }
        
        // Apply price adjustments to orders
        if (askAdjustment !== 0) {
          sellOrders = sellOrders.map(o => ({ ...o, price: o.price + askAdjustment }));
        }
        if (bidAdjustment !== 0) {
          buyOrders = buyOrders.map(o => ({ ...o, price: o.price + bidAdjustment }));
        }
        
        // Re-sort orders after adjustments
        buyOrders.sort((a, b) => b.price - a.price);
        sellOrders.sort((a, b) => a.price - b.price);
      } else {
        marketState.manipulationPhase = 'neutral';
      }
      
      // Check if we should skip trading due to safety switch
      if (spreadParams.shouldStop) {
        console.log(`[MM v4] ${token.symbol}: SAFETY STOP - Skipping order placement`);
        results.push({
          token: token.symbol,
          pattern: marketState.patternState.currentPattern,
          patternProgress: marketState.patternState.patternProgress,
          safetyStopped: true,
          spreadPercent: spreadParams.spreadPercent,
        });
        continue;
      }
      
      const allOrders = [...buyOrders, ...sellOrders].map(o => ({
        ...o,
        token_id: token.id,
      }));

      if (allOrders.length > 0) {
        const { error } = await supabase.from('orders').insert(allOrders);
        if (!error) {
          totalOrders += allOrders.length;
        } else {
          console.error('[MM v4] Order insert error:', error);
        }
      }

      const bestBid = buyOrders[0]?.price || 0;
      const bestAsk = sellOrders[0]?.price || 0;
      const spreadPct = bestAsk > 0 && bestBid > 0 ? ((bestAsk - bestBid) / orderBookAnchor * 100).toFixed(4) : 'N/A';
      console.log(`[MM v4 A-S] ${token.symbol}: Spread=${spreadPct}%, Bid=$${bestBid.toFixed(4)}, Ask=$${bestAsk.toFixed(4)}, Vol=${(asVolatility * 100).toFixed(2)}%, Inv=${marketState.inventory.toFixed(2)}`);

      // Generate normal trades plus any FOMO trades from manipulation
      const trades = RealisticTradeGenerator.generateTrades(
        anchorPrice,
        patternPrice,
        marketState.sentiment,
        marketState.volatility
      );
      
      // Combine normal trades with FOMO trades (if any)
      const allTrades = [...trades, ...fomoTrades];
      
      let finalPrice = patternPrice;
      
      // Update inventory based on simulated trades (including FOMO trades)
      for (const trade of allTrades) {
        const { error } = await supabase.from('trades').insert({
          token_id: token.id,
          buyer_id: trade.buyer_id,
          seller_id: trade.seller_id,
          price: trade.price,
          amount: trade.amount,
          total: trade.total,
        });
        
        if (!error) {
          totalTrades++;
          finalPrice = trade.price;
          
          // Update inventory: positive when buying, negative when selling
          const isBotBuying = VIRTUAL_BOT_IDS.includes(trade.buyer_id);
          const isBotSelling = VIRTUAL_BOT_IDS.includes(trade.seller_id);
          
          if (isBotBuying && !isBotSelling) {
            marketState.inventory += trade.amount;
          } else if (isBotSelling && !isBotBuying) {
            marketState.inventory -= trade.amount;
          }
        }
      }

      // Mean-revert inventory slowly towards zero
      marketState.inventory = marketState.inventory * 0.995;
      marketState.lastOrderMidPrice = finalPrice;

      const newVolume = parseFloat(String(token.volume_24h || 0)) + 
        allTrades.reduce((sum, t) => sum + t.total, 0);
      
      await supabase
        .from('tokens')
        .update({
          current_price: finalPrice,
          market_price: finalPrice,
          volume_24h: newVolume,
          algorithm_config: {
            ...tokenConfig,
            market_state: marketState,
          },
        })
        .eq('id', token.id);

      const fakeoutStatus = marketState.patternState.isFakeout ? '[FAKEOUT]' : '';
      const manipStatus = marketState.manipulationPhase !== 'neutral' ? `[${marketState.manipulationPhase?.toUpperCase()}]` : '';
      console.log(`[MM v4 A-S] ${token.symbol}: Pattern=${marketState.patternState.currentPattern}(${marketState.patternState.patternProgress.toFixed(0)}%)${fakeoutStatus}${manipStatus}, Trades=${allTrades.length}, FinalPrice=$${finalPrice.toFixed(4)}, Spread=${spreadPct}%`);
      
      results.push({
        token: token.symbol,
        pattern: marketState.patternState.currentPattern,
        patternProgress: marketState.patternState.patternProgress,
        patternDuration: marketState.patternState.patternDuration,
        isFakeout: marketState.patternState.isFakeout || false,
        manipulationPhase: marketState.manipulationPhase,
        sentiment: marketState.sentiment,
        spread: spreadPct,
        spreadPercent: spreadParams.spreadPercent,
        volatility: asVolatility,
        inventory: marketState.inventory,
        reservationPrice: spreadParams.reservationPrice,
        orders: allOrders.length,
        trades: allTrades.length,
        fomoTrades: fomoTrades.length,
        price: finalPrice,
      });
    }

    return new Response(JSON.stringify({ 
      success: true, 
      version: 'v4-avellaneda-stoikov',
      orders: totalOrders, 
      trades: totalTrades,
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    
  } catch (error) {
    console.error('[MM v4] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
