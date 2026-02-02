import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============== GLOBAL PRICE LIMITS (EXCHANGE PROTECTION) ==============
const PRICE_LIMITS = {
  MAX_SINGLE_TRADE_IMPACT: 0.00002, // 0.002% max per trade - ULTRA-TIGHT!
  MAX_CYCLE_IMPACT: 0.0001,          // 0.01% max per AI trader cycle
  MAX_MARKET_SLIPPAGE: 0.0001,       // 0.01% max slippage (was 0.2%)
};

// ============== EXCHANGE PNL PROTECTION ==============
interface ExchangeInventory {
  tokenId: string;
  netPosition: number;  // Positive = exchange owns tokens, Negative = users own
  totalBuyValue: number;
  totalSellValue: number;
}

const MAX_INVENTORY_VALUE = 10000; // $10k max exposure per token

function shouldBlockTrade(
  side: 'buy' | 'sell',
  amount: number,
  price: number,
  inventory: ExchangeInventory
): boolean {
  if (side === 'buy') {
    const newPosition = inventory.netPosition + (amount * price);
    return newPosition > MAX_INVENTORY_VALUE;
  } else {
    const newPosition = inventory.netPosition - (amount * price);
    return newPosition < -MAX_INVENTORY_VALUE;
  }
}

// ============== SELF-LEARNING BOT SYSTEM ==============
interface BotMemory {
  patternSuccess: Record<string, { trades: number; wins: number }>;
  conditionSuccess: Record<string, { trades: number; success: number }>;
  bestHours: Record<number, { trades: number; success: number }>;
  totalPnl: number;
  lastEntryPrice: number;
  lastEntrySide: string;
}

class LearningBot {
  constructor(
    private botId: string,
    private memory: BotMemory,
    private personality: TraderPersonality
  ) {}
  
  // Use learned patterns to make smarter decisions
  shouldTradeNow(
    pattern: string,
    condition: string,
    hour: number
  ): { shouldTrade: boolean; confidence: number } {
    let confidence = 0.5; // Base 50%
    
    // Pattern-based confidence
    const patternData = this.memory.patternSuccess[pattern];
    if (patternData && patternData.trades >= 5) {
      const winRate = patternData.wins / patternData.trades;
      confidence += (winRate - 0.5) * 0.3; // Adjust by win rate
    }
    
    // Condition-based confidence
    const conditionData = this.memory.conditionSuccess[condition];
    if (conditionData && conditionData.trades >= 5) {
      confidence += (conditionData.success - 0.5) * 0.2;
    }
    
    // Hour-based confidence
    const hourData = this.memory.bestHours[hour];
    if (hourData && hourData.trades >= 3) {
      confidence += (hourData.success - 0.5) * 0.1;
    }
    
    // Risk tolerance adjustment
    const threshold = 0.5 - (this.personality.riskTolerance - 0.5) * 0.2;
    
    return {
      shouldTrade: confidence > threshold,
      confidence: Math.max(0, Math.min(1, confidence)),
    };
  }
  
  // Learn optimal position sizing from history
  getLearnedPositionSize(baseSize: number, confidence: number): number {
    // Higher confidence = larger position
    const sizeMultiplier = 0.5 + confidence * 1.0; // 0.5x to 1.5x
    
    // Reduce size if overall PnL is negative (risk management)
    const pnlAdjustment = this.memory.totalPnl < 0 ? 0.7 : 1.0;
    
    return baseSize * sizeMultiplier * pnlAdjustment;
  }
  
  getMemory(): BotMemory {
    return this.memory;
  }
}

// Load bot memory from database
async function loadBotMemory(supabase: any, botId: string, tokenId: string): Promise<BotMemory> {
  const { data } = await supabase
    .from('bot_learning_memory')
    .select('*')
    .eq('bot_id', botId)
    .eq('token_id', tokenId)
    .maybeSingle();
  
  if (data) {
    return {
      patternSuccess: data.pattern_success || {},
      conditionSuccess: data.optimal_conditions || {},
      bestHours: data.best_hours || {},
      totalPnl: parseFloat(String(data.total_pnl || 0)),
      lastEntryPrice: parseFloat(String(data.last_entry_price || 0)),
      lastEntrySide: data.last_entry_side || 'buy',
    };
  }
  
  return {
    patternSuccess: {},
    conditionSuccess: {},
    bestHours: {},
    totalPnl: 0,
    lastEntryPrice: 0,
    lastEntrySide: 'buy',
  };
}

