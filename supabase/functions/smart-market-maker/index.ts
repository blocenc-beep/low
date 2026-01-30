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

// ============== STABILITY CONFIGURATION ==============
// CRITICAL: These values prevent fake pumps/dumps and protect exchange profitability
const STABILITY_CONFIG = {
  // Maximum price change per tick (prevents large candles)
  MAX_PRICE_CHANGE_PER_TICK: 0.001, // 0.1% max per cycle
  
  // Maximum cumulative change per hour (prevents runaway trends)
  MAX_HOURLY_DRIFT: 0.02, // 2% max per hour
  
  // Mean reversion strength (pulls price back toward anchor)
  MEAN_REVERSION_STRENGTH: 0.3,
  
  // Anchor price refresh interval
  ANCHOR_REFRESH_HOURS: 4,
};

// ============== ADAPTIVE TICK SIZE ==============
// Calculate tick size based on token price for proper orderbook density
function getAdaptiveTickSize(price: number): number {
  if (price >= 10000) return 0.01;      // BTC-like: $0.01 ticks
  if (price >= 1000) return 0.001;      // ETH-like: $0.001 ticks
  if (price >= 100) return 0.0001;      // Mid-cap: $0.0001 ticks
  if (price >= 10) return 0.00001;      // FGD-like: $0.00001 ticks
  if (price >= 1) return 0.000001;      // Low price: $0.000001 ticks
  return 0.00000001;                     // Micro-cap: 8 decimals
}

// ============== TIGHT SPREAD CONFIGURATION ==============
const SPREAD_CONFIG = {
  // Hard spread cap - ALL orders must be within this range
  HARD_SPREAD_CAP: 0.003, // ±0.3% from current price (tight like Binance)
  
  // Target spread for dense orderbook
  HALF_SPREAD_PERCENT: 0.0005,   // 0.05% half spread
  TOTAL_SPREAD_PERCENT: 0.001,   // 0.1% total spread
  
  // Order book density
  LEVELS_PER_SIDE: 25,           // 25 price levels each side
  LEVEL_INCREMENT_PERCENT: 0.0001, // 0.01% between levels
  
  // Human-like order sizes
  BASE_ORDER_USD: 150,
  MIN_ORDER_USD: 50,
  MAX_ORDER_USD: 1500,
  WHALE_ORDER_USD: 3000,
  
  // Safety limits
  MAX_GAP_PERCENT: 0.002,        // 0.2% max gap between any orders
  SAFETY_SPREAD_LIMIT: 0.003,    // 0.3% absolute max
};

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
  riskTolerance: number;
}

const BOT_PERSONALITIES: BotPersonality[] = [
  {
    id: VIRTUAL_BOT_IDS[0],
    name: 'Whale',
    minOrderUsd: 300,
    maxOrderUsd: 2000,
    avgOrderUsd: 800,
    tradingStyle: 'conservative',
    preferredSide: 'both',
    activityLevel: 0.3,
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[1],
    name: 'Day Trader',
    minOrderUsd: 80,
    maxOrderUsd: 500,
    avgOrderUsd: 200,
    tradingStyle: 'aggressive',
    preferredSide: 'both',
    activityLevel: 0.7,
    riskTolerance: 0.6,
  },
  {
    id: VIRTUAL_BOT_IDS[2],
    name: 'Scalper',
    minOrderUsd: 50,
    maxOrderUsd: 250,
    avgOrderUsd: 100,
    tradingStyle: 'aggressive',
    preferredSide: 'both',
    activityLevel: 0.9,
    riskTolerance: 0.5,
  },
  {
    id: VIRTUAL_BOT_IDS[3],
    name: 'Swing Trader',
    minOrderUsd: 150,
    maxOrderUsd: 1000,
    avgOrderUsd: 400,
    tradingStyle: 'neutral',
    preferredSide: 'both',
    activityLevel: 0.4,
    riskTolerance: 0.4,
  },
  {
    id: VIRTUAL_BOT_IDS[4],
    name: 'FOMO Buyer',
    minOrderUsd: 60,
    maxOrderUsd: 400,
    avgOrderUsd: 180,
    tradingStyle: 'aggressive',
    preferredSide: 'buy',
    activityLevel: 0.5,
    riskTolerance: 0.7,
  },
  {
    id: VIRTUAL_BOT_IDS[5],
    name: 'Value Hunter',
    minOrderUsd: 100,
    maxOrderUsd: 600,
    avgOrderUsd: 250,
    tradingStyle: 'conservative',
    preferredSide: 'buy',
    activityLevel: 0.4,
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[6],
    name: 'Profit Taker',
    minOrderUsd: 80,
    maxOrderUsd: 500,
    avgOrderUsd: 220,
    tradingStyle: 'conservative',
    preferredSide: 'sell',
    activityLevel: 0.5,
    riskTolerance: 0.4,
  },
  {
    id: VIRTUAL_BOT_IDS[7],
    name: 'Accumulator',
    minOrderUsd: 80,
    maxOrderUsd: 400,
    avgOrderUsd: 180,
    tradingStyle: 'neutral',
    preferredSide: 'buy',
    activityLevel: 0.5,
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[8],
    name: 'Distributor',
    minOrderUsd: 80,
    maxOrderUsd: 400,
    avgOrderUsd: 180,
    tradingStyle: 'neutral',
    preferredSide: 'sell',
    activityLevel: 0.5,
    riskTolerance: 0.3,
  },
  {
    id: VIRTUAL_BOT_IDS[9],
    name: 'Random Retail',
    minOrderUsd: 30,
    maxOrderUsd: 300,
    avgOrderUsd: 120,
    tradingStyle: 'neutral',
    preferredSide: 'both',
    activityLevel: 0.6,
    riskTolerance: 0.5,
  },
];

