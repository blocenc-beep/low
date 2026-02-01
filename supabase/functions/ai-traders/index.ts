import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============== POOL-BOUND AI TRADERS ==============
// Key changes:
// 1. NO direct trades insert - only limit orders
// 2. NO token price updates - only trading-engine updates price
// 3. Pool balance check BEFORE any order
// 4. Ultra-tight price bands (0.05% max from current price)

// ============== TRADER PERSONALITIES ==============
interface TraderPersonality {
  name: string;
  type: 'whale' | 'scalper' | 'swing' | 'hodler' | 'fomo' | 'panic_seller' | 'smart_money' | 'retail';
  riskTolerance: number;
  patience: number;
  fearGreedSensitivity: number;
  tradeFrequency: number;
  positionSizing: { min: number; max: number };
  spreadTolerance: number;
}

// ULTRA-SMALL position sizes for pool-bound trading
const TRADER_TYPES: Record<string, TraderPersonality> = {
  whale: {
    name: 'Institutional Whale',
    type: 'whale',
    riskTolerance: 0.7,
    patience: 0.9,
    fearGreedSensitivity: 0.2,
    tradeFrequency: 0.2,
    positionSizing: { min: 30, max: 150 },
    spreadTolerance: 0.0003, // 0.03%
  },
  scalper: {
    name: 'Day Scalper',
    type: 'scalper',
    riskTolerance: 0.5,
    patience: 0.1,
    fearGreedSensitivity: 0.4,
    tradeFrequency: 0.6,
    positionSizing: { min: 5, max: 25 },
    spreadTolerance: 0.0002, // 0.02%
  },
  swing: {
    name: 'Swing Trader',
    type: 'swing',
    riskTolerance: 0.6,
    patience: 0.7,
    fearGreedSensitivity: 0.5,
    tradeFrequency: 0.3,
    positionSizing: { min: 15, max: 60 },
    spreadTolerance: 0.0004, // 0.04%
  },
  hodler: {
    name: 'Long Term Holder',
    type: 'hodler',
    riskTolerance: 0.8,
    patience: 1.0,
    fearGreedSensitivity: 0.1,
    tradeFrequency: 0.05,
    positionSizing: { min: 20, max: 80 },
    spreadTolerance: 0.0005, // 0.05%
  },
  smart_money: {
    name: 'Smart Money',
    type: 'smart_money',
    riskTolerance: 0.65,
    patience: 0.85,
    fearGreedSensitivity: 0.15,
    tradeFrequency: 0.25,
    positionSizing: { min: 25, max: 100 },
    spreadTolerance: 0.0004,
  },
  retail: {
    name: 'Retail Trader',
    type: 'retail',
    riskTolerance: 0.4,
    patience: 0.3,
    fearGreedSensitivity: 0.7,
    tradeFrequency: 0.4,
    positionSizing: { min: 5, max: 20 },
    spreadTolerance: 0.0003,
  },
};

// ============== POOL BALANCE CHECKER (HARD LOGIC) ==============
interface BotPool {
  id: string;
  token_id: string;
  usdt_balance: number;
  token_balance: number;
  max_usdt_per_trade: number;
  max_token_per_trade: number;
}

function canBotBuy(pool: BotPool | null, usdtAmount: number): boolean {
  if (!pool) return false;
  // HARD LOGIC: Must have enough USDT in pool
  if (pool.usdt_balance < usdtAmount) return false;
  // HARD LOGIC: Cannot exceed max per trade
  if (usdtAmount > pool.max_usdt_per_trade) return false;
  // HARD LOGIC: Cannot use more than 5% of pool in single order
  if (usdtAmount > pool.usdt_balance * 0.05) return false;
  return true;
}

function canBotSell(pool: BotPool | null, tokenAmount: number): boolean {
  if (!pool) return false;
  // HARD LOGIC: Must have enough tokens in pool
  if (pool.token_balance < tokenAmount) return false;
  // HARD LOGIC: Cannot exceed max per trade
  if (tokenAmount > pool.max_token_per_trade) return false;
  // HARD LOGIC: Cannot use more than 5% of pool in single order
  if (tokenAmount > pool.token_balance * 0.05) return false;
  return true;
}

// ============== MARKET SENTIMENT ==============
interface MarketSentiment {
  fearGreedIndex: number;
  trend: 'bullish' | 'bearish' | 'sideways';
  momentum: number;
  volatility: number;
}