// Save bot memory to database
async function saveBotMemory(
  supabase: any, 
  botId: string, 
  tokenId: string, 
  memory: BotMemory,
  tradeOutcome: { profitable: boolean; pnl: number; pattern: string; condition: string; hour: number } | null
): Promise<void> {
  // Update memory with trade outcome if provided
  if (tradeOutcome) {
    // Update pattern success
    if (!memory.patternSuccess[tradeOutcome.pattern]) {
      memory.patternSuccess[tradeOutcome.pattern] = { trades: 0, wins: 0 };
    }
    memory.patternSuccess[tradeOutcome.pattern].trades++;
    if (tradeOutcome.profitable) memory.patternSuccess[tradeOutcome.pattern].wins++;
    
    // Update condition success
    if (!memory.conditionSuccess[tradeOutcome.condition]) {
      memory.conditionSuccess[tradeOutcome.condition] = { trades: 0, success: 0 };
    }
    const condData = memory.conditionSuccess[tradeOutcome.condition];
    condData.trades++;
    condData.success = ((condData.success * (condData.trades - 1)) + (tradeOutcome.profitable ? 1 : 0)) / condData.trades;
    
    // Update hour success
    if (!memory.bestHours[tradeOutcome.hour]) {
      memory.bestHours[tradeOutcome.hour] = { trades: 0, success: 0 };
    }
    const hourData = memory.bestHours[tradeOutcome.hour];
    hourData.trades++;
    hourData.success = ((hourData.success * (hourData.trades - 1)) + (tradeOutcome.profitable ? 1 : 0)) / hourData.trades;
    
    // Update total PnL
    memory.totalPnl += tradeOutcome.pnl;
  }
  
  await supabase
    .from('bot_learning_memory')
    .upsert({
      bot_id: botId,
      token_id: tokenId,
      pattern_success: memory.patternSuccess,
      optimal_conditions: memory.conditionSuccess,
      best_hours: memory.bestHours,
      total_pnl: memory.totalPnl,
      last_entry_price: memory.lastEntryPrice,
      last_entry_side: memory.lastEntrySide,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'bot_id,token_id' });
}

function getMarketCondition(sentiment: MarketSentiment): string {
  const trend = sentiment.trend;
  const volatility = sentiment.volatility > 0.5 ? 'high_vol' : 'low_vol';
  return `${trend}_${volatility}`;
}

function clampTradePrice(proposedPrice: number, anchorPrice: number): number {
  const maxMove = anchorPrice * PRICE_LIMITS.MAX_SINGLE_TRADE_IMPACT;
  const actualMove = proposedPrice - anchorPrice;
  
  if (Math.abs(actualMove) > maxMove) {
    return anchorPrice + (actualMove > 0 ? maxMove : -maxMove);
  }
  return proposedPrice;
}

// ============== TRADER PERSONALITIES ==============
interface TraderPersonality {
  name: string;
  type: 'whale' | 'scalper' | 'swing' | 'hodler' | 'fomo' | 'panic_seller' | 'smart_money' | 'retail';
  riskTolerance: number;
  patience: number;
  fearGreedSensitivity: number;
  preferredOrderType: 'market' | 'limit' | 'mixed';
  tradeFrequency: number;
  positionSizing: { min: number; max: number };
  spreadTolerance: number;
}

