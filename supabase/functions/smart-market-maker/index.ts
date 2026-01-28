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

// ============== TIGHT SPREAD CONFIGURATION ==============
const SPREAD_CONFIG = {
  // Maximum spread as percentage of price (0.05% = extremely tight)
  MAX_SPREAD_PERCENT: 0.0005, // 0.05%
  
  // Minimum tick size for USDT pairs
  TICK_SIZE: 0.01,
  
  // Order density per side
  LEVELS_PER_SIDE: 30,
  
  // Price increment per level as percentage
  LEVEL_INCREMENT_PERCENT: 0.00015, // 0.015% per level
  
  // Base order size in USD
  BASE_ORDER_USD: 50,
  
  // Whale threshold multiplier
  WHALE_MULTIPLIER: 10,
};

// ============== TA PATTERN ENGINE ==============
type TAPattern = 
  | 'ascending_triangle'
  | 'descending_triangle'
  | 'double_bottom'
  | 'double_top'
  | 'bull_flag'
  | 'bear_flag'
  | 'support_bounce'
  | 'resistance_rejection'
  | 'consolidation'
  | 'breakout_up'
  | 'breakout_down';

interface PatternState {
  currentPattern: TAPattern;
  patternProgress: number; // 0-100 (percentage complete)
  patternDuration: number; // Total candles for this pattern
  patternStartPrice: number;
  patternTargetPrice: number;
  patternPhase: 'setup' | 'trigger' | 'execution' | 'completion';
  priceHistory: number[];
}

class TAPatternEngine {
  static patterns: TAPattern[] = [
    'ascending_triangle',
    'descending_triangle', 
    'double_bottom',
    'double_top',
    'bull_flag',
    'bear_flag',
    'support_bounce',
    'resistance_rejection',
    'consolidation',
    'breakout_up',
    'breakout_down',
  ];

  static selectNewPattern(currentPrice: number, trend: number): PatternState {
    // Bias pattern selection based on current trend
    let patternPool: TAPattern[];
    
    if (trend > 0.3) {
      // Bullish bias
      patternPool = ['ascending_triangle', 'bull_flag', 'support_bounce', 'breakout_up', 'double_bottom'];
    } else if (trend < -0.3) {
      // Bearish bias
      patternPool = ['descending_triangle', 'bear_flag', 'resistance_rejection', 'breakout_down', 'double_top'];
    } else {
      // Neutral - any pattern
      patternPool = this.patterns;
    }
    
    const pattern = patternPool[Math.floor(Math.random() * patternPool.length)];
    const duration = 50 + Math.floor(Math.random() * 50); // 50-100 candles
    const targetMove = this.getPatternTargetMove(pattern);
    
    return {
      currentPattern: pattern,
      patternProgress: 0,
      patternDuration: duration,
      patternStartPrice: currentPrice,
      patternTargetPrice: currentPrice * (1 + targetMove),
      patternPhase: 'setup',
      priceHistory: [currentPrice],
    };
  }

  static getPatternTargetMove(pattern: TAPattern): number {
    switch (pattern) {
      case 'ascending_triangle': return 0.03 + Math.random() * 0.05; // +3-8%
      case 'descending_triangle': return -(0.03 + Math.random() * 0.05); // -3-8%
      case 'double_bottom': return 0.05 + Math.random() * 0.08; // +5-13%
      case 'double_top': return -(0.05 + Math.random() * 0.08); // -5-13%
      case 'bull_flag': return 0.02 + Math.random() * 0.04; // +2-6%
      case 'bear_flag': return -(0.02 + Math.random() * 0.04); // -2-6%
      case 'support_bounce': return 0.015 + Math.random() * 0.03; // +1.5-4.5%
      case 'resistance_rejection': return -(0.015 + Math.random() * 0.03); // -1.5-4.5%
      case 'consolidation': return (Math.random() - 0.5) * 0.02; // +/- 1%
      case 'breakout_up': return 0.08 + Math.random() * 0.12; // +8-20%
      case 'breakout_down': return -(0.08 + Math.random() * 0.12); // -8-20%
    }
  }

