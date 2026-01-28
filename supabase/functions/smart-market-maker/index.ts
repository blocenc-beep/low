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

// ============== MATHEMATICAL UTILITIES ==============

// Box-Muller transform for normally distributed random numbers
function gaussianRandom(mean = 0, stdDev = 1): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z0 * stdDev + mean;
}

// Poisson distribution for trade arrival times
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

// Exponential distribution for time between events
function exponentialRandom(lambda: number): number {
  return -Math.log(1 - Math.random()) / lambda;
}

// Clamp value between min and max
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// ============== MARKET STATE INTERFACE ==============
interface MarketState {
  // Sentiment: -1 (extreme fear) to 1 (extreme greed)
  sentiment: number;
  sentimentMomentum: number;
  
  // Volatility regime
  volatilityRegime: 'low' | 'medium' | 'high' | 'extreme';
  instantVolatility: number;
  
  // Trend state
  trendDirection: number; // -1 to 1
  trendStrength: number; // 0 to 1
  
  // Price memory (for GBM)
  lastLogReturn: number;
  meanReversion: number;
  
  // Support/Resistance
  supportLevel: number;
  resistanceLevel: number;
  
  // Trade activity
  lastTradeTimestamp: number;
  tradeIntensity: number; // trades per minute
}

// ============== GEOMETRIC BROWNIAN MOTION ENGINE ==============
class GBMPriceEngine {
  private mu: number; // drift (expected return)
  private sigma: number; // volatility
  private dt: number; // time step
  private meanReversionSpeed: number;
  private longTermMean: number;
  
  constructor(initialPrice: number, volatility: number, drift: number = 0) {
    this.mu = drift;
    this.sigma = volatility;
    this.dt = 1 / 1440; // 1 minute in terms of daily time
    this.meanReversionSpeed = 0.05;
    this.longTermMean = Math.log(initialPrice);
  }
  
  // Standard GBM step: dS = μSdt + σSdW
  nextPrice(currentPrice: number, sentiment: number, volatilityMultiplier: number): number {
    const logPrice = Math.log(currentPrice);
    
    // Ornstein-Uhlenbeck mean reversion component
    const meanReversion = this.meanReversionSpeed * (this.longTermMean - logPrice) * this.dt;
    
    // Sentiment-adjusted drift
    const adjustedMu = this.mu + sentiment * 0.05;
    const drift = adjustedMu * this.dt;
    
    // Stochastic volatility (GARCH-like)
    const adjustedSigma = this.sigma * volatilityMultiplier;
    const diffusion = adjustedSigma * Math.sqrt(this.dt) * gaussianRandom();
    
    // Combined log return
    const logReturn = meanReversion + drift + diffusion;
    
    // New log price
    const newLogPrice = logPrice + logReturn;
    
    return Math.exp(newLogPrice);
  }
  
  // Micro-volatility: tiny fluctuations for scalping realism
  microFluctuation(price: number): number {
    const microVol = 0.0001 + Math.random() * 0.0002;
    return price * (1 + gaussianRandom(0, microVol));
  }
}

// ============== SENTIMENT ENGINE ==============
class SentimentEngine {
  // Hidden Markov-like sentiment transitions
  private static readonly SENTIMENT_STATES = ['extreme_fear', 'fear', 'neutral', 'greed', 'extreme_greed'];
  
  static updateSentiment(currentState: MarketState): { sentiment: number; momentum: number } {
    // Sentiment follows a mean-reverting random walk
    const reversion = -currentState.sentiment * 0.02; // Pull toward neutral
    const randomShock = gaussianRandom(0, 0.05);
    const momentum = currentState.sentimentMomentum * 0.95 + randomShock * 0.3;
    
    let newSentiment = currentState.sentiment + reversion + momentum;
    
    // Occasional sentiment shocks (news events)
    if (Math.random() < 0.02) {
      const shockMagnitude = gaussianRandom(0, 0.2);
      newSentiment += shockMagnitude;
    }
    
    // Clamp to [-1, 1]
    newSentiment = clamp(newSentiment, -1, 1);
    
    return { sentiment: newSentiment, momentum };
  }
  
