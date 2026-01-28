import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs for market making
const VIRTUAL_BOT_IDS = [
  '00000000-0001-0000-0000-000000000001',
  '00000000-0001-0000-0000-000000000002',
  '00000000-0001-0000-0000-000000000003',
  '00000000-0001-0000-0000-000000000004',
  '00000000-0001-0000-0000-000000000005',
];

// ============== MARKET STATE TRACKING ==============
interface MarketState {
  trend: 'bullish' | 'bearish' | 'sideways';
  momentum: number; // -1 to 1
  volatility: number; // 0 to 1
  supportLevel: number;
  resistanceLevel: number;
  lastPatternType: string;
  patternProgress: number; // 0 to 1
}

// ============== CHART PATTERN GENERATORS ==============
const CHART_PATTERNS = {
  // Bullish patterns
  'double_bottom': { direction: 1, duration: 15, complexity: 'medium' },
  'ascending_triangle': { direction: 1, duration: 20, complexity: 'high' },
  'bull_flag': { direction: 1, duration: 10, complexity: 'low' },
  'cup_and_handle': { direction: 1, duration: 25, complexity: 'high' },
  'inverse_head_shoulders': { direction: 1, duration: 20, complexity: 'high' },
  
  // Bearish patterns  
  'double_top': { direction: -1, duration: 15, complexity: 'medium' },
  'descending_triangle': { direction: -1, duration: 20, complexity: 'high' },
  'bear_flag': { direction: -1, duration: 10, complexity: 'low' },
  'head_and_shoulders': { direction: -1, duration: 20, complexity: 'high' },
  
  // Neutral/Consolidation
  'sideways_channel': { direction: 0, duration: 12, complexity: 'low' },
  'symmetrical_triangle': { direction: 0, duration: 18, complexity: 'medium' },
};

function getPatternPriceModifier(pattern: string, progress: number, basePrice: number): number {
  const p = progress; // 0 to 1
  
  switch (pattern) {
    case 'double_bottom':
      // First dip, recovery, second dip, breakout
      if (p < 0.25) return -0.03 * Math.sin(p * 4 * Math.PI);
      if (p < 0.5) return 0.01 * (p - 0.25) * 4;
      if (p < 0.75) return -0.025 * Math.sin((p - 0.5) * 4 * Math.PI);
      return 0.04 * (p - 0.75) * 4;
      
    case 'ascending_triangle':
      // Higher lows, flat resistance
      const wave = Math.sin(p * 6 * Math.PI) * 0.015;
      return wave + (p * 0.02); // Upward drift with oscillation
      
    case 'bull_flag':
      // Sharp rise, slight pullback, continuation
      if (p < 0.3) return 0.05 * (p / 0.3);
      if (p < 0.7) return 0.05 - 0.015 * ((p - 0.3) / 0.4);
      return 0.035 + 0.04 * ((p - 0.7) / 0.3);
      
    case 'cup_and_handle':
      // U shape cup, small handle dip, breakout
      if (p < 0.6) return -0.04 * Math.sin(p * Math.PI / 0.6);
      if (p < 0.8) return -0.01 * Math.sin((p - 0.6) * Math.PI / 0.2);
      return 0.03 * ((p - 0.8) / 0.2);
      
    case 'double_top':
      if (p < 0.25) return 0.03 * Math.sin(p * 4 * Math.PI);
      if (p < 0.5) return -0.01 * (p - 0.25) * 4;
      if (p < 0.75) return 0.025 * Math.sin((p - 0.5) * 4 * Math.PI);
      return -0.04 * (p - 0.75) * 4;
      
    case 'head_and_shoulders':
      // Left shoulder, head, right shoulder, breakdown
      if (p < 0.2) return 0.02 * Math.sin(p * 5 * Math.PI);
      if (p < 0.5) return 0.04 * Math.sin((p - 0.2) * Math.PI / 0.3);
      if (p < 0.7) return 0.02 * Math.sin((p - 0.5) * 5 * Math.PI);
      return -0.05 * ((p - 0.7) / 0.3);
      
    case 'sideways_channel':
      return 0.02 * Math.sin(p * 8 * Math.PI);
      
    case 'symmetrical_triangle':
      const amplitude = 0.03 * (1 - p);
      return amplitude * Math.sin(p * 10 * Math.PI);
      
    default:
      return (Math.random() - 0.5) * 0.02;
  }
}