  static calculatePatternPrice(state: PatternState, noise: number): number {
    const progress = state.patternProgress / 100;
    const { currentPattern, patternStartPrice, patternTargetPrice } = state;
    const totalMove = patternTargetPrice - patternStartPrice;
    
    let patternPrice: number;
    
    switch (currentPattern) {
      case 'ascending_triangle': {
        // Rising lows, flat top - accumulate then breakout
        if (progress < 0.7) {
          // Accumulation phase: oscillate between rising support and flat resistance
          const oscillation = Math.sin(progress * Math.PI * 4);
          const supportRise = progress * 0.3;
          patternPrice = patternStartPrice * (1 + supportRise * 0.02 + oscillation * 0.015 * (1 - progress));
        } else {
          // Breakout phase
          const breakoutProgress = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * breakoutProgress;
        }
        break;
      }
      
      case 'descending_triangle': {
        // Falling highs, flat bottom
        if (progress < 0.7) {
          const oscillation = Math.sin(progress * Math.PI * 4);
          const resistanceFall = progress * 0.3;
          patternPrice = patternStartPrice * (1 - resistanceFall * 0.02 + oscillation * 0.015 * (1 - progress));
        } else {
          const breakoutProgress = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * breakoutProgress;
        }
        break;
      }
      
      case 'double_bottom': {
        // Down, up, down to same level, then up
        if (progress < 0.25) {
          // First drop
          patternPrice = patternStartPrice * (1 - 0.05 * (progress / 0.25));
        } else if (progress < 0.5) {
          // First recovery
          const phase = (progress - 0.25) / 0.25;
          patternPrice = patternStartPrice * (0.95 + 0.03 * phase);
        } else if (progress < 0.75) {
          // Second drop (retest)
          const phase = (progress - 0.5) / 0.25;
          patternPrice = patternStartPrice * (0.98 - 0.03 * phase);
        } else {
          // Breakout
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice * (0.95 + (patternTargetPrice / patternStartPrice - 0.95) * phase);
        }
        break;
      }
      
      case 'double_top': {
        // Up, down, up to same level, then down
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
          patternPrice = patternStartPrice * (1.05 + (patternTargetPrice / patternStartPrice - 1.05) * phase);
        }
        break;
      }
      
      case 'bull_flag': {
        // Sharp up, then gentle down consolidation, then continuation
        if (progress < 0.2) {
          // Initial impulse
          patternPrice = patternStartPrice * (1 + 0.04 * (progress / 0.2));
        } else if (progress < 0.7) {
          // Flag (gentle pullback)
          const phase = (progress - 0.2) / 0.5;
          patternPrice = patternStartPrice * (1.04 - 0.02 * phase + Math.sin(phase * Math.PI * 2) * 0.005);
        } else {
          // Continuation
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
          patternPrice = patternStartPrice * (0.96 + 0.02 * phase + Math.sin(phase * Math.PI * 2) * 0.005);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 0.98 + (patternTargetPrice - patternStartPrice * 0.98) * phase;
        }
        break;
      }
      
      case 'support_bounce':
      case 'resistance_rejection': {
        // Smooth curve to target
        const eased = Math.sin(progress * Math.PI / 2);
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      case 'consolidation': {
        // Range-bound with decreasing volatility
        const amplitude = 0.02 * (1 - progress * 0.7);
        patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 6) * amplitude);
        break;
      }
      