function calculateMarketSentiment(recentPrices: number[]): MarketSentiment {
  if (recentPrices.length < 3) {
    return {
      fearGreedIndex: 50,
      trend: 'sideways',
      momentum: 0,
      volatility: 0.3,
    };
  }
  
  const recentAvg = recentPrices.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, recentPrices.length);
  const olderPrices = recentPrices.slice(-15, -5);
  const olderAvg = olderPrices.length > 0 
    ? olderPrices.reduce((a, b) => a + b, 0) / olderPrices.length 
    : recentAvg;
  
  const momentum = Math.max(-1, Math.min(1, ((recentAvg - olderAvg) / olderAvg) * 10));
  
  const priceChanges = recentPrices.slice(1).map((p, i) => Math.abs(p - recentPrices[i]) / recentPrices[i]);
  const volatility = priceChanges.length > 0 
    ? Math.min(1, priceChanges.reduce((a, b) => a + b, 0) / priceChanges.length * 30)
    : 0.3;
  
  let trend: 'bullish' | 'bearish' | 'sideways' = 'sideways';
  if (momentum > 0.2) trend = 'bullish';
  else if (momentum < -0.2) trend = 'bearish';
  
  let fearGreedIndex = 50;
  fearGreedIndex += momentum * 25;
  fearGreedIndex += (trend === 'bullish' ? 10 : trend === 'bearish' ? -10 : 0);
  fearGreedIndex = Math.max(0, Math.min(100, fearGreedIndex));
  
  return { fearGreedIndex, trend, momentum, volatility };
}

// ============== TRADING DECISIONS ==============
function shouldTraderActNow(personality: TraderPersonality, sentiment: MarketSentiment): boolean {
  let probability = personality.tradeFrequency * 0.7; // Reduced base probability
  
  if (personality.type === 'smart_money') {
    if (sentiment.fearGreedIndex < 25 || sentiment.fearGreedIndex > 75) probability *= 1.2;
  }
  
  if (personality.type === 'scalper') {
    probability *= (0.5 + sentiment.volatility * 0.5);
  }
  
  // Add randomness
  probability *= 0.7 + Math.random() * 0.6;
  
  return Math.random() < probability;
}

function decideBuySell(personality: TraderPersonality, sentiment: MarketSentiment): 'buy' | 'sell' {
  let buyProbability = 0.5;
  
  if (sentiment.trend === 'bullish') buyProbability += 0.1;
  if (sentiment.trend === 'bearish') buyProbability -= 0.1;
  
  switch (personality.type) {
    case 'smart_money':
      if (sentiment.fearGreedIndex < 30) buyProbability += 0.2;
      if (sentiment.fearGreedIndex > 70) buyProbability -= 0.2;
      break;
    case 'hodler':
      buyProbability += 0.15;
      break;
    case 'scalper':
      buyProbability += sentiment.momentum * 0.2;
      break;
    default:
      buyProbability += sentiment.momentum * 0.15;
  }
  
  buyProbability += (Math.random() - 0.5) * 0.2;
  
  return Math.random() < buyProbability ? 'buy' : 'sell';
}

// ============== ULTRA-TIGHT LIMIT ORDER PRICING ==============
// Orders are placed within 0.01%-0.05% of current price
// This ensures smooth price movement when matched
function calculateLimitOrderPrice(
  side: 'buy' | 'sell',
  currentPrice: number,
  personality: TraderPersonality
): number {
  // Base offset: 0.01% to 0.05% from current price
  const minOffset = 0.0001; // 0.01%
  const maxOffset = personality.spreadTolerance; // 0.02%-0.05%
  
  const offset = minOffset + Math.random() * (maxOffset - minOffset);
  
  if (side === 'buy') {
    // Buy orders slightly below current price
    return currentPrice * (1 - offset);
  } else {
    // Sell orders slightly above current price
    return currentPrice * (1 + offset);
  }
}

function calculatePositionSize(personality: TraderPersonality): number {
  const { min, max } = personality.positionSizing;
  
  // Log-normal distribution for realistic sizes
  const logMean = Math.log((min + max) / 2);
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  const rawSize = Math.exp(z0 * 0.3 + logMean);
  
  return Math.max(min, Math.min(max, rawSize));
}