// ============== SUPPORT/RESISTANCE DETECTION ==============
function calculateSupportResistance(recentPrices: number[]): { support: number; resistance: number } {
  if (recentPrices.length < 5) {
    const avgPrice = recentPrices.reduce((a, b) => a + b, 0) / recentPrices.length || 1;
    return { support: avgPrice * 0.95, resistance: avgPrice * 1.05 };
  }
  
  const sorted = [...recentPrices].sort((a, b) => a - b);
  const lows = sorted.slice(0, Math.ceil(sorted.length * 0.2));
  const highs = sorted.slice(-Math.ceil(sorted.length * 0.2));
  
  return {
    support: lows.reduce((a, b) => a + b, 0) / lows.length,
    resistance: highs.reduce((a, b) => a + b, 0) / highs.length,
  };
}

// ============== MOMENTUM CALCULATION ==============
function calculateMomentum(recentPrices: number[]): number {
  if (recentPrices.length < 3) return 0;
  
  const recent = recentPrices.slice(-5);
  const older = recentPrices.slice(-10, -5);
  
  if (older.length === 0) return 0;
  
  const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
  const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;
  
  const momentum = (recentAvg - olderAvg) / olderAvg;
  return Math.max(-1, Math.min(1, momentum * 20)); // Normalize to -1 to 1
}

// ============== TREND DETECTION ==============
function detectTrend(momentum: number, recentPrices: number[]): 'bullish' | 'bearish' | 'sideways' {
  if (recentPrices.length < 5) return 'sideways';
  
  const firstHalf = recentPrices.slice(0, Math.floor(recentPrices.length / 2));
  const secondHalf = recentPrices.slice(Math.floor(recentPrices.length / 2));
  
  const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
  const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
  
  const trendStrength = (secondAvg - firstAvg) / firstAvg;
  
  if (trendStrength > 0.01 && momentum > 0.2) return 'bullish';
  if (trendStrength < -0.01 && momentum < -0.2) return 'bearish';
  return 'sideways';
}

// ============== SELECT NEXT PATTERN ==============
function selectNextPattern(marketState: MarketState): string {
  const patterns = Object.keys(CHART_PATTERNS);
  const patternConfig = CHART_PATTERNS as Record<string, { direction: number; duration: number; complexity: string }>;
  
  // Weight patterns based on current trend
  const weightedPatterns: { pattern: string; weight: number }[] = patterns.map(pattern => {
    const config = patternConfig[pattern];
    let weight = 1;
    
    // Trend alignment bonus
    if (marketState.trend === 'bullish' && config.direction > 0) weight *= 2;
    if (marketState.trend === 'bearish' && config.direction < 0) weight *= 2;
    if (marketState.trend === 'sideways' && config.direction === 0) weight *= 2;
    
    // Counter-trend patterns less likely but possible (reversals)
    if (marketState.momentum > 0.5 && config.direction < 0) weight *= 0.3;
    if (marketState.momentum < -0.5 && config.direction > 0) weight *= 0.3;
    
    return { pattern, weight };
  });
  
  // Weighted random selection
  const totalWeight = weightedPatterns.reduce((sum, p) => sum + p.weight, 0);
  let random = Math.random() * totalWeight;
  
  for (const { pattern, weight } of weightedPatterns) {
    random -= weight;
    if (random <= 0) return pattern;
  }
  
  return 'sideways_channel';
}