// KUCOIN-LEVEL ULTRA-SMALL POSITION SIZES for smooth price movements
const TRADER_TYPES: Record<string, TraderPersonality> = {
  whale: {
    name: 'Institutional Whale',
    type: 'whale',
    riskTolerance: 0.7,
    patience: 0.9,
    fearGreedSensitivity: 0.2,
    preferredOrderType: 'limit',
    tradeFrequency: 0.25,
    positionSizing: { min: 25, max: 125 },
    spreadTolerance: 0.005, // Reduced from 0.015 to 0.5%
  },
  scalper: {
    name: 'Day Scalper',
    type: 'scalper',
    riskTolerance: 0.5,
    patience: 0.1,
    fearGreedSensitivity: 0.4,
    preferredOrderType: 'market',
    tradeFrequency: 0.7,
    positionSizing: { min: 1.5, max: 7.5 },
    spreadTolerance: 0.001, // Reduced from 0.003 to 0.1%
  },
  swing: {
    name: 'Swing Trader',
    type: 'swing',
    riskTolerance: 0.6,
    patience: 0.7,
    fearGreedSensitivity: 0.5,
    preferredOrderType: 'limit',
    tradeFrequency: 0.35,
    positionSizing: { min: 5, max: 25 },
    spreadTolerance: 0.003, // Reduced from 0.01 to 0.3%
  },
  hodler: {
    name: 'Long Term Holder',
    type: 'hodler',
    riskTolerance: 0.8,
    patience: 1.0,
    fearGreedSensitivity: 0.1,
    preferredOrderType: 'limit',
    tradeFrequency: 0.08,
    positionSizing: { min: 7.5, max: 50 },
    spreadTolerance: 0.006, // Reduced from 0.02 to 0.6%
  },
  fomo: {
    name: 'FOMO Buyer',
    type: 'fomo',
    riskTolerance: 0.3,
    patience: 0.05,
    fearGreedSensitivity: 0.95,
    preferredOrderType: 'market',
    tradeFrequency: 0.5,
    positionSizing: { min: 2.5, max: 12.5 },
    spreadTolerance: 0.001, // 0.1%
  },
  panic_seller: {
    name: 'Panic Seller',
    type: 'panic_seller',
    riskTolerance: 0.2,
    patience: 0.05,
    fearGreedSensitivity: 0.9,
    preferredOrderType: 'market',
    tradeFrequency: 0.4,
    positionSizing: { min: 2.5, max: 15 },
    spreadTolerance: 0.001, // 0.1%
  },
  smart_money: {
    name: 'Smart Money',
    type: 'smart_money',
    riskTolerance: 0.65,
    patience: 0.85,
    fearGreedSensitivity: 0.15,
    preferredOrderType: 'limit',
    tradeFrequency: 0.3,
    positionSizing: { min: 12.5, max: 75 },
    spreadTolerance: 0.006, // Reduced from 0.02 to 0.6%
  },
  retail: {
    name: 'Retail Trader',
    type: 'retail',
    riskTolerance: 0.4,
    patience: 0.3,
    fearGreedSensitivity: 0.7,
    preferredOrderType: 'mixed',
    tradeFrequency: 0.45,
    positionSizing: { min: 1.5, max: 7.5 },
    spreadTolerance: 0.003, // Reduced from 0.008 to 0.3%
  },
};

// Human-like bot names
const BOT_NAMES = [
  'alex_trades', 'moonboy420', 'crypto_king', 'jessica_eth', 'whale_hunter',
  'diamond_hands', 'lambo_soon', 'degen_master', 'btc_maxi', 'eth_believer',
  'pump_master', 'hodl_gang', 'ape_strong', 'to_the_moon', 'buy_dip',
  'rekt_again', 'paper_hands', 'fomo_buyer', 'chad_trader', 'wojak_sad',
  'pepe_holder', 'shib_army', 'doge_fan', 'nft_flipper', 'defi_degen',
  'yield_farmer', 'liquidity_pro', 'gas_saver', 'rug_detector', 'early_bird',
  'late_fomo', 'swing_king', 'scalper_pro', 'whale_watcher', 'smart_money',
  'retail_andy', 'institution_larry', 'hedge_fund_h', 'quant_queen', 'algo_master',
  'sarah_crypto', 'mike_hodl', 'john_trade', 'emma_defi', 'david_nft',
  'lisa_moon', 'chris_pump', 'anna_degen', 'tom_whale', 'kate_diamond'
];

// ============== MARKET SENTIMENT ==============
interface MarketSentiment {
  fearGreedIndex: number;
  trend: 'bullish' | 'bearish' | 'sideways';
  momentum: number;
  volatility: number;
  volume24hChange: number;
}