      case 'breakout_up':
      case 'breakout_down': {
        // Consolidation then explosive move
        if (progress < 0.6) {
          // Tight consolidation
          const amplitude = 0.01;
          patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 8) * amplitude);
        } else {
          // Explosive breakout
          const phase = (progress - 0.6) / 0.4;
          const acceleration = phase * phase; // Quadratic acceleration
          patternPrice = patternStartPrice + totalMove * acceleration;
        }
        break;
      }
      
      default:
        patternPrice = patternStartPrice;
    }
    
    // Add controlled noise
    const noiseAmount = patternPrice * noise * 0.003;
    return patternPrice + noiseAmount;
  }

  static updatePatternState(state: PatternState, currentPrice: number): PatternState {
    const newProgress = state.patternProgress + (100 / state.patternDuration);
    
    // Update phase based on progress
    let phase: 'setup' | 'trigger' | 'execution' | 'completion' = 'setup';
    if (newProgress > 25) phase = 'trigger';
    if (newProgress > 60) phase = 'execution';
    if (newProgress > 90) phase = 'completion';
    
    // Keep last 100 prices for analysis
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

// ============== ULTRA-DENSE ORDER BOOK BUILDER ==============
class UltraDenseOrderBook {
  static build(
    lastTradedPrice: number,
    sentiment: number,
    volatility: number
  ): { buyOrders: any[]; sellOrders: any[] } {
    const buyOrders: any[] = [];
    const sellOrders: any[] = [];
    
    // Calculate the tightest possible spread (0.05% of price)
    const halfSpread = lastTradedPrice * SPREAD_CONFIG.MAX_SPREAD_PERCENT / 2;
    const tickSize = Math.max(SPREAD_CONFIG.TICK_SIZE, lastTradedPrice * 0.00001);
    
    // Best bid/ask prices with ultra-tight spread
    const bestBid = roundToTick(lastTradedPrice - halfSpread, tickSize);
    const bestAsk = roundToTick(lastTradedPrice + halfSpread, tickSize);
    
    // Level increment (very small for high density)
    const levelIncrement = lastTradedPrice * SPREAD_CONFIG.LEVEL_INCREMENT_PERCENT;
    
    // Generate 30 levels per side with varying sizes
    for (let i = 0; i < SPREAD_CONFIG.LEVELS_PER_SIDE; i++) {
      const depth = i * levelIncrement;
      
      // Size distribution: exponential decay from best bid/ask, with some randomness
      const baseSizeMultiplier = Math.exp(-i * 0.05) * (0.7 + Math.random() * 0.6);
      
      // Sentiment affects order size asymmetry
      const buyBias = 1 + sentiment * 0.2;
      const sellBias = 1 - sentiment * 0.2;
      
      // Volatility affects size (higher vol = bigger orders for MM profit)
      const volMultiplier = 1 + volatility * 2;
      
      const buyPrice = roundToTick(bestBid - depth, tickSize);
      const sellPrice = roundToTick(bestAsk + depth, tickSize);
      
      const baseUsd = SPREAD_CONFIG.BASE_ORDER_USD * baseSizeMultiplier * volMultiplier;
      const buyAmount = (baseUsd * buyBias) / buyPrice;
      const sellAmount = (baseUsd * sellBias) / sellPrice;
      
      // Multiple orders at each level for realism
      const ordersAtLevel = i < 5 ? 3 : (i < 15 ? 2 : 1);
      
      for (let j = 0; j < ordersAtLevel; j++) {
        const priceJitter = (Math.random() - 0.5) * tickSize * 0.5;
        const sizeJitter = 0.8 + Math.random() * 0.4;
        
        buyOrders.push({
          user_id: VIRTUAL_BOT_IDS[(i + j) % VIRTUAL_BOT_IDS.length],
          side: 'buy',
          order_type: 'limit',
          price: roundToTick(buyPrice + priceJitter, tickSize),
          amount: buyAmount * sizeJitter,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
        
        sellOrders.push({
          user_id: VIRTUAL_BOT_IDS[(i + j + 5) % VIRTUAL_BOT_IDS.length],
          side: 'sell',
          order_type: 'limit',
          price: roundToTick(sellPrice + priceJitter, tickSize),
          amount: sellAmount * sizeJitter,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }
    }
    
    // Add a few whale orders for depth (10x size, deeper in book)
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
    
    // Sort for proper order book structure
    buyOrders.sort((a, b) => b.price - a.price); // Descending (best bid first)
    sellOrders.sort((a, b) => a.price - b.price); // Ascending (best ask first)
    
    return { buyOrders, sellOrders };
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
    
    // Trade intensity based on volatility
    const tradeCount = Math.floor(3 + volatility * 10 + Math.random() * 5);
    
    let currentPrice = lastPrice;
    const targetDelta = patternPrice - lastPrice;
    const stepDelta = targetDelta / (tradeCount + 1);
    
    for (let i = 0; i < tradeCount; i++) {
      // Move price toward pattern target with micro-noise
      const noise = gaussianRandom(0, Math.abs(stepDelta) * 0.3);
      currentPrice += stepDelta + noise;
      
      // Trade size with log-normal distribution (realistic)
      const sizeZ = Math.abs(gaussianRandom(0, 1));
      const baseUsd = 20 * Math.exp(sizeZ * 0.7);
      const amount = baseUsd / currentPrice;
      
      // Direction slightly biased by sentiment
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
    
    // If deviation is extreme (>15%), force snap to oracle price
    if (Math.abs(deviation) > maxDeviation) {
      console.log(`[Oracle] EXTREME deviation ${(deviation * 100).toFixed(2)}% - snapping to oracle`);
      return oraclePrice;
    }
    
    if (Math.abs(deviation) > maxDeviation) {
      // Gently pull toward oracle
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
      
      console.log(`[MM v3] ${token.symbol} @ $${currentPrice.toFixed(2)}`);

      // === LOAD MARKET STATE ===
      const savedState = tokenConfig.market_state || {};
      let marketState: MarketState = {
        sentiment: savedState.sentiment ?? 0,
        volatility: savedState.volatility ?? 0.02,
        trend: savedState.trend ?? 0,
        patternState: savedState.patternState ?? null,
      };

      // === GET LAST TRADED PRICE (the anchor for everything) ===
      const { data: lastTrade } = await supabase
        .from('trades')
        .select('price')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      const lastTradedPrice = lastTrade ? parseFloat(String(lastTrade.price)) : currentPrice;

      // === ORACLE CHECK & CORRECTION ===
      const oraclePrice = await PriceOracle.getGlobalPrice(token.symbol);
      let anchorPrice = PriceOracle.correctPrice(lastTradedPrice, oraclePrice);

      // === TA PATTERN ENGINE ===
      if (!marketState.patternState || marketState.patternState.patternProgress >= 100) {
        // Select new pattern
        console.log(`[MM v3] ${token.symbol}: Selecting new TA pattern...`);
        marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, marketState.trend);
        console.log(`[MM v3] ${token.symbol}: Pattern=${marketState.patternState.currentPattern}, Target=${(marketState.patternState.patternTargetPrice / anchorPrice * 100 - 100).toFixed(2)}%`);
      }

      // Calculate next price based on TA pattern
      const noise = gaussianRandom();
      const patternPrice = TAPatternEngine.calculatePatternPrice(marketState.patternState, noise);
      
      // Update pattern progress
      marketState.patternState = TAPatternEngine.updatePatternState(marketState.patternState, patternPrice);

      // === UPDATE SENTIMENT & TREND ===
      const priceChange = (patternPrice - anchorPrice) / anchorPrice;
      marketState.sentiment = clamp(marketState.sentiment * 0.9 + priceChange * 5, -1, 1);
      marketState.trend = clamp(marketState.trend * 0.95 + priceChange * 2, -1, 1);
      
      // Volatility based on recent price movement
      marketState.volatility = clamp(0.01 + Math.abs(priceChange) * 2, 0.005, 0.1);

      // === CLEAR OLD BOT ORDERS ===
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // === BUILD ULTRA-DENSE ORDER BOOK CENTERED ON LAST TRADED PRICE ===
      // THIS IS THE KEY FIX: Order book must be centered on actual traded price
      const orderBookAnchor = patternPrice; // Use pattern-driven price
      const { buyOrders, sellOrders } = UltraDenseOrderBook.build(
        orderBookAnchor,
        marketState.sentiment,
        marketState.volatility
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
          console.error('[MM v3] Order insert error:', error);
        }
      }

      // Verify spread
      const bestBid = buyOrders[0]?.price || 0;
      const bestAsk = sellOrders[0]?.price || 0;
      const spreadPct = bestAsk > 0 && bestBid > 0 ? ((bestAsk - bestBid) / orderBookAnchor * 100).toFixed(4) : 'N/A';
      console.log(`[MM v3] ${token.symbol}: Spread=${spreadPct}%, Bid=$${bestBid.toFixed(2)}, Ask=$${bestAsk.toFixed(2)}, Orders=${allOrders.length}`);

      // === GENERATE REALISTIC TRADES ===
      const trades = RealisticTradeGenerator.generateTrades(
        anchorPrice,
        patternPrice,
        marketState.sentiment,
        marketState.volatility
      );
      
      let finalPrice = patternPrice;
      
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
        }
      }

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

      console.log(`[MM v3] ${token.symbol}: Pattern=${marketState.patternState.currentPattern}(${marketState.patternState.patternProgress.toFixed(0)}%), Trades=${trades.length}, FinalPrice=$${finalPrice.toFixed(2)}`);
      
      results.push({
        token: token.symbol,
        pattern: marketState.patternState.currentPattern,
        patternProgress: marketState.patternState.patternProgress,
        sentiment: marketState.sentiment,
        spread: spreadPct,
        orders: allOrders.length,
        trades: trades.length,
        price: finalPrice,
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
    console.error('[MM v3] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