// ============== REALISTIC ORDER BOOK BUILDING ==============
function buildRealisticOrderBook(
  basePrice: number,
  marketState: MarketState,
  spreadMultiplier: number,
  botAggression: number
): { buyOrders: any[]; sellOrders: any[] } {
  const buyOrders: any[] = [];
  const sellOrders: any[] = [];
  
  // Dynamic spread based on volatility
  const baseSpread = 0.001 + (marketState.volatility * 0.005);
  
  // Order depth levels with realistic distribution
  const levels = [
    { depth: 0.001, size: 0.3, variance: 0.5 },
    { depth: 0.002, size: 0.5, variance: 0.4 },
    { depth: 0.004, size: 0.8, variance: 0.3 },
    { depth: 0.008, size: 1.2, variance: 0.3 },
    { depth: 0.015, size: 2.0, variance: 0.2 },
    { depth: 0.025, size: 3.5, variance: 0.2 },
    { depth: 0.040, size: 6.0, variance: 0.15 },
  ];
  
  // Asymmetric book based on trend
  const buyBias = marketState.trend === 'bullish' ? 1.3 : 
                  marketState.trend === 'bearish' ? 0.7 : 1.0;
  const sellBias = 2 - buyBias;
  
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i];
    const spread = (baseSpread + level.depth) * spreadMultiplier;
    
    // Add variance to make it look natural
    const buySpread = spread * (1 + (Math.random() - 0.5) * level.variance);
    const sellSpread = spread * (1 + (Math.random() - 0.5) * level.variance);
    
    // Calculate sizes
    const baseSize = (100 / basePrice) * level.size * botAggression;
    const buySize = baseSize * buyBias * (0.6 + Math.random() * 0.8);
    const sellSize = baseSize * sellBias * (0.6 + Math.random() * 0.8);
    
    const buyBotId = VIRTUAL_BOT_IDS[i % VIRTUAL_BOT_IDS.length];
    const sellBotId = VIRTUAL_BOT_IDS[(i + 3) % VIRTUAL_BOT_IDS.length];
    
    // Buy order
    buyOrders.push({
      user_id: buyBotId,
      side: 'buy',
      order_type: 'limit',
      price: basePrice * (1 - buySpread),
      amount: buySize,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
    
    // Sell order
    sellOrders.push({
      user_id: sellBotId,
      side: 'sell',
      order_type: 'limit',
      price: basePrice * (1 + sellSpread),
      amount: sellSize,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
    
    // Add some "iceberg" orders (multiple orders at similar prices)
    if (i >= 3 && Math.random() > 0.5) {
      const icebergCount = Math.floor(Math.random() * 3) + 1;
      for (let j = 0; j < icebergCount; j++) {
        const offset = (Math.random() - 0.5) * 0.002;
        const iceSize = buySize * (0.2 + Math.random() * 0.3);
        
        buyOrders.push({
          user_id: VIRTUAL_BOT_IDS[(i + j) % VIRTUAL_BOT_IDS.length],
          side: 'buy',
          order_type: 'limit',
          price: basePrice * (1 - buySpread + offset),
          amount: iceSize,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }
    }
  }
  
  // Add support/resistance walls
  if (Math.abs(basePrice - marketState.supportLevel) / basePrice < 0.05) {
    // Strong buy wall near support
    buyOrders.push({
      user_id: VIRTUAL_BOT_IDS[0],
      side: 'buy',
      order_type: 'limit',
      price: marketState.supportLevel * 0.998,
      amount: (500 / basePrice) * botAggression,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
  }
  
  if (Math.abs(basePrice - marketState.resistanceLevel) / basePrice < 0.05) {
    // Strong sell wall near resistance
    sellOrders.push({
      user_id: VIRTUAL_BOT_IDS[1],
      side: 'sell',
      order_type: 'limit',
      price: marketState.resistanceLevel * 1.002,
      amount: (500 / basePrice) * botAggression,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
  }
  
  return { buyOrders, sellOrders };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    // Get all active tokens
    const { data: tokens } = await supabase.from('tokens').select('*').eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      console.log('[Smart MM] No active tokens found');
      return new Response(JSON.stringify({ message: 'No active tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrdersPlaced = 0;
    let tradesExecuted = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      console.log(`[Smart MM] Processing token ${token.symbol} @ $${currentPrice}`);

      // GET TOKEN-SPECIFIC ALGORITHM CONFIG
      const algoConfig = (token.algorithm_config as any) || {};
      const spreadMultiplier = algoConfig.spread_multiplier || 1.0;
      const volatilityFactor = algoConfig.volatility_factor || 0.02;
      const botAggression = algoConfig.bot_aggression || 1.0;
      
      // Get recent trades for analysis
      const { data: recentTrades } = await supabase
        .from('trades')
        .select('price, created_at')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(50);
      
      const recentPrices = recentTrades?.map(t => parseFloat(String(t.price))) || [currentPrice];
      
      // Calculate market state
      const momentum = calculateMomentum(recentPrices);
      const trend = detectTrend(momentum, recentPrices);
      const { support, resistance } = calculateSupportResistance(recentPrices);
      
      // Get or initialize pattern state
      let patternState = algoConfig.pattern_state || {
        currentPattern: 'sideways_channel',
        patternProgress: 0,
        patternStartPrice: currentPrice,
      };
      
      // Update pattern progress
      patternState.patternProgress += 0.05 + Math.random() * 0.05;
      
      // Check if pattern completed, select new one
      if (patternState.patternProgress >= 1) {
        const marketState: MarketState = {
          trend,
          momentum,
          volatility: volatilityFactor,
          supportLevel: support,
          resistanceLevel: resistance,
          lastPatternType: patternState.currentPattern,
          patternProgress: 0,
        };
        
        patternState.currentPattern = selectNextPattern(marketState);
        patternState.patternProgress = 0;
        patternState.patternStartPrice = currentPrice;
        console.log(`[Smart MM] New pattern: ${patternState.currentPattern}`);
      }
      
      // Calculate new price based on pattern
      const patternModifier = getPatternPriceModifier(
        patternState.currentPattern,
        patternState.patternProgress,
        patternState.patternStartPrice
      );
      
      // Add some noise for natural appearance
      const noise = (Math.random() - 0.5) * 0.003 * volatilityFactor;
      const newPrice = currentPrice * (1 + patternModifier + noise);
      
      // Ensure price stays reasonable
      const clampedPrice = Math.max(newPrice, currentPrice * 0.9);
      const finalPrice = Math.min(clampedPrice, currentPrice * 1.1);
      
      // Save pattern state
      await supabase
        .from('tokens')
        .update({
          algorithm_config: {
            ...algoConfig,
            pattern_state: patternState,
          }
        })
        .eq('id', token.id);

      // Clear old bot orders
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // Build realistic order book
      const marketState: MarketState = {
        trend,
        momentum,
        volatility: volatilityFactor,
        supportLevel: support,
        resistanceLevel: resistance,
        lastPatternType: patternState.currentPattern,
        patternProgress: patternState.patternProgress,
      };
      
      const { buyOrders, sellOrders } = buildRealisticOrderBook(
        finalPrice,
        marketState,
        spreadMultiplier,
        botAggression
      );
      
      const allOrders = [...buyOrders, ...sellOrders].map(o => ({
        ...o,
        token_id: token.id,
      }));

      // Insert all orders at once
      if (allOrders.length > 0) {
        const { error: insertError } = await supabase.from('orders').insert(allOrders);
        if (insertError) {
          console.error('[Smart MM] Order insert error:', insertError);
        } else {
          totalOrdersPlaced += allOrders.length;
          console.log(`[Smart MM] Placed ${allOrders.length} orders for ${token.symbol}`);
        }
      }

      // Execute pattern-driven trades
      const tradeCount = 2 + Math.floor(Math.random() * 4);
      let lastTradePrice = finalPrice;
      
      for (let i = 0; i < tradeCount; i++) {
        const microNoise = (Math.random() - 0.5) * 0.002;
        const tradePrice = lastTradePrice * (1 + microNoise);
        
        // Volume varies with trend strength
        const volumeMultiplier = 0.5 + Math.abs(momentum) * 1.5;
        const baseAmount = (30 / tradePrice) * volumeMultiplier * (0.5 + Math.random());
        
        const buyerBot = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
        const sellerBot = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
        
        const { error: tradeError } = await supabase.from('trades').insert({
          token_id: token.id,
          buyer_id: buyerBot,
          seller_id: sellerBot,
          price: tradePrice,
          amount: baseAmount,
          total: baseAmount * tradePrice,
        });

        if (!tradeError) {
          tradesExecuted++;
          lastTradePrice = tradePrice;
        }
      }
      
      // Update token price
      await supabase
        .from('tokens')
        .update({ 
          current_price: lastTradePrice,
          market_price: lastTradePrice,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + (tradesExecuted * 30),
        })
        .eq('id', token.id);
        
      console.log(`[Smart MM] ${token.symbol}: Pattern=${patternState.currentPattern}, Progress=${(patternState.patternProgress * 100).toFixed(0)}%, Trend=${trend}`);
    }

    console.log(`[Smart MM] Complete: ${totalOrdersPlaced} orders, ${tradesExecuted} trades`);

    return new Response(JSON.stringify({ 
      success: true, 
      orders_placed: totalOrdersPlaced,
      trades_executed: tradesExecuted,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Smart MM] Error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