function calculateMarketSentiment(
  recentPrices: number[],
  currentPrice: number,
  volume24h: number,
  prevVolume24h: number
): MarketSentiment {
  if (recentPrices.length < 3) {
    return {
      fearGreedIndex: 50,
      trend: 'sideways',
      momentum: 0,
      volatility: 0.5,
      volume24hChange: 0,
    };
  }
  
  const recentAvg = recentPrices.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, recentPrices.length);
  const olderPrices = recentPrices.slice(-15, -5);
  const olderAvg = olderPrices.length > 0 
    ? olderPrices.reduce((a, b) => a + b, 0) / olderPrices.length 
    : recentAvg;
  
  const momentum = Math.max(-1, Math.min(1, ((recentAvg - olderAvg) / olderAvg) * 15));
  
  const priceChanges = recentPrices.slice(1).map((p, i) => Math.abs(p - recentPrices[i]) / recentPrices[i]);
  const volatility = priceChanges.length > 0 
    ? Math.min(1, priceChanges.reduce((a, b) => a + b, 0) / priceChanges.length * 50)
    : 0.3;
  
  let trend: 'bullish' | 'bearish' | 'sideways' = 'sideways';
  if (momentum > 0.3) trend = 'bullish';
  else if (momentum < -0.3) trend = 'bearish';
  
  const volumeChange = prevVolume24h > 0 ? ((volume24h - prevVolume24h) / prevVolume24h) * 100 : 0;
  
  let fearGreedIndex = 50;
  fearGreedIndex += momentum * 30;
  fearGreedIndex += (trend === 'bullish' ? 10 : trend === 'bearish' ? -10 : 0);
  fearGreedIndex += Math.min(15, volumeChange / 5);
  fearGreedIndex -= volatility * 20;
  
  fearGreedIndex = Math.max(0, Math.min(100, fearGreedIndex));
  
  return {
    fearGreedIndex,
    trend,
    momentum,
    volatility,
    volume24hChange: volumeChange,
  };
}

// ============== HUMAN-LIKE ORDER TIMING ==============
function shouldTraderActNow(personality: TraderPersonality, sentiment: MarketSentiment): boolean {
  let probability = personality.tradeFrequency;
  const emotionalFactor = personality.fearGreedSensitivity;
  
  if (personality.type === 'fomo' && sentiment.fearGreedIndex > 70) {
    probability *= 1.5;
  }
  
  if (personality.type === 'panic_seller' && sentiment.fearGreedIndex < 30) {
    probability *= 1.5;
  }
  
  if (personality.type === 'smart_money') {
    if (sentiment.fearGreedIndex < 25) probability *= 1.3;
    if (sentiment.fearGreedIndex > 75) probability *= 1.3;
  }
  
  if (personality.type === 'scalper') {
    probability *= (0.5 + sentiment.volatility);
  }
  
  if (personality.type === 'hodler' && sentiment.trend === 'sideways') {
    probability *= 0.3;
  }
  
  if (personality.patience > 0.7 && sentiment.volatility > 0.7) {
    probability *= 0.7;
  }
  
  return Math.random() < probability;
}

// ============== DECIDE BUY/SELL ==============
function decideBuySell(personality: TraderPersonality, sentiment: MarketSentiment): 'buy' | 'sell' {
  let buyProbability = 0.5;
  
  if (sentiment.trend === 'bullish') buyProbability += 0.15;
  if (sentiment.trend === 'bearish') buyProbability -= 0.15;
  
  switch (personality.type) {
    case 'fomo':
      if (sentiment.fearGreedIndex > 60) buyProbability += 0.3;
      else if (sentiment.fearGreedIndex < 40) buyProbability -= 0.3;
      break;
      
    case 'panic_seller':
      if (sentiment.fearGreedIndex < 40) buyProbability -= 0.4;
      break;
      
    case 'smart_money':
      if (sentiment.fearGreedIndex < 30) buyProbability += 0.3;
      if (sentiment.fearGreedIndex > 70) buyProbability -= 0.3;
      break;
      
    case 'hodler':
      buyProbability += 0.25;
      break;
      
    case 'scalper':
      buyProbability += sentiment.momentum * 0.3;
      break;
      
    case 'swing':
      if (sentiment.momentum < -0.5 && sentiment.fearGreedIndex < 40) buyProbability += 0.2;
      if (sentiment.momentum > 0.5 && sentiment.fearGreedIndex > 60) buyProbability -= 0.2;
      break;
      
    default:
      buyProbability += sentiment.momentum * 0.2;
  }
  
  buyProbability += (Math.random() - 0.5) * 0.2;
  
  return Math.random() < buyProbability ? 'buy' : 'sell';
}