function assignPersonality(botIndex: number): TraderPersonality {
  const types = Object.keys(TRADER_TYPES);
  const weights = { retail: 35, scalper: 25, swing: 15, smart_money: 12, hodler: 8, whale: 5 };
  
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const hash = (botIndex * 2654435761) % totalWeight;
  
  let cumulative = 0;
  for (const [type, weight] of Object.entries(weights)) {
    cumulative += weight;
    if (hash < cumulative) {
      return TRADER_TYPES[type];
    }
  }
  
  return TRADER_TYPES.retail;
}

// ============== MAIN HANDLER ==============
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[AI Traders] Starting pool-bound trading cycle...');

    // Get ALL listed tokens
    const { data: tokens } = await supabaseClient
      .from('tokens')
      .select('*')
      .eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] Found ${tokens.length} tokens`);

    let totalOrdersCreated = 0;
    let totalOrdersSkipped = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      
      if (currentPrice <= 0) continue;

      // CRITICAL: Fetch pool for this token
      const { data: pool } = await supabaseClient
        .from('bot_pools')
        .select('id, token_id, usdt_balance, token_balance, max_usdt_per_trade, max_token_per_trade')
        .eq('token_id', token.id)
        .maybeSingle();

      if (!pool) {
        console.log(`[AI Traders] ${token.symbol}: No pool found, skipping`);
        continue;
      }

      console.log(`[AI Traders] ${token.symbol}: Pool USDT=$${pool.usdt_balance.toFixed(2)}, Tokens=${pool.token_balance.toFixed(2)}`);

      // Get recent prices for sentiment analysis
      const { data: recentTrades } = await supabaseClient
        .from('trades')
        .select('price')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(20);
      
      const recentPrices = recentTrades?.map(t => parseFloat(String(t.price))) || [currentPrice];
      const sentiment = calculateMarketSentiment(recentPrices);
      
      console.log(`[AI Traders] ${token.symbol}: FGI=${sentiment.fearGreedIndex.toFixed(0)}, Trend=${sentiment.trend}`);

      // Clear old stale bot orders (older than 5 minutes)
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open')
        .lt('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString());

      const newOrders: any[] = [];
      
      // Generate orders from 8-15 virtual traders
      const numTraders = 8 + Math.floor(Math.random() * 8);
      
      for (let botIdx = 0; botIdx < numTraders; botIdx++) {
        const personality = assignPersonality(botIdx);
        
        // Should this trader act now?
        if (!shouldTraderActNow(personality, sentiment)) continue;
        
        // Decide buy or sell
        const side = decideBuySell(personality, sentiment);
        
        // Calculate position size in USD
        const usdSize = calculatePositionSize(personality);
        
        // Calculate limit order price (ALWAYS limit orders, never market)
        const orderPrice = calculateLimitOrderPrice(side, currentPrice, personality);
        const tokenAmount = usdSize / orderPrice;
        
        // ========== POOL BALANCE CHECK (HARD LOGIC) ==========
        if (side === 'buy') {
          if (!canBotBuy(pool, usdSize)) {
            console.log(`[AI Traders] ${token.symbol}: Buy order BLOCKED - insufficient pool USDT`);
            totalOrdersSkipped++;
            continue;
          }
        } else {
          if (!canBotSell(pool, tokenAmount)) {
            console.log(`[AI Traders] ${token.symbol}: Sell order BLOCKED - insufficient pool tokens`);
            totalOrdersSkipped++;
            continue;
          }
        }
        
        // Place limit order (NO direct trade execution)
        newOrders.push({
          user_id: `00000000-0001-0000-0000-00000000000${(botIdx % 10) + 1}`,
          token_id: token.id,
          order_type: 'limit',
          side,
          price: orderPrice,
          amount: tokenAmount,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }

      // Insert orders (trading-engine will match them)
      if (newOrders.length > 0) {
        const { error } = await supabaseClient.from('orders').insert(newOrders);
        if (!error) {
          totalOrdersCreated += newOrders.length;
          console.log(`[AI Traders] ${token.symbol}: Created ${newOrders.length} limit orders`);
        }
      }
      
      // NOTE: We do NOT update token price here
      // NOTE: We do NOT insert trades here
      // The trading-engine will match orders and update prices
    }

    console.log(`[AI Traders] Cycle complete: ${totalOrdersCreated} orders created, ${totalOrdersSkipped} skipped`);

    return new Response(JSON.stringify({ 
      success: true, 
      tokensProcessed: tokens.length,
      ordersCreated: totalOrdersCreated,
      ordersSkipped: totalOrdersSkipped,
      note: 'Pool-bound trading: Only limit orders placed, no direct price updates',
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[AI Traders] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
