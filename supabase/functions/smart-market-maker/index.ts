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

// ============== RISK MANAGEMENT CONSTANTS ==============
const RISK_CONFIG = {
  // Inventory Management
  TARGET_INVENTORY_RATIO: 0.5, // 50% token, 50% USDT
  MAX_INVENTORY_DEVIATION: 0.3, // Trigger skewing at 20% deviation
  INVENTORY_SKEW_FACTOR: 0.02, // Max 2% price skew for inventory
  
  // Spread Configuration
  MIN_SPREAD: 0.0005, // 0.05% minimum spread
  MAX_SPREAD: 0.02, // 2% maximum spread
  BASE_SPREAD: 0.001, // 0.1% base spread
  
  // Anti-Arbitrage
  MAX_ORACLE_DEVIATION: 0.02, // 2% max deviation from oracle
  ORACLE_CHECK_INTERVAL: 60000, // Check oracle every 60 seconds
  
  // Circuit Breaker
  MAX_DAILY_LOSS_USD: 500, // Stop if daily loss exceeds this
  MAX_HOURLY_LOSS_USD: 100, // Stop if hourly loss exceeds this
  PAUSE_DURATION_MS: 300000, // 5 minutes pause on circuit trip
};

// ============== MATHEMATICAL UTILITIES ==============

function gaussianRandom(mean = 0, stdDev = 1): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z0 * stdDev + mean;
}