// ============== HUMAN-LIKE ORDER SIZING ==============
class HumanOrderSizer {
  static readonly ROUND_NUMBERS = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];
  
  static generateOrderSize(personality: BotPersonality): number {
    const { minOrderUsd, maxOrderUsd, avgOrderUsd } = personality;
    
    // Log-normal distribution for realistic order sizes
    const logMean = Math.log(avgOrderUsd);
    const logStd = 0.4;
    const rawSize = Math.exp(this.gaussianRandom(logMean, logStd));
    
    let size = Math.max(minOrderUsd, Math.min(maxOrderUsd, rawSize));
    
    // 50% chance: round to psychological number
    if (Math.random() < 0.5) {
      size = this.roundToPsychological(size);
    }
    
    return Math.max(minOrderUsd, size);
  }
  
  static roundToPsychological(value: number): number {
    const nearest = this.ROUND_NUMBERS.reduce((prev, curr) => 
      Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
    );
    return Math.random() < 0.6 ? nearest : Math.round(value / 25) * 25;
  }
  
  static gaussianRandom(mean = 0, stdDev = 1): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return z0 * stdDev + mean;
  }
}

// ============== STABLE PRICE ENGINE ==============
// Replaces aggressive TA patterns with stable micro-movements
class StablePriceEngine {
  /**
   * Calculate next price with stability guards
   * - Max 0.1% change per tick
   * - Mean reversion toward anchor
   * - No fake pumps/dumps
   */
  static calculateStablePrice(
    currentPrice: number,
    anchorPrice: number,
    sentiment: number, // -1 to 1
    volatility: number // 0 to 1
  ): number {
    // Base micro-movement: tiny random walk
    const microMove = (Math.random() - 0.5) * 2 * volatility * 0.0005;
    
    // Sentiment-driven drift (very small)
    const sentimentDrift = sentiment * 0.0002;
    
    // Mean reversion toward anchor price
    const deviation = (currentPrice - anchorPrice) / anchorPrice;
    const meanReversion = -deviation * STABILITY_CONFIG.MEAN_REVERSION_STRENGTH * 0.01;
    
    // Combined change (before capping)
    let totalChange = microMove + sentimentDrift + meanReversion;
    
    // HARD CAP: Maximum change per tick
    const maxChange = STABILITY_CONFIG.MAX_PRICE_CHANGE_PER_TICK;
    totalChange = Math.max(-maxChange, Math.min(maxChange, totalChange));
    
    // Apply change
    let newPrice = currentPrice * (1 + totalChange);
    
    // Ensure price doesn't drift too far from anchor (±5% max)
    const maxDeviation = 0.05;
    const minPrice = anchorPrice * (1 - maxDeviation);
    const maxPrice = anchorPrice * (1 + maxDeviation);
    newPrice = Math.max(minPrice, Math.min(maxPrice, newPrice));
    
    return newPrice;
  }
  
  /**
   * Calculate sentiment from recent price history
   */
  static calculateSentiment(priceHistory: number[]): number {
    if (priceHistory.length < 3) return 0;
    
    const recent = priceHistory.slice(-5);
    const older = priceHistory.slice(-10, -5);
    
    if (older.length === 0) return 0;
    
    const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;
    
    const momentum = (recentAvg - olderAvg) / olderAvg;
    return Math.max(-1, Math.min(1, momentum * 10));
  }
}