// ============== CALCULATE ORDER PRICE ==============
function calculateOrderPrice(
  personality: TraderPersonality,
  side: 'buy' | 'sell',
  currentPrice: number,
  sentiment: MarketSentiment,
  anchorPrice: number
): { price: number; orderType: 'market' | 'limit' } {
  let orderType: 'market' | 'limit';
  if (personality.preferredOrderType === 'mixed') {
    orderType = Math.random() < 0.5 ? 'market' : 'limit';
  } else {
    orderType = personality.preferredOrderType;
  }
  
  if (personality.patience < 0.2) orderType = 'market';
  if (personality.type === 'fomo' && sentiment.fearGreedIndex > 70) orderType = 'market';
  if (personality.type === 'panic_seller' && sentiment.fearGreedIndex < 30) orderType = 'market';
  
  if (orderType === 'market') {
    // ULTRA-TIGHT slippage: 0.01% max (was 0.2%)
    const slippage = (Math.random() * PRICE_LIMITS.MAX_MARKET_SLIPPAGE) * (side === 'buy' ? 1 : -1);
    let rawPrice = currentPrice * (1 + slippage);
    // CLAMP to prevent oversized moves
    rawPrice = clampTradePrice(rawPrice, anchorPrice);
    return { price: rawPrice, orderType: 'market' };
  }
  
  const baseSpread = personality.spreadTolerance;
  const volatilityAdjust = sentiment.volatility * 0.003; // Tighter volatility adjust
  const patienceFactor = personality.patience * 0.3 + 0.7; // Less patience impact
  const spread = (baseSpread + volatilityAdjust) * patienceFactor;
  const variance = (Math.random() - 0.5) * spread * 0.2; // Even less variance
  
  let price = side === 'buy'
    ? currentPrice * (1 - spread + variance)
    : currentPrice * (1 + spread + variance);
  
  // ULTRA-TIGHT CLAMP: max 0.5% from anchor price for all limit orders
  // This ensures orders appear in the orderbook (which shows ±3% range)
  const maxLimitSpread = anchorPrice * 0.005; // 0.5% max (was 1%)
  if (Math.abs(price - anchorPrice) > maxLimitSpread) {
    // Place order at 0.1% to 0.5% from anchor (always visible in orderbook)
    const tightSpread = 0.001 + Math.random() * 0.004; // 0.1% to 0.5%
    price = side === 'buy' 
      ? anchorPrice * (1 - tightSpread)
      : anchorPrice * (1 + tightSpread);
  }
  
  return { price, orderType: 'limit' };
}

// ============== CALCULATE POSITION SIZE ==============
function calculatePositionSize(
  personality: TraderPersonality,
  sentiment: MarketSentiment
): number {
  const { min, max } = personality.positionSizing;
  
  let size = min + Math.random() * (max - min);
  
  if (personality.fearGreedSensitivity > 0.5) {
    if (sentiment.fearGreedIndex > 70) {
      size *= 1 + (sentiment.fearGreedIndex - 70) / 100;
    } else if (sentiment.fearGreedIndex < 30) {
      size *= 0.5 + sentiment.fearGreedIndex / 60;
    }
  }
  
  if (personality.riskTolerance < 0.5 && sentiment.volatility > 0.6) {
    size *= 0.7;
  }
  
  if (personality.type === 'smart_money') {
    if (sentiment.fearGreedIndex < 25 || sentiment.fearGreedIndex > 75) {
      size *= 1.3;
    }
  }
  
  return size;
}