function poissonRandom(lambda: number): number {
  let L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// ============== ORACLE PRICE FETCHER ==============
class PriceOracle {
  private static cache: Map<string, { price: number; timestamp: number }> = new Map();
  
  static async getGlobalPrice(symbol: string): Promise<number | null> {
    const cached = this.cache.get(symbol);
    if (cached && Date.now() - cached.timestamp < RISK_CONFIG.ORACLE_CHECK_INTERVAL) {
      return cached.price;
    }
    
    try {
      // Map common symbols to CoinGecko IDs
      const symbolMap: Record<string, string> = {
        'BTC': 'bitcoin',
        'ETH': 'ethereum',
        'SOL': 'solana',
        'DOGE': 'dogecoin',
        'XRP': 'ripple',
        'ADA': 'cardano',
        'DOT': 'polkadot',
        'MATIC': 'matic-network',
        'LINK': 'chainlink',
        'UNI': 'uniswap',
      };
      
      const coinId = symbolMap[symbol.toUpperCase()];
      if (!coinId) {
        // For unknown tokens, return null (no oracle check)
        return null;
      }
      
      const response = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`,
        { headers: { 'Accept': 'application/json' } }
      );
      
      if (!response.ok) {
        console.log(`[Oracle] Failed to fetch ${symbol}: ${response.status}`);
        return null;
      }
      
      const data = await response.json();
      const price = data[coinId]?.usd;
      
      if (price) {
        this.cache.set(symbol, { price, timestamp: Date.now() });
        console.log(`[Oracle] ${symbol} global price: $${price}`);
        return price;
      }
      
      return null;
    } catch (error) {
      console.error(`[Oracle] Error fetching ${symbol}:`, error);
      return null;
    }
  }
  
  static checkArbitrageRisk(localPrice: number, globalPrice: number | null): {
    isRisky: boolean;
    deviation: number;
    suggestedPrice: number;
  } {
    if (!globalPrice) {
      return { isRisky: false, deviation: 0, suggestedPrice: localPrice };
    }
    
    const deviation = (localPrice - globalPrice) / globalPrice;
    const isRisky = Math.abs(deviation) > RISK_CONFIG.MAX_ORACLE_DEVIATION;
    
    // If risky, suggest price closer to oracle
    const suggestedPrice = isRisky 
      ? globalPrice * (1 + Math.sign(deviation) * RISK_CONFIG.MAX_ORACLE_DEVIATION * 0.5)
      : localPrice;
    
    return { isRisky, deviation, suggestedPrice };
  }
}

// ============== INVENTORY MANAGER ==============
interface BotInventory {
  tokenBalance: number;
  usdtBalance: number;
  totalValueUsd: number;
  inventoryRatio: number; // 0-1, where 0.5 is balanced
  skewDirection: 'buy' | 'sell' | 'neutral';
  skewMultiplier: number;
}

class InventoryManager {
  static calculateInventory(
    botHoldings: number,
    currentPrice: number,
    initialUsdtAllocation: number
  ): BotInventory {
    const tokenValueUsd = botHoldings * currentPrice;
    const estimatedUsdtBalance = initialUsdtAllocation - tokenValueUsd; // Simplified
    const totalValueUsd = tokenValueUsd + Math.max(0, estimatedUsdtBalance);
    
    // Calculate inventory ratio (token value / total value)
    const inventoryRatio = totalValueUsd > 0 ? tokenValueUsd / totalValueUsd : 0.5;
    
    // Determine skew direction and magnitude
    const deviation = inventoryRatio - RISK_CONFIG.TARGET_INVENTORY_RATIO;
    let skewDirection: 'buy' | 'sell' | 'neutral' = 'neutral';
    let skewMultiplier = 0;
    
    if (Math.abs(deviation) > RISK_CONFIG.MAX_INVENTORY_DEVIATION * 0.5) {
      if (deviation > 0) {
        // Too much token, encourage selling
        skewDirection = 'sell';
        skewMultiplier = Math.min(1, deviation / RISK_CONFIG.MAX_INVENTORY_DEVIATION);
      } else {
        // Too much USDT, encourage buying
        skewDirection = 'buy';
        skewMultiplier = Math.min(1, Math.abs(deviation) / RISK_CONFIG.MAX_INVENTORY_DEVIATION);
      }
    }
    
    return {
      tokenBalance: botHoldings,
      usdtBalance: Math.max(0, estimatedUsdtBalance),
      totalValueUsd,
      inventoryRatio,
      skewDirection,
      skewMultiplier,
    };
  }
  
  static applyInventorySkew(
    basePrice: number,
    inventory: BotInventory
  ): { bidPrice: number; askPrice: number; bidSizeMultiplier: number; askSizeMultiplier: number } {
    const skewAmount = RISK_CONFIG.INVENTORY_SKEW_FACTOR * inventory.skewMultiplier;
    
    let bidPrice = basePrice;
    let askPrice = basePrice;
    let bidSizeMultiplier = 1;
    let askSizeMultiplier = 1;
    
    if (inventory.skewDirection === 'sell') {
      // Lower prices to encourage selling (we have too much token)
      bidPrice = basePrice * (1 - skewAmount);
      askPrice = basePrice * (1 - skewAmount * 0.5);
      bidSizeMultiplier = 0.5; // Smaller bids
      askSizeMultiplier = 1.5; // Larger asks
    } else if (inventory.skewDirection === 'buy') {
      // Raise prices to encourage buying (we have too much USDT)
      bidPrice = basePrice * (1 + skewAmount * 0.5);
      askPrice = basePrice * (1 + skewAmount);
      bidSizeMultiplier = 1.5; // Larger bids
      askSizeMultiplier = 0.5; // Smaller asks
    }
    
    return { bidPrice, askPrice, bidSizeMultiplier, askSizeMultiplier };
  }
}

// ============== DYNAMIC SPREAD CALCULATOR ==============
class SpreadCalculator {
  static calculateDynamicSpread(
    volatilityRegime: string,
    instantVolatility: number,
    inventory: BotInventory
  ): number {
    // Base spread from volatility
    let spread = RISK_CONFIG.BASE_SPREAD;
    
    // Volatility adjustment
    switch (volatilityRegime) {
      case 'low':
        spread = RISK_CONFIG.BASE_SPREAD * 0.7;
        break;
      case 'medium':
        spread = RISK_CONFIG.BASE_SPREAD;
        break;
      case 'high':
        spread = RISK_CONFIG.BASE_SPREAD * 2;
        break;
      case 'extreme':
        spread = RISK_CONFIG.BASE_SPREAD * 4;
        break;
    }
    
    // Add volatility premium
    spread += instantVolatility * 0.5;
    
    // Inventory risk premium - widen spread when imbalanced
    const inventoryRisk = Math.abs(inventory.inventoryRatio - 0.5) * 2; // 0-1
    spread *= (1 + inventoryRisk * 0.5);
    
    // Clamp to bounds
    return clamp(spread, RISK_CONFIG.MIN_SPREAD, RISK_CONFIG.MAX_SPREAD);
  }
}

// ============== CIRCUIT BREAKER ==============
interface CircuitBreakerState {
  isTripped: boolean;
  tripReason: string | null;
  tripTimestamp: number | null;
  dailyPnL: number;
  hourlyPnL: number;
  lastResetDay: string;
  lastResetHour: number;
}

class CircuitBreaker {
  static checkAndUpdate(
    currentState: CircuitBreakerState,
    tradePnL: number
  ): CircuitBreakerState {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const currentHour = now.getUTCHours();
    
    // Reset daily PnL at start of new day
    let dailyPnL = currentState.dailyPnL;
    let hourlyPnL = currentState.hourlyPnL;
    
    if (today !== currentState.lastResetDay) {
      dailyPnL = 0;
    }
    
    if (currentHour !== currentState.lastResetHour) {
      hourlyPnL = 0;
    }
    
    // Add trade PnL
    dailyPnL += tradePnL;
    hourlyPnL += tradePnL;
    
    // Check if already tripped and if pause duration has passed
    if (currentState.isTripped && currentState.tripTimestamp) {
      const pauseElapsed = Date.now() - currentState.tripTimestamp;
      if (pauseElapsed < RISK_CONFIG.PAUSE_DURATION_MS) {
        return {
          ...currentState,
          dailyPnL,
          hourlyPnL,
          lastResetDay: today,
          lastResetHour: currentHour,
        };
      }
      // Pause expired, reset trip state
    }
    
    // Check circuit breaker conditions
    let isTripped = false;
    let tripReason: string | null = null;
    let tripTimestamp: number | null = null;
    
    if (dailyPnL < -RISK_CONFIG.MAX_DAILY_LOSS_USD) {
      isTripped = true;
      tripReason = `Daily loss exceeded: $${Math.abs(dailyPnL).toFixed(2)}`;
      tripTimestamp = Date.now();
      console.error(`[CIRCUIT BREAKER] TRIPPED: ${tripReason}`);
    } else if (hourlyPnL < -RISK_CONFIG.MAX_HOURLY_LOSS_USD) {
      isTripped = true;
      tripReason = `Hourly loss exceeded: $${Math.abs(hourlyPnL).toFixed(2)}`;
      tripTimestamp = Date.now();
      console.error(`[CIRCUIT BREAKER] TRIPPED: ${tripReason}`);
    }
    
    return {
      isTripped,
      tripReason,
      tripTimestamp,
      dailyPnL,
      hourlyPnL,
      lastResetDay: today,
      lastResetHour: currentHour,
    };
  }
}

// ============== MARKET STATE INTERFACE ==============
interface MarketState {
  sentiment: number;
  sentimentMomentum: number;
  volatilityRegime: 'low' | 'medium' | 'high' | 'extreme';
  instantVolatility: number;
  trendDirection: number;
  trendStrength: number;
  lastLogReturn: number;
  meanReversion: number;
  supportLevel: number;
  resistanceLevel: number;
  lastTradeTimestamp: number;
  tradeIntensity: number;
  // Risk management state
  circuitBreaker: CircuitBreakerState;
  lastOracleCheck: number;
  lastOraclePrice: number | null;
}

// ============== GBM PRICE ENGINE ==============
class GBMPriceEngine {
  private mu: number;
  private sigma: number;
  private dt: number;
  private meanReversionSpeed: number;
  private longTermMean: number;
  
  constructor(initialPrice: number, volatility: number, drift: number = 0) {
    this.mu = drift;
    this.sigma = volatility;
    this.dt = 1 / 1440;
    this.meanReversionSpeed = 0.05;
    this.longTermMean = Math.log(initialPrice);
  }
  
  nextPrice(currentPrice: number, sentiment: number, volatilityMultiplier: number): number {
    const logPrice = Math.log(currentPrice);
    const meanReversion = this.meanReversionSpeed * (this.longTermMean - logPrice) * this.dt;
    const adjustedMu = this.mu + sentiment * 0.05;
    const drift = adjustedMu * this.dt;
    const adjustedSigma = this.sigma * volatilityMultiplier;
    const diffusion = adjustedSigma * Math.sqrt(this.dt) * gaussianRandom();
    const logReturn = meanReversion + drift + diffusion;
    const newLogPrice = logPrice + logReturn;
    return Math.exp(newLogPrice);
  }
  
  microFluctuation(price: number): number {
    const microVol = 0.0001 + Math.random() * 0.0002;
    return price * (1 + gaussianRandom(0, microVol));
  }
}

// ============== SENTIMENT ENGINE ==============
class SentimentEngine {
  static updateSentiment(currentState: MarketState): { sentiment: number; momentum: number } {
    const reversion = -currentState.sentiment * 0.02;
    const randomShock = gaussianRandom(0, 0.05);
    const momentum = currentState.sentimentMomentum * 0.95 + randomShock * 0.3;
    let newSentiment = currentState.sentiment + reversion + momentum;
    
    if (Math.random() < 0.02) {
      newSentiment += gaussianRandom(0, 0.2);
    }
    
    return { sentiment: clamp(newSentiment, -1, 1), momentum };
  }
  
  static getSentimentBias(sentiment: number): { buyBias: number; sellBias: number } {
    const bias = Math.exp(sentiment);
    return { buyBias: bias, sellBias: 1 / bias };
  }
}

// ============== VOLATILITY ENGINE ==============
class VolatilityEngine {
  static updateVolatility(currentState: MarketState, recentPrices: number[]): {
    regime: 'low' | 'medium' | 'high' | 'extreme';
    instantVol: number;
  } {
    if (recentPrices.length < 5) {
      return { regime: 'medium', instantVol: 0.02 };
    }
    
    const logReturns = [];
    for (let i = 1; i < recentPrices.length; i++) {
      logReturns.push(Math.log(recentPrices[i] / recentPrices[i - 1]));
    }
    
    const mean = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
    const variance = logReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / logReturns.length;
    const realizedVol = Math.sqrt(variance);
    
    const persistentVol = currentState.instantVolatility * 0.7 + realizedVol * 0.3;
    let instantVol = persistentVol;
    
    if (Math.random() < 0.05) {
      instantVol *= 1 + Math.abs(gaussianRandom(0, 0.5));
    }
    
    instantVol = clamp(instantVol, 0.005, 0.15);
    
    let regime: 'low' | 'medium' | 'high' | 'extreme';
    if (instantVol < 0.015) regime = 'low';
    else if (instantVol < 0.035) regime = 'medium';
    else if (instantVol < 0.07) regime = 'high';
    else regime = 'extreme';
    
    return { regime, instantVol };
  }
}

// ============== RISK-AWARE ORDER BOOK BUILDER ==============
class OrderBookBuilder {
  static buildDenseOrderBook(
    midPrice: number,
    marketState: MarketState,
    tokenConfig: any,
    inventory: BotInventory,
    dynamicSpread: number
  ): { buyOrders: any[]; sellOrders: any[] } {
    const buyOrders: any[] = [];
    const sellOrders: any[] = [];
    
    const botAggression = tokenConfig.bot_aggression || 1.0;
    
    // Apply inventory skew to prices
    const { bidPrice, askPrice, bidSizeMultiplier, askSizeMultiplier } = 
      InventoryManager.applyInventorySkew(midPrice, inventory);
    
    // Get sentiment biases
    const { buyBias, sellBias } = SentimentEngine.getSentimentBias(marketState.sentiment);
    
    // === TIGHT SPREAD ZONE ===
    const tightLevels = 15;
    const tightSpacing = dynamicSpread / tightLevels;
    
    for (let i = 0; i < tightLevels; i++) {
      const depth = (i + 1) * tightSpacing;
      const sizeZ = Math.abs(gaussianRandom(0, 1));
      const baseSize = this.normalDistributedSize(midPrice, sizeZ, botAggression);
      
      // Buy order (with inventory skew)
      const buyOrderPrice = bidPrice * (1 - depth);
      buyOrders.push(this.createOrder(
        'buy',
        buyOrderPrice,
        baseSize * buyBias * bidSizeMultiplier * (0.8 + Math.random() * 0.4),
        VIRTUAL_BOT_IDS[i % VIRTUAL_BOT_IDS.length]
      ));
      
      // Sell order (with inventory skew)
      const sellOrderPrice = askPrice * (1 + depth);
      sellOrders.push(this.createOrder(
        'sell',
        sellOrderPrice,
        baseSize * sellBias * askSizeMultiplier * (0.8 + Math.random() * 0.4),
        VIRTUAL_BOT_IDS[(i + 5) % VIRTUAL_BOT_IDS.length]
      ));
    }
    
    // === DEPTH ZONE ===
    const depthLevels = [
      { start: dynamicSpread, count: 10, spacing: 0.002 },
      { start: dynamicSpread + 0.02, count: 8, spacing: 0.004 },
      { start: dynamicSpread + 0.05, count: 6, spacing: 0.008 },
    ];
    
    for (const level of depthLevels) {
      for (let i = 0; i < level.count; i++) {
        const depth = level.start + i * level.spacing;
        const sizeMultiplier = 1 + (depth * 10);
        const sizeZ = Math.abs(gaussianRandom(0, 1.2));
        const baseSize = this.normalDistributedSize(midPrice, sizeZ, botAggression) * sizeMultiplier;
        const offset = (Math.random() - 0.5) * level.spacing * 0.3;
        
        buyOrders.push(this.createOrder(
          'buy',
          bidPrice * (1 - depth + offset),
          baseSize * buyBias * bidSizeMultiplier,
          VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)]
        ));
        
        sellOrders.push(this.createOrder(
          'sell',
          askPrice * (1 + depth + offset),
          baseSize * sellBias * askSizeMultiplier,
          VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)]
        ));
      }
    }
    
    // === WHALE ORDERS ===
    if (Math.random() < 0.3) {
      // Bias whale orders toward rebalancing
      let whaleSide: 'buy' | 'sell';
      if (inventory.skewDirection === 'sell') {
        whaleSide = Math.random() < 0.7 ? 'sell' : 'buy';
      } else if (inventory.skewDirection === 'buy') {
        whaleSide = Math.random() < 0.7 ? 'buy' : 'sell';
      } else {
        whaleSide = Math.random() < 0.5 ? 'buy' : 'sell';
      }
      
      const whaleDepth = 0.01 + Math.random() * 0.03;
      const whaleSize = this.normalDistributedSize(midPrice, 3, botAggression) * 5;
      
      if (whaleSide === 'buy') {
        buyOrders.push(this.createOrder('buy', bidPrice * (1 - whaleDepth), whaleSize, VIRTUAL_BOT_IDS[0]));
      } else {
        sellOrders.push(this.createOrder('sell', askPrice * (1 + whaleDepth), whaleSize, VIRTUAL_BOT_IDS[1]));
      }
    }
    
    // === SUPPORT/RESISTANCE WALLS ===
    const priceRange = (marketState.resistanceLevel - marketState.supportLevel) / midPrice;
    
    if (midPrice < marketState.supportLevel * 1.02 && priceRange > 0.01) {
      const wallSize = this.normalDistributedSize(midPrice, 2.5, botAggression) * 10;
      buyOrders.push(this.createOrder('buy', marketState.supportLevel * 0.998, wallSize, VIRTUAL_BOT_IDS[0]));
    }
    
    if (midPrice > marketState.resistanceLevel * 0.98 && priceRange > 0.01) {
      const wallSize = this.normalDistributedSize(midPrice, 2.5, botAggression) * 10;
      sellOrders.push(this.createOrder('sell', marketState.resistanceLevel * 1.002, wallSize, VIRTUAL_BOT_IDS[1]));
    }
    
    return { buyOrders, sellOrders };
  }
  
  private static normalDistributedSize(price: number, z: number, aggression: number): number {
    const baseUsd = 20 * aggression;
    const sizeUsd = baseUsd * Math.exp(z * 0.8);
    return sizeUsd / price;
  }
  
  private static createOrder(side: string, price: number, amount: number, botId: string): any {
    return {
      user_id: botId,
      side,
      order_type: 'limit',
      price,
      amount,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    };
  }
}

// ============== TRADE EXECUTOR ==============
class TradeExecutor {
  static generateTrades(
    midPrice: number,
    marketState: MarketState,
    tokenConfig: any,
    inventory: BotInventory
  ): any[] {
    const trades: any[] = [];
    
    let baseIntensity = 3;
    switch (marketState.volatilityRegime) {
      case 'low': baseIntensity = 2; break;
      case 'medium': baseIntensity = 4; break;
      case 'high': baseIntensity = 6; break;
      case 'extreme': baseIntensity = 10; break;
    }
    
    baseIntensity *= 1 + Math.abs(marketState.sentiment) * 0.5;
    
    const tradeCount = poissonRandom(baseIntensity);
    let lastPrice = midPrice;
    
    for (let i = 0; i < tradeCount; i++) {
      const microMove = gaussianRandom(0, marketState.instantVolatility * 0.3);
      const tradePrice = lastPrice * (1 + microMove);
      
      const sizeZ = Math.abs(gaussianRandom(0, 1));
      const baseUsd = 15 * (tokenConfig.bot_aggression || 1);
      const tradeUsd = baseUsd * Math.exp(sizeZ * 0.7);
      const tradeAmount = tradeUsd / tradePrice;
      
      // Direction biased by sentiment AND inventory
      let buyProb = 0.5 + marketState.sentiment * 0.15;
      
      // Inventory bias: if we have too much token, more sells; too much USDT, more buys
      if (inventory.skewDirection === 'sell') {
        buyProb -= 0.15 * inventory.skewMultiplier;
      } else if (inventory.skewDirection === 'buy') {
        buyProb += 0.15 * inventory.skewMultiplier;
      }
      
      buyProb = clamp(buyProb, 0.2, 0.8);
      const isBuy = Math.random() < buyProb;
      
      const buyerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      let sellerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      while (sellerId === buyerId) {
        sellerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      }
      
      trades.push({
        price: tradePrice,
        amount: tradeAmount,
        total: tradePrice * tradeAmount,
        buyer_id: isBuy ? buyerId : sellerId,
        seller_id: isBuy ? sellerId : buyerId,
      });
      
      lastPrice = tradePrice;
    }
    
    return trades;
  }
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
      console.log('[MM v2] No active tokens');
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
      
      console.log(`[MM v2] ${token.symbol} @ $${currentPrice.toFixed(8)}`);

      // === LOAD MARKET STATE (with proper defaults) ===
      const defaultCircuitBreaker: CircuitBreakerState = {
        isTripped: false,
        tripReason: null,
        tripTimestamp: null,
        dailyPnL: 0,
        hourlyPnL: 0,
        lastResetDay: new Date().toISOString().split('T')[0],
        lastResetHour: new Date().getUTCHours(),
      };
      
      const savedState = tokenConfig.market_state || {};
      
      let marketState: MarketState = {
        sentiment: savedState.sentiment ?? 0,
        sentimentMomentum: savedState.sentimentMomentum ?? 0,
        volatilityRegime: savedState.volatilityRegime ?? 'medium',
        instantVolatility: savedState.instantVolatility ?? 0.02,
        trendDirection: savedState.trendDirection ?? 0,
        trendStrength: savedState.trendStrength ?? 0,
        lastLogReturn: savedState.lastLogReturn ?? 0,
        meanReversion: savedState.meanReversion ?? 0,
        supportLevel: savedState.supportLevel ?? currentPrice * 0.9,
        resistanceLevel: savedState.resistanceLevel ?? currentPrice * 1.1,
        lastTradeTimestamp: savedState.lastTradeTimestamp ?? Date.now(),
        tradeIntensity: savedState.tradeIntensity ?? 3,
        circuitBreaker: savedState.circuitBreaker ? {
          ...defaultCircuitBreaker,
          ...savedState.circuitBreaker,
        } : defaultCircuitBreaker,
        lastOracleCheck: savedState.lastOracleCheck ?? 0,
        lastOraclePrice: savedState.lastOraclePrice ?? null,
      };

      // === CHECK CIRCUIT BREAKER ===
      if (marketState.circuitBreaker?.isTripped) {
        const pauseRemaining = RISK_CONFIG.PAUSE_DURATION_MS - 
          (Date.now() - (marketState.circuitBreaker.tripTimestamp || 0));
        
        if (pauseRemaining > 0) {
          console.log(`[MM v2] ${token.symbol} PAUSED: ${marketState.circuitBreaker.tripReason}. Resumes in ${Math.ceil(pauseRemaining / 1000)}s`);
          results.push({ token: token.symbol, status: 'paused', reason: marketState.circuitBreaker.tripReason });
          continue;
        }
        
        // Reset circuit breaker
        marketState.circuitBreaker.isTripped = false;
        marketState.circuitBreaker.tripReason = null;
        console.log(`[MM v2] ${token.symbol} resuming after pause`);
      }

      // === ORACLE CHECK ===
      let priceToUse = currentPrice;
      const globalPrice = await PriceOracle.getGlobalPrice(token.symbol);
      const { isRisky, deviation, suggestedPrice } = PriceOracle.checkArbitrageRisk(currentPrice, globalPrice);
      
      if (isRisky) {
        console.warn(`[MM v2] ${token.symbol} ARBITRAGE RISK: ${(deviation * 100).toFixed(2)}% from oracle. Adjusting price.`);
        priceToUse = suggestedPrice;
      }
      
      marketState.lastOraclePrice = globalPrice;
      marketState.lastOracleCheck = Date.now();

      // === GET RECENT DATA ===
      const { data: recentTrades } = await supabase
        .from('trades')
        .select('price, created_at')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(100);
      
      const recentPrices = recentTrades?.map(t => parseFloat(String(t.price))) || [currentPrice];

      // === UPDATE SENTIMENT ===
      const { sentiment, momentum } = SentimentEngine.updateSentiment(marketState);
      marketState.sentiment = sentiment;
      marketState.sentimentMomentum = momentum;

      // === UPDATE VOLATILITY ===
      const { regime, instantVol } = VolatilityEngine.updateVolatility(marketState, recentPrices);
      marketState.volatilityRegime = regime;
      marketState.instantVolatility = instantVol;

      // === UPDATE SUPPORT/RESISTANCE ===
      if (recentPrices.length >= 10) {
        const sorted = [...recentPrices].sort((a, b) => a - b);
        marketState.supportLevel = sorted[Math.floor(sorted.length * 0.1)];
        marketState.resistanceLevel = sorted[Math.floor(sorted.length * 0.9)];
      }

      // === CALCULATE INVENTORY ===
      const botHoldings = parseFloat(String(token.owner_reserve || 0)); // Bot's token holdings
      const initialUsdt = parseFloat(String(tokenConfig.bot_initial_liquidity_usdt || 10000));
      const inventory = InventoryManager.calculateInventory(botHoldings, currentPrice, initialUsdt);
      
      console.log(`[MM v2] ${token.symbol} Inventory: ${(inventory.inventoryRatio * 100).toFixed(1)}% token, Skew: ${inventory.skewDirection}`);

      // === CALCULATE DYNAMIC SPREAD ===
      const dynamicSpread = SpreadCalculator.calculateDynamicSpread(
        marketState.volatilityRegime,
        marketState.instantVolatility,
        inventory
      );
      
      console.log(`[MM v2] ${token.symbol} Spread: ${(dynamicSpread * 100).toFixed(3)}%`);

      // === GBM PRICE UPDATE ===
      const gbm = new GBMPriceEngine(
        priceToUse,
        tokenConfig.volatility_factor || 0.02,
        tokenConfig.trend_bias || 0
      );
      
      let newPrice = gbm.nextPrice(
        priceToUse,
        marketState.sentiment,
        1 + (marketState.instantVolatility / 0.02 - 1) * 0.5
      );
      
      newPrice = gbm.microFluctuation(newPrice);
      
      // Soft clamp
      const maxMove = 0.05 * (marketState.volatilityRegime === 'extreme' ? 2 : 1);
      newPrice = clamp(newPrice, priceToUse * (1 - maxMove), priceToUse * (1 + maxMove));

      // === CLEAR OLD BOT ORDERS ===
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // === BUILD RISK-AWARE ORDER BOOK ===
      const { buyOrders, sellOrders } = OrderBookBuilder.buildDenseOrderBook(
        newPrice,
        marketState,
        tokenConfig,
        inventory,
        dynamicSpread
      );
      
      const allOrders = [...buyOrders, ...sellOrders].map(o => ({
        ...o,
        token_id: token.id,
      }));

      if (allOrders.length > 0) {
        const { error } = await supabase.from('orders').insert(allOrders);
        if (!error) {
          totalOrders += allOrders.length;
        } else {
          console.error('[MM v2] Order insert error:', error);
        }
      }

      // === EXECUTE TRADES ===
      const trades = TradeExecutor.generateTrades(newPrice, marketState, tokenConfig, inventory);
      
      let finalPrice = newPrice;
      let sessionPnL = 0;
      
      for (const trade of trades) {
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
          
          // Estimate PnL (spread capture)
          sessionPnL += trade.total * dynamicSpread * 0.5;
        }
      }

      // === UPDATE CIRCUIT BREAKER ===
      marketState.circuitBreaker = CircuitBreaker.checkAndUpdate(
        marketState.circuitBreaker,
        sessionPnL
      );

      // === UPDATE TOKEN ===
      const newVolume = parseFloat(String(token.volume_24h || 0)) + 
        trades.reduce((sum, t) => sum + t.total, 0);
      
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

      console.log(`[MM v2] ${token.symbol}: Sent=${marketState.sentiment.toFixed(2)}, Vol=${marketState.volatilityRegime}, Spread=${(dynamicSpread * 100).toFixed(3)}%, Orders=${allOrders.length}, Trades=${trades.length}, DailyPnL=$${marketState.circuitBreaker.dailyPnL.toFixed(2)}`);
      
      results.push({
        token: token.symbol,
        status: 'active',
        sentiment: marketState.sentiment,
        volatility: marketState.volatilityRegime,
        spread: dynamicSpread,
        inventoryRatio: inventory.inventoryRatio,
        orders: allOrders.length,
        trades: trades.length,
        dailyPnL: marketState.circuitBreaker.dailyPnL,
      });
    }

    return new Response(JSON.stringify({ 
      success: true, 
      orders: totalOrders, 
      trades: totalTrades,
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    
  } catch (error) {
    console.error('[MM v2] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