  static getSentimentBias(sentiment: number): { buyBias: number; sellBias: number } {
    // Transform sentiment to buy/sell pressure
    const bias = Math.exp(sentiment);
    return {
      buyBias: bias,
      sellBias: 1 / bias,
    };
  }
}

// ============== VOLATILITY REGIME ENGINE ==============
class VolatilityEngine {
  static updateVolatility(currentState: MarketState, recentPrices: number[]): {
    regime: 'low' | 'medium' | 'high' | 'extreme';
    instantVol: number;
  } {
    if (recentPrices.length < 5) {
      return { regime: 'medium', instantVol: 0.02 };
    }
    
    // Calculate realized volatility
    const logReturns = [];
    for (let i = 1; i < recentPrices.length; i++) {
      logReturns.push(Math.log(recentPrices[i] / recentPrices[i - 1]));
    }
    
    const mean = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
    const variance = logReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / logReturns.length;
    const realizedVol = Math.sqrt(variance);
    
    // GARCH-like volatility clustering
    const persistentVol = currentState.instantVolatility * 0.7 + realizedVol * 0.3;
    
    // Random volatility shocks
    let instantVol = persistentVol;
    if (Math.random() < 0.05) {
      // Volatility spike
      instantVol *= 1 + Math.abs(gaussianRandom(0, 0.5));
    }
    
    instantVol = clamp(instantVol, 0.005, 0.15);
    
    // Determine regime
    let regime: 'low' | 'medium' | 'high' | 'extreme';
    if (instantVol < 0.015) regime = 'low';
    else if (instantVol < 0.035) regime = 'medium';
    else if (instantVol < 0.07) regime = 'high';
    else regime = 'extreme';
    
    return { regime, instantVol };
  }
}