// ============== ASSIGN PERSONALITY TO BOT ==============
function assignPersonality(botIndex: number): TraderPersonality {
  const weights = {
    retail: 30,
    scalper: 20,
    swing: 15,
    fomo: 12,
    panic_seller: 8,
    smart_money: 8,
    hodler: 5,
    whale: 2,
  };
  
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

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[AI Traders] Starting human-like trading cycle...');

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

    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%')
      .limit(50);

    let botUsers = existingBots || [];
    
    const targetBots = 50;
    if (botUsers.length < targetBots) {
      const botsToCreate = [];
      for (let i = botUsers.length; i < targetBots; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: 1000000,
        });
      }
      
      if (botsToCreate.length > 0) {
        await supabaseClient.from('users').insert(botsToCreate);
        
        const { data: newBots } = await supabaseClient
          .from('users')
          .select('id, wallet_address, balance')
          .like('wallet_address', 'bot-%')
          .limit(50);
        botUsers = newBots || [];
      }
    }

    if (botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] ${botUsers.length} bots ready`);

    let totalTradesCreated = 0;
    let totalOrdersCreated = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      
      if (currentPrice <= 0) continue;

      // Track cycle start price for cumulative impact limit
      const cycleStartPrice = currentPrice;
      let cyclePriceMovement = 0;

      // Initialize exchange inventory tracking
      const exchangeInventory: ExchangeInventory = {
        tokenId: token.id,
        netPosition: 0,
        totalBuyValue: 0,
        totalSellValue: 0,
      };

      const { data: recentTrades } = await supabaseClient
        .from('trades')
        .select('price, created_at')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(30);
      
      const recentPrices = recentTrades?.map(t => parseFloat(String(t.price))) || [currentPrice];
      const volume24h = parseFloat(String(token.volume_24h || 0));
      
      const sentiment = calculateMarketSentiment(
        recentPrices,
        currentPrice,
        volume24h,
        volume24h * 0.9
      );
      
      console.log(`[AI Traders] ${token.symbol}: FGI=${sentiment.fearGreedIndex.toFixed(0)}, Trend=${sentiment.trend}, Mom=${sentiment.momentum.toFixed(2)}`);

      // ============== SMART ORDER MANAGEMENT ==============
      // Keep orders for 10 minutes instead of 3 (prevents disappearing orderbook)
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open')
        .lt('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString());

      // Count existing bot orders to prevent overcrowding
      const { count: existingBotOrders } = await supabaseClient
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open');

      const maxBotOrdersPerToken = 40; // Keep orderbook populated but not overcrowded
      const needMoreOrders = (existingBotOrders || 0) < maxBotOrdersPerToken;

      console.log(`[AI Traders] ${token.symbol}: ${existingBotOrders || 0} existing bot orders, needMore=${needMoreOrders}`);

      const newOrders: any[] = [];
      const newTrades: any[] = [];
      let lastTradePrice = currentPrice;
      const anchorPrice = currentPrice; // Use current price as anchor for clamping

      // ============== SMART LIQUIDITY PROVIDER ==============
      // Always ensure there are orders near the current price (even if bots don't "decide" to trade)
      if (needMoreOrders) {
        const liquiditySpread = 0.003; // 0.3% spread for liquidity orders
        const numLiquidityLevels = 5; // 5 levels each side
        
        for (let i = 1; i <= numLiquidityLevels; i++) {
          const spread = liquiditySpread * i * (0.8 + Math.random() * 0.4); // 0.3% to 1.5%
          const buyPrice = currentPrice * (1 - spread);
          const sellPrice = currentPrice * (1 + spread);
          const amount = 10 + Math.random() * 40; // 10-50 tokens
          
          // Pick random bots for liquidity
          const buyBot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const sellBot = botUsers[Math.floor(Math.random() * botUsers.length)];
          
          // Buy order below current price
          newOrders.push({
            user_id: buyBot.id,
            token_id: token.id,
            order_type: 'limit',
            side: 'buy',
            price: buyPrice,
            amount: amount,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
          
          // Sell order above current price
          newOrders.push({
            user_id: sellBot.id,
            token_id: token.id,
            order_type: 'limit',
            side: 'sell',
            price: sellPrice,
            amount: amount * (0.8 + Math.random() * 0.4),
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
        }
        
        console.log(`[AI Traders] ${token.symbol}: Added ${numLiquidityLevels * 2} liquidity orders`);
      }

      // Each bot decides whether to trade - now with LEARNING
      const hour = new Date().getHours();
      const marketCondition = getMarketCondition(sentiment);
      const currentPattern = sentiment.trend === 'bullish' ? 'uptrend' : sentiment.trend === 'bearish' ? 'downtrend' : 'sideways';
      
      for (let botIdx = 0; botIdx < botUsers.length; botIdx++) {
        const bot = botUsers[botIdx];
        const personality = assignPersonality(botIdx);
        
        // Load bot memory for learning
        const memory = await loadBotMemory(supabaseClient, bot.id, token.id);
        const learningBot = new LearningBot(bot.id, memory, personality);
        
        // Use learning to decide if we should trade
        const { shouldTrade, confidence } = learningBot.shouldTradeNow(currentPattern, marketCondition, hour);
        
        // Combine learning decision with personality-based decision
        if (!shouldTraderActNow(personality, sentiment)) continue;
        if (!shouldTrade && Math.random() > 0.3) continue; // 30% chance to override learning
        
        const side = decideBuySell(personality, sentiment);
        
        // Check cumulative cycle impact limit
        if (Math.abs(cyclePriceMovement) >= PRICE_LIMITS.MAX_CYCLE_IMPACT * anchorPrice) {
          console.log(`[AI Traders] ${token.symbol}: Cycle impact limit reached, skipping remaining trades`);
          break;
        }
        
        const { price, orderType } = calculateOrderPrice(personality, side, lastTradePrice, sentiment, anchorPrice);
        
        // Use learned position sizing
        const baseUsdSize = calculatePositionSize(personality, sentiment);
        const usdSize = learningBot.getLearnedPositionSize(baseUsdSize, confidence);
        const amount = usdSize / price;
        
        // Check exchange protection
        if (shouldBlockTrade(side, amount, price, exchangeInventory)) {
          console.log(`[AI Traders] ${token.symbol}: Trade blocked by exchange protection (${side} $${usdSize.toFixed(2)})`);
          continue;
        }
        
        if (orderType === 'limit') {
          newOrders.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side,
            price,
            amount,
            filled_amount: 0,
            is_bot: true,
            status: 'open',
          });
          
          // Update memory with entry info
          memory.lastEntryPrice = price;
          memory.lastEntrySide = side;
        } else {
          // Market order = immediate trade with CLAMPED price
          const counterpartyIdx = (botIdx + 1 + Math.floor(Math.random() * (botUsers.length - 1))) % botUsers.length;
          const counterparty = botUsers[counterpartyIdx];
          
          if (counterparty.id !== bot.id) {
            // Clamp trade price to prevent oversized moves
            const clampedPrice = clampTradePrice(price, anchorPrice);
            
            newTrades.push({
              token_id: token.id,
              buyer_id: side === 'buy' ? bot.id : counterparty.id,
              seller_id: side === 'sell' ? bot.id : counterparty.id,
              price: clampedPrice,
              amount,
              total: clampedPrice * amount,
            });
            
            // Track price movement
            cyclePriceMovement += clampedPrice - lastTradePrice;
            lastTradePrice = clampedPrice;
            
            // Update exchange inventory
            if (side === 'buy') {
              exchangeInventory.netPosition += amount * clampedPrice;
              exchangeInventory.totalBuyValue += amount * clampedPrice;
            } else {
              exchangeInventory.netPosition -= amount * clampedPrice;
              exchangeInventory.totalSellValue += amount * clampedPrice;
            }
            
            // Calculate if trade was profitable (based on entry vs current)
            let profitable = false;
            let pnl = 0;
            if (memory.lastEntryPrice > 0) {
              if (side === 'sell' && memory.lastEntrySide === 'buy') {
                // Selling after buying - check if we made profit
                pnl = (clampedPrice - memory.lastEntryPrice) * amount;
                profitable = pnl > 0;
              } else if (side === 'buy' && memory.lastEntrySide === 'sell') {
                // Buying after selling (short cover) - check if we made profit
                pnl = (memory.lastEntryPrice - clampedPrice) * amount;
                profitable = pnl > 0;
              }
            }
            
            // Save learning outcome (every 10th trade to reduce DB load)
            if (Math.random() < 0.1) {
              await saveBotMemory(supabaseClient, bot.id, token.id, memory, {
                profitable,
                pnl,
                pattern: currentPattern,
                condition: marketCondition,
                hour,
              });
            }
            
            // Update memory for next trade
            memory.lastEntryPrice = clampedPrice;
            memory.lastEntrySide = side;
          }
        }
      }

      // Insert orders
      if (newOrders.length > 0) {
        const { error } = await supabaseClient.from('orders').insert(newOrders);
        if (!error) {
          totalOrdersCreated += newOrders.length;
        }
      }

      // Insert trades
      if (newTrades.length > 0) {
        const { error } = await supabaseClient.from('trades').insert(newTrades);
        if (!error) {
          totalTradesCreated += newTrades.length;
          
          const volume = newTrades.reduce((sum, t) => sum + t.total, 0);
          
          await supabaseClient.from('tokens').update({
            current_price: lastTradePrice,
            market_price: lastTradePrice,
            market_cap: lastTradePrice * parseFloat(String(token.total_supply)),
            volume_24h: volume24h + volume,
          }).eq('id', token.id);
        }
      }

      // Order matching - human-like execution with TIGHT price limits
      const { data: matchableBuys } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'buy')
        .eq('status', 'open')
        .gte('price', lastTradePrice * 0.9999) // TIGHTER: 0.01% (was 0.2%)
        .order('price', { ascending: false })
        .limit(5);

      const { data: matchableSells } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'sell')
        .eq('status', 'open')
        .lte('price', lastTradePrice * 1.0001) // TIGHTER: 0.01% (was 0.2%)
        .order('price', { ascending: true })
        .limit(5);

      if (matchableBuys?.length && matchableSells?.length) {
        const matchCount = Math.min(matchableBuys.length, matchableSells.length, 3);
        
        for (let i = 0; i < matchCount; i++) {
          const buyOrder = matchableBuys[i];
          const sellOrder = matchableSells[i];
          
          if (buyOrder.user_id === sellOrder.user_id) continue;
          if (parseFloat(buyOrder.price) < parseFloat(sellOrder.price)) continue;
          
          let matchPrice = (parseFloat(buyOrder.price) + parseFloat(sellOrder.price)) / 2;
          
          // CLAMP match price to prevent oversized moves
          matchPrice = clampTradePrice(matchPrice, anchorPrice);
          
          const matchAmount = Math.min(
            parseFloat(buyOrder.amount) - parseFloat(buyOrder.filled_amount || 0),
            parseFloat(sellOrder.amount) - parseFloat(sellOrder.filled_amount || 0)
          );
          
          if (matchAmount < 0.1) continue;
          
          await supabaseClient.from('trades').insert({
            token_id: token.id,
            buyer_id: buyOrder.user_id,
            seller_id: sellOrder.user_id,
            price: matchPrice,
            amount: matchAmount,
            total: matchPrice * matchAmount,
          });
          
          const newBuyFilled = parseFloat(buyOrder.filled_amount || 0) + matchAmount;
          const newSellFilled = parseFloat(sellOrder.filled_amount || 0) + matchAmount;
          
          await supabaseClient.from('orders').update({
            filled_amount: newBuyFilled,
            status: newBuyFilled >= parseFloat(buyOrder.amount) ? 'filled' : 'partial',
          }).eq('id', buyOrder.id);
          
          await supabaseClient.from('orders').update({
            filled_amount: newSellFilled,
            status: newSellFilled >= parseFloat(sellOrder.amount) ? 'filled' : 'partial',
          }).eq('id', sellOrder.id);
          
          totalTradesCreated++;
          lastTradePrice = matchPrice;
        }
      }

      console.log(`[AI Traders] ${token.symbol}: ${newTrades.length} trades, ${newOrders.length} orders`);
    }

    console.log(`[AI Traders] Cycle complete: ${totalTradesCreated} trades, ${totalOrdersCreated} orders`);

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: botUsers.length,
      tokensProcessed: tokens.length,
      tradesCreated: totalTradesCreated,
      ordersCreated: totalOrdersCreated,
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