// ============== DENSE ORDER BOOK GENERATOR ==============
class DenseOrderBook {
  /**
   * Build a tight, dense order book like professional exchanges
   * All orders within ±0.3% of current price
   */
  static build(
    currentPrice: number,
    activeBots: BotPersonality[]
  ): { buyOrders: any[]; sellOrders: any[] } {
    const buyOrders: any[] = [];
    const sellOrders: any[] = [];
    
    const tickSize = getAdaptiveTickSize(currentPrice);
    const spreadCap = SPREAD_CONFIG.HARD_SPREAD_CAP;
    
    // Calculate tight bid/ask
    const halfSpread = currentPrice * SPREAD_CONFIG.HALF_SPREAD_PERCENT;
    const bestBid = roundToTick(currentPrice - halfSpread, tickSize);
    const bestAsk = roundToTick(currentPrice + halfSpread, tickSize);
    
    // Generate orders at multiple price levels
    const levelsPerSide = SPREAD_CONFIG.LEVELS_PER_SIDE;
    const levelIncrement = currentPrice * SPREAD_CONFIG.LEVEL_INCREMENT_PERCENT;
    
    // Distribute bots across price levels
    for (let level = 0; level < levelsPerSide; level++) {
      const botIndex = level % activeBots.length;
      const bot = activeBots[botIndex];
      
      // Buy order at this level
      const buyPrice = roundToTick(bestBid - level * levelIncrement, tickSize);
      const buyDeviation = Math.abs(currentPrice - buyPrice) / currentPrice;
      
      if (buyDeviation <= spreadCap) {
        const buySize = HumanOrderSizer.generateOrderSize(bot);
        buyOrders.push({
          user_id: bot.id,
          side: 'buy',
          order_type: 'limit',
          price: buyPrice,
          amount: buySize / buyPrice,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }
      
      // Sell order at this level
      const sellPrice = roundToTick(bestAsk + level * levelIncrement, tickSize);
      const sellDeviation = Math.abs(sellPrice - currentPrice) / currentPrice;
      
      if (sellDeviation <= spreadCap) {
        const sellSize = HumanOrderSizer.generateOrderSize(bot);
        sellOrders.push({
          user_id: bot.id,
          side: 'sell',
          order_type: 'limit',
          price: sellPrice,
          amount: sellSize / sellPrice,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }
    }
    
    // Add some random orders from each bot for natural distribution
    for (const bot of activeBots) {
      // 60% chance each bot places an additional order
      if (Math.random() < 0.6) {
        const side = bot.preferredSide === 'buy' ? 'buy' 
          : bot.preferredSide === 'sell' ? 'sell' 
          : Math.random() < 0.5 ? 'buy' : 'sell';
        
        const randomOffset = (Math.random() * 0.5 + 0.1) * spreadCap * currentPrice;
        const price = side === 'buy' 
          ? roundToTick(currentPrice - randomOffset, tickSize)
          : roundToTick(currentPrice + randomOffset, tickSize);
        
        const size = HumanOrderSizer.generateOrderSize(bot);
        
        const order = {
          user_id: bot.id,
          side,
          order_type: 'limit',
          price,
          amount: size / price,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        };
        
        if (side === 'buy') {
          buyOrders.push(order);
        } else {
          sellOrders.push(order);
        }
      }
    }
    
    // Sort orders
    buyOrders.sort((a, b) => b.price - a.price);
    sellOrders.sort((a, b) => a.price - b.price);
    
    return { buyOrders, sellOrders };
  }
}

// ============== BOT SELECTION ==============
class BotSelector {
  static selectActiveBots(hour: number): BotPersonality[] {
    const activeBots: BotPersonality[] = [];
    
    // Lower activity at night
    const nightMultiplier = (hour >= 22 || hour <= 6) ? 0.5 : 1;
    
    for (const bot of BOT_PERSONALITIES) {
      const activationChance = bot.activityLevel * nightMultiplier * (0.7 + Math.random() * 0.6);
      
      if (Math.random() < activationChance) {
        activeBots.push(bot);
      }
    }
    
    // Ensure at least 3 bots are active
    if (activeBots.length < 3) {
      const inactiveBots = BOT_PERSONALITIES.filter(b => !activeBots.includes(b));
      const shuffled = inactiveBots.sort(() => Math.random() - 0.5);
      activeBots.push(...shuffled.slice(0, 3 - activeBots.length));
    }
    
    // Cap at 6 active bots
    return activeBots.slice(0, 6);
  }
}

// ============== UTILITIES ==============
function roundToTick(price: number, tickSize: number): number {
  return Math.round(price / tickSize) * tickSize;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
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
  
  /**
   * For known tokens (BTC, ETH), anchor to oracle price
   * For custom tokens, use last traded price as anchor
   */
  static async getAnchorPrice(symbol: string, lastTradedPrice: number): Promise<number> {
    const oraclePrice = await this.getGlobalPrice(symbol);
    
    if (oraclePrice) {
      // For known tokens, stay close to oracle
      const deviation = Math.abs(lastTradedPrice - oraclePrice) / oraclePrice;
      
      if (deviation > 0.1) {
        // Too far from oracle, snap back
        return oraclePrice;
      }
      
      // Blend toward oracle
      return lastTradedPrice * 0.7 + oraclePrice * 0.3;
    }
    
    // No oracle, use last traded price
    return lastTradedPrice;
  }
}

// ============== MARKET STATE ==============
interface MarketState {
  sentiment: number;
  volatility: number;
  priceHistory: number[];
  anchorPrice: number;
  anchorTimestamp: number;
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
    console.log('[Stable MM] Starting market maker cycle...');

    const { data: tokens } = await supabase.from('tokens').select('*').eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrders = 0;
    const results: any[] = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      const tokenConfig = (token.algorithm_config as any) || {};
      
      console.log(`[Stable MM] ${token.symbol} @ $${currentPrice.toFixed(6)}`);

      // Load or initialize market state
      const savedState = tokenConfig.market_state || {};
      const now = Date.now();
      const anchorAge = now - (savedState.anchorTimestamp || 0);
      const anchorRefreshMs = STABILITY_CONFIG.ANCHOR_REFRESH_HOURS * 60 * 60 * 1000;
      
      // Get anchor price (oracle for known tokens, or refresh periodically)
      let anchorPrice = savedState.anchorPrice || currentPrice;
      if (anchorAge > anchorRefreshMs || !savedState.anchorPrice) {
        anchorPrice = await PriceOracle.getAnchorPrice(token.symbol, currentPrice);
        console.log(`[Stable MM] ${token.symbol}: Refreshed anchor to $${anchorPrice.toFixed(6)}`);
      }

      // Build price history
      const priceHistory: number[] = [...(savedState.priceHistory || []), currentPrice].slice(-50);
      
      // Calculate sentiment from price history
      const sentiment = StablePriceEngine.calculateSentiment(priceHistory);
      const volatility = clamp(0.02 + Math.abs(sentiment) * 0.03, 0.01, 0.1);

      // Calculate new stable price (small movement only)
      const newPrice = StablePriceEngine.calculateStablePrice(
        currentPrice,
        anchorPrice,
        sentiment,
        volatility
      );

      const priceChange = ((newPrice - currentPrice) / currentPrice * 100).toFixed(4);
      console.log(`[Stable MM] ${token.symbol}: Price change: ${priceChange}%, Sentiment: ${sentiment.toFixed(2)}`);

      // Delete old bot orders
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // Select active bots
      const hour = new Date().getHours();
      const activeBots = BotSelector.selectActiveBots(hour);
      
      console.log(`[Stable MM] ${token.symbol}: Active bots: ${activeBots.map(b => b.name).join(', ')}`);

      // Build dense order book around new price
      const { buyOrders, sellOrders } = DenseOrderBook.build(newPrice, activeBots);

      // Insert orders
      const allOrders = [...buyOrders, ...sellOrders].map(o => ({
        ...o,
        token_id: token.id,
      }));

      if (allOrders.length > 0) {
        await supabase.from('orders').insert(allOrders);
        totalOrders += allOrders.length;
      }

      // Update token price (small stable movement)
      const marketState: MarketState = {
        sentiment,
        volatility,
        priceHistory,
        anchorPrice,
        anchorTimestamp: savedState.anchorTimestamp || now,
      };

      // Refresh anchor timestamp if we updated it
      if (anchorAge > anchorRefreshMs || !savedState.anchorPrice) {
        marketState.anchorTimestamp = now;
      }

      await supabase
        .from('tokens')
        .update({
          current_price: newPrice,
          market_price: newPrice,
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
        oldPrice: currentPrice,
        newPrice,
        priceChange: `${priceChange}%`,
        activeBots: activeBots.length,
        anchor: anchorPrice,
      });
    }

    console.log(`[Stable MM] Cycle complete: ${totalOrders} orders created`);

    return new Response(JSON.stringify({ 
      success: true, 
      totalOrders, 
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Stable MM] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