// ============== DENSE ORDER BOOK BUILDER ==============
class OrderBookBuilder {
  static buildDenseOrderBook(
    midPrice: number,
    marketState: MarketState,
    tokenConfig: any
  ): { buyOrders: any[]; sellOrders: any[] } {
    const buyOrders: any[] = [];
    const sellOrders: any[] = [];
    
    const spreadMultiplier = tokenConfig.spread_multiplier || 1.0;
    const botAggression = tokenConfig.bot_aggression || 1.0;
    
    // Dynamic spread based on volatility regime
    const baseSpread = this.getBaseSpread(marketState.volatilityRegime);
    const actualSpread = baseSpread * spreadMultiplier;
    
    // Get sentiment-based biases
    const { buyBias, sellBias } = SentimentEngine.getSentimentBias(marketState.sentiment);
    
    // === TIGHT SPREAD ZONE (no gaps!) ===
    // These create the visible bid-ask spread
    const tightLevels = 15; // 15 levels on each side, very close together
    const tightSpacing = actualSpread / tightLevels;
    
    for (let i = 0; i < tightLevels; i++) {
      const depth = (i + 1) * tightSpacing;
      
      // Normal distribution for order sizes (most small, few large)
      const sizeZ = Math.abs(gaussianRandom(0, 1));
      const baseSize = this.normalDistributedSize(midPrice, sizeZ, botAggression);
      
      // Buy order
      const buyPrice = midPrice * (1 - depth);
      buyOrders.push(this.createOrder(
        'buy',
        buyPrice,
        baseSize * buyBias * (0.8 + Math.random() * 0.4),
        VIRTUAL_BOT_IDS[i % VIRTUAL_BOT_IDS.length]
      ));
      
      // Sell order
      const sellPrice = midPrice * (1 + depth);
      sellOrders.push(this.createOrder(
        'sell',
        sellPrice,
        baseSize * sellBias * (0.8 + Math.random() * 0.4),
        VIRTUAL_BOT_IDS[(i + 5) % VIRTUAL_BOT_IDS.length]
      ));
    }
    
    // === DEPTH ZONE (graduated spacing) ===
    const depthLevels = [
      { start: actualSpread, count: 10, spacing: 0.002 },
      { start: actualSpread + 0.02, count: 8, spacing: 0.004 },
      { start: actualSpread + 0.05, count: 6, spacing: 0.008 },
    ];
    
    for (const level of depthLevels) {
      for (let i = 0; i < level.count; i++) {
        const depth = level.start + i * level.spacing;
        
        // Larger orders at deeper levels
        const sizeMultiplier = 1 + (depth * 10);
        const sizeZ = Math.abs(gaussianRandom(0, 1.2));
        const baseSize = this.normalDistributedSize(midPrice, sizeZ, botAggression) * sizeMultiplier;
        
        // Random small offset for natural look
        const offset = (Math.random() - 0.5) * level.spacing * 0.3;
        
        buyOrders.push(this.createOrder(
          'buy',
          midPrice * (1 - depth + offset),
          baseSize * buyBias,
          VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)]
        ));
        
        sellOrders.push(this.createOrder(
          'sell',
          midPrice * (1 + depth + offset),
          baseSize * sellBias,
          VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)]
        ));
      }
    }
    
    // === WHALE ORDERS (rare, large orders) ===
    if (Math.random() < 0.3) {
      const whaleSide = Math.random() < (0.5 + marketState.sentiment * 0.2) ? 'buy' : 'sell';
      const whaleDepth = 0.01 + Math.random() * 0.03;
      const whaleSize = this.normalDistributedSize(midPrice, 3, botAggression) * 5;
      
      if (whaleSide === 'buy') {
        buyOrders.push(this.createOrder(
          'buy',
          midPrice * (1 - whaleDepth),
          whaleSize,
          VIRTUAL_BOT_IDS[0]
        ));
      } else {
        sellOrders.push(this.createOrder(
          'sell',
          midPrice * (1 + whaleDepth),
          whaleSize,
          VIRTUAL_BOT_IDS[1]
        ));
      }
    }
    
    // === SUPPORT/RESISTANCE WALLS ===
    const priceRange = (marketState.resistanceLevel - marketState.supportLevel) / midPrice;
    
    if (midPrice < marketState.supportLevel * 1.02 && priceRange > 0.01) {
      // Support wall
      const wallSize = this.normalDistributedSize(midPrice, 2.5, botAggression) * 10;
      buyOrders.push(this.createOrder(
        'buy',
        marketState.supportLevel * 0.998,
        wallSize,
        VIRTUAL_BOT_IDS[0]
      ));
    }
    
    if (midPrice > marketState.resistanceLevel * 0.98 && priceRange > 0.01) {
      // Resistance wall
      const wallSize = this.normalDistributedSize(midPrice, 2.5, botAggression) * 10;
      sellOrders.push(this.createOrder(
        'sell',
        marketState.resistanceLevel * 1.002,
        wallSize,
        VIRTUAL_BOT_IDS[1]
      ));
    }
    
    return { buyOrders, sellOrders };
  }
  
  private static getBaseSpread(regime: string): number {
    switch (regime) {
      case 'low': return 0.0008;
      case 'medium': return 0.0015;
      case 'high': return 0.003;
      case 'extreme': return 0.006;
      default: return 0.0015;
    }
  }
  
  private static normalDistributedSize(price: number, z: number, aggression: number): number {
    // Bell curve: most orders small, few large
    // z is standard deviations from mean
    const baseUsd = 20 * aggression; // Base size in USD
    const sizeUsd = baseUsd * Math.exp(z * 0.8); // Log-normal distribution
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

// ============== POISSON TRADE EXECUTOR ==============
class TradeExecutor {
  static generateTrades(
    midPrice: number,
    marketState: MarketState,
    tokenConfig: any
  ): any[] {
    const trades: any[] = [];
    
    // Trade intensity based on volatility and sentiment
    let baseIntensity = 3; // trades per cycle
    
    switch (marketState.volatilityRegime) {
      case 'low': baseIntensity = 2; break;
      case 'medium': baseIntensity = 4; break;
      case 'high': baseIntensity = 6; break;
      case 'extreme': baseIntensity = 10; break;
    }
    
    // Sentiment affects intensity
    baseIntensity *= 1 + Math.abs(marketState.sentiment) * 0.5;
    
    // Poisson-distributed trade count
    const tradeCount = poissonRandom(baseIntensity);
    
    let lastPrice = midPrice;
    
    for (let i = 0; i < tradeCount; i++) {
      // Micro-movement between trades
      const microMove = gaussianRandom(0, marketState.instantVolatility * 0.3);
      const tradePrice = lastPrice * (1 + microMove);
      
      // Trade size: log-normal distribution
      const sizeZ = Math.abs(gaussianRandom(0, 1));
      const baseUsd = 15 * (tokenConfig.bot_aggression || 1);
      const tradeUsd = baseUsd * Math.exp(sizeZ * 0.7);
      const tradeAmount = tradeUsd / tradePrice;
      
      // Direction biased by sentiment
      const buyProb = 0.5 + marketState.sentiment * 0.15;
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
      
      // Price walks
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
      console.log('[Market Maker v2] No active tokens');
      return new Response(JSON.stringify({ message: 'No tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrders = 0;
    let totalTrades = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      const tokenConfig = (token.algorithm_config as any) || {};
      
      console.log(`[MM v2] ${token.symbol} @ $${currentPrice.toFixed(8)}`);

      // === GET MARKET STATE ===
      let marketState: MarketState = tokenConfig.market_state || {
        sentiment: 0,
        sentimentMomentum: 0,
        volatilityRegime: 'medium',
        instantVolatility: 0.02,
        trendDirection: 0,
        trendStrength: 0,
        lastLogReturn: 0,
        meanReversion: 0,
        supportLevel: currentPrice * 0.9,
        resistanceLevel: currentPrice * 1.1,
        lastTradeTimestamp: Date.now(),
        tradeIntensity: 3,
      };

      // Get recent trades for analysis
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

      // === GBM PRICE UPDATE ===
      const gbm = new GBMPriceEngine(
        currentPrice,
        tokenConfig.volatility_factor || 0.02,
        tokenConfig.trend_bias || 0
      );
      
      let newPrice = gbm.nextPrice(
        currentPrice,
        marketState.sentiment,
        1 + (marketState.instantVolatility / 0.02 - 1) * 0.5
      );
      
      // Apply micro-volatility
      newPrice = gbm.microFluctuation(newPrice);
      
      // Soft clamp to prevent extreme moves
      const maxMove = 0.05 * (marketState.volatilityRegime === 'extreme' ? 2 : 1);
      newPrice = clamp(newPrice, currentPrice * (1 - maxMove), currentPrice * (1 + maxMove));

      // === CLEAR OLD BOT ORDERS ===
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // === BUILD DENSE ORDER BOOK ===
      const { buyOrders, sellOrders } = OrderBookBuilder.buildDenseOrderBook(
        newPrice,
        marketState,
        tokenConfig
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

      // === EXECUTE TRADES (POISSON) ===
      const trades = TradeExecutor.generateTrades(newPrice, marketState, tokenConfig);
      
      let finalPrice = newPrice;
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

      console.log(`[MM v2] ${token.symbol}: Sent=${marketState.sentiment.toFixed(2)}, Vol=${marketState.volatilityRegime}, Orders=${allOrders.length}, Trades=${trades.length}`);
    }

    return new Response(JSON.stringify({ 
      success: true, 
      orders: totalOrders, 
      trades: totalTrades 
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
