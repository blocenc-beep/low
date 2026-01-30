import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============== ULTRA VOLATILE CHART PATTERN CONFIG ==============
const CONFIG = {
  // Price movement ranges - SUPER VOLATILE for dramatic charts
  MICRO_VOLATILITY: 0.005,       // ±0.5% micro noise per order (2.5x increase)
  TREND_VOLATILITY: 0.018,       // ±1.8% trend-based movement (2.25x increase)
  BREAKOUT_CHANCE: 0.15,         // 15% chance of breakout move (3x increase)
  BREAKOUT_MAGNITUDE: 0.045,     // 4.5% breakout move (1.8x increase)
  
  // Momentum and cascading moves
  MOMENTUM_CHANCE: 0.12,         // 12% chance of momentum continuation
  MOMENTUM_MULTIPLIER: 1.5,      // 1.5x previous move for momentum
  FLASH_CRASH_CHANCE: 0.02,      // 2% chance of flash crash/pump
  FLASH_MAGNITUDE: 0.08,         // 8% flash move
  
  // Spread and execution - TIGHTER for more crosses
  HARD_SPREAD_CAP: 0.012,        // ±1.2% from current price (wider range)
  AGGRESSIVE_CROSS: 0.004,       // 0.4% crossing spread for takers (2x)
  
  // Trade frequencies - VERY ACTIVE
  LIMIT_ORDER_CHANCE: 0.30,      // 30% chance for limit orders
  AGGRESSIVE_TRADE_CHANCE: 0.25, // 25% chance for spread-crossing trades (massive increase)
  TREND_TRADE_CHANCE: 0.20,      // 20% chance for trend-following trades (2x)
  
  // Order sizes (varied for dramatic OHLC formation)
  MIN_ORDER_USD: 50,
  AVG_ORDER_USD: 250,
  MAX_ORDER_USD: 1200,
  WHALE_ORDER_USD: 5000,
  WHALE_CHANCE: 0.08,            // 8% chance of whale order (2.6x increase)
  
  // OHLC Pattern generation - MORE DRAMATIC
  WICK_CHANCE: 0.55,             // 55% chance to create wicks (long shadows)
  LONG_WICK_CHANCE: 0.25,        // 25% chance for extra long wicks
  REVERSAL_CHANCE: 0.25,         // 25% chance of reversal pattern (dramatic)
  DOJI_CHANCE: 0.08,             // 8% chance of doji candle (indecision)
  ENGULFING_CHANCE: 0.10,        // 10% chance of engulfing pattern
};

// ============== CHART PATTERN TYPES ==============
type PatternType = 'range' | 'uptrend' | 'downtrend' | 'breakout_up' | 'breakout_down' | 'reversal' | 'consolidation';

class PatternGenerator {
  private patternState: Map<string, { pattern: PatternType; duration: number; startPrice: number }> = new Map();
  
  getOrCreatePattern(tokenId: string, currentPrice: number): PatternType {
    const existing = this.patternState.get(tokenId);
    
    // Check if pattern should change
    if (!existing || existing.duration <= 0 || Math.random() < 0.05) {
      const pattern = this.selectNewPattern();
      const duration = 5 + Math.floor(Math.random() * 15); // 5-20 cycles
      this.patternState.set(tokenId, { pattern, duration, startPrice: currentPrice });
      return pattern;
    }
    
    // Decrement duration
    existing.duration--;
    return existing.pattern;
  }
  
  private selectNewPattern(): PatternType {
    const roll = Math.random();
    if (roll < 0.15) return 'range';           // 15% - sideways (reduced)
    if (roll < 0.32) return 'uptrend';         // 17% - bullish
    if (roll < 0.49) return 'downtrend';       // 17% - bearish
    if (roll < 0.64) return 'breakout_up';     // 15% - bullish breakout (increased)
    if (roll < 0.79) return 'breakout_down';   // 15% - bearish breakout (increased)
    if (roll < 0.94) return 'reversal';        // 15% - reversal pattern (increased)
    return 'consolidation';                     // 6% - tight range
  }
  
  // Get directional bias based on pattern - MORE EXTREME
  getBias(pattern: PatternType): number {
    switch (pattern) {
      case 'uptrend': return 0.72;           // 72% buy bias (stronger)
      case 'downtrend': return 0.28;         // 28% buy bias (stronger sell)
      case 'breakout_up': return 0.88;       // Very strong buy
      case 'breakout_down': return 0.12;     // Very strong sell
      case 'reversal': return Math.random() < 0.5 ? 0.85 : 0.15; // Extreme reversal
      case 'consolidation': return 0.50;     // Neutral
      case 'range': 
      default: return 0.48 + Math.random() * 0.04; // Slight random drift
    }
  }
  
  // Get volatility multiplier based on pattern - MUCH HIGHER
  getVolatility(pattern: PatternType): number {
    switch (pattern) {
      case 'breakout_up':
      case 'breakout_down': return 4.0;      // EXTREME volatility (was 2.5)
      case 'reversal': return 3.2;           // High volatility (was 1.8)
      case 'uptrend':
      case 'downtrend': return 2.0;          // Strong (was 1.2)
      case 'consolidation': return 0.8;      // Low but not too tight
      case 'range':
      default: return 1.5;                   // Base volatility increased
    }
  }
}

// ============== ADAPTIVE TICK SIZE ==============
function getAdaptiveTickSize(price: number): number {
  if (price >= 10000) return 0.01;
  if (price >= 1000) return 0.001;
  if (price >= 100) return 0.0001;
  if (price >= 10) return 0.00001;
  if (price >= 1) return 0.000001;
  return 0.00000001;
}

function roundToTick(price: number, tickSize: number): number {
  return Math.round(price / tickSize) * tickSize;
}

// Human-like bot names with personalities
const BOT_PROFILES = [
  { name: 'alex_trades', style: 'aggressive', buyBias: 0.6 },
  { name: 'moonboy420', style: 'fomo', buyBias: 0.75 },
  { name: 'crypto_king', style: 'whale', buyBias: 0.55 },
  { name: 'jessica_eth', style: 'swing', buyBias: 0.5 },
  { name: 'whale_hunter', style: 'whale', buyBias: 0.45 },
  { name: 'diamond_hands', style: 'holder', buyBias: 0.7 },
  { name: 'lambo_soon', style: 'fomo', buyBias: 0.8 },
  { name: 'degen_master', style: 'aggressive', buyBias: 0.5 },
  { name: 'btc_maxi', style: 'conservative', buyBias: 0.6 },
  { name: 'eth_believer', style: 'holder', buyBias: 0.65 },
  { name: 'pump_master', style: 'aggressive', buyBias: 0.7 },
  { name: 'hodl_gang', style: 'holder', buyBias: 0.65 },
  { name: 'ape_strong', style: 'fomo', buyBias: 0.75 },
  { name: 'to_the_moon', style: 'fomo', buyBias: 0.8 },
  { name: 'buy_dip', style: 'value', buyBias: 0.55 },
  { name: 'rekt_again', style: 'panic', buyBias: 0.3 },
  { name: 'paper_hands', style: 'panic', buyBias: 0.25 },
  { name: 'fomo_buyer', style: 'fomo', buyBias: 0.7 },
  { name: 'chad_trader', style: 'aggressive', buyBias: 0.55 },
  { name: 'wojak_sad', style: 'panic', buyBias: 0.35 },
];

// ============== ULTRA DRAMATIC ORDER GENERATION FOR REAL OHLC ==============
function generateOrdersForPattern(
  pattern: PatternType,
  currentPrice: number,
  tickSize: number,
  patternGen: PatternGenerator
): { side: 'buy' | 'sell'; priceOffset: number; sizeMultiplier: number }[] {
  const orders: { side: 'buy' | 'sell'; priceOffset: number; sizeMultiplier: number }[] = [];
  const bias = patternGen.getBias(pattern);
  const volatility = patternGen.getVolatility(pattern);
  
  // Generate 4-10 orders per cycle for realistic and active OHLC
  const orderCount = 4 + Math.floor(Math.random() * 7);
  
  // Track the running price direction for momentum
  let momentumDirection = 0;
  
  for (let i = 0; i < orderCount; i++) {
    const isBuy = Math.random() < bias;
    const side: 'buy' | 'sell' = isBuy ? 'buy' : 'sell';
    
    // Calculate base price offset based on volatility
    let priceOffset = (Math.random() - 0.5) * CONFIG.MICRO_VOLATILITY * volatility;
    
    // Add strong trend component
    if (pattern === 'uptrend' || pattern === 'breakout_up') {
      priceOffset += Math.random() * CONFIG.TREND_VOLATILITY * volatility * (isBuy ? 1.5 : 0.2);
      momentumDirection = 1;
    } else if (pattern === 'downtrend' || pattern === 'breakout_down') {
      priceOffset -= Math.random() * CONFIG.TREND_VOLATILITY * volatility * (isBuy ? 0.2 : 1.5);
      momentumDirection = -1;
    }
    
    // Momentum continuation - price moves in same direction
    if (Math.random() < CONFIG.MOMENTUM_CHANCE && momentumDirection !== 0) {
      priceOffset += momentumDirection * Math.random() * CONFIG.TREND_VOLATILITY * CONFIG.MOMENTUM_MULTIPLIER;
    }
    
    // Flash crash/pump - sudden extreme move
    if (Math.random() < CONFIG.FLASH_CRASH_CHANCE) {
      const flashDirection = Math.random() < 0.5 ? 1 : -1;
      priceOffset += flashDirection * CONFIG.FLASH_MAGNITUDE;
    }
    
    // Breakout moves - big jumps
    if (Math.random() < CONFIG.BREAKOUT_CHANCE) {
      const breakoutDir = pattern.includes('up') ? 1 : pattern.includes('down') ? -1 : (Math.random() < 0.5 ? 1 : -1);
      priceOffset += breakoutDir * CONFIG.BREAKOUT_MAGNITUDE * (0.5 + Math.random() * 0.5);
    }
    
    // Wick creation (extreme price points for shadows)
    if (Math.random() < CONFIG.WICK_CHANCE) {
      const wickDirection = Math.random() < 0.5 ? 1 : -1;
      let wickSize = Math.random() * CONFIG.HARD_SPREAD_CAP * volatility;
      
      // Long wicks for dramatic candles
      if (Math.random() < CONFIG.LONG_WICK_CHANCE) {
        wickSize *= 2.5; // Extra long wick
      }
      priceOffset += wickDirection * wickSize;
    }
    
    // Size multiplier for varied order sizes - more whales
    let sizeMultiplier = 0.6 + Math.random() * 2.0;
    if (Math.random() < CONFIG.WHALE_CHANCE) {
      sizeMultiplier = 4 + Math.random() * 8; // Bigger whale orders
    }
    
    orders.push({ side, priceOffset, sizeMultiplier });
  }
  
  // Doji pattern - add opposing orders to create small body with long wicks
  if (Math.random() < CONFIG.DOJI_CHANCE) {
    const wickSize = CONFIG.HARD_SPREAD_CAP * volatility * 1.5;
    orders.push({ side: 'buy', priceOffset: -wickSize, sizeMultiplier: 1.5 });
    orders.push({ side: 'sell', priceOffset: wickSize, sizeMultiplier: 1.5 });
    orders.push({ side: 'buy', priceOffset: 0.001, sizeMultiplier: 2 }); // Close near open
  }
  
  // Engulfing pattern - strong reversal candle
  if (Math.random() < CONFIG.ENGULFING_CHANCE) {
    const engulfDir = Math.random() < 0.5 ? 1 : -1;
    orders.push({
      side: engulfDir > 0 ? 'buy' : 'sell',
      priceOffset: engulfDir * CONFIG.TREND_VOLATILITY * volatility * 2.5,
      sizeMultiplier: 5 + Math.random() * 5,
    });
  }
  
  // Reversal patterns - dramatic direction change
  if (pattern === 'reversal') {
    const reversalSide: 'buy' | 'sell' = bias > 0.5 ? 'sell' : 'buy';
    // Multiple reversal orders for dramatic effect
    for (let r = 0; r < 3; r++) {
      orders.push({
        side: reversalSide,
        priceOffset: (reversalSide === 'buy' ? -1 : 1) * CONFIG.TREND_VOLATILITY * (2 + r),
        sizeMultiplier: 3 + Math.random() * 4,
      });
    }
  }
  
  return orders;
}

// ============== MAIN HANDLER ==============
const patternGenerator = new PatternGenerator();

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[AI Traders] Starting dynamic trading cycle...');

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

    // Get or create bot users
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%')
      .limit(20);

    let botUsers = existingBots || [];
    
    // Create bots if needed
    if (botUsers.length < 20) {
      const botsToCreate = [];
      for (let i = botUsers.length; i < 20; i++) {
        const profile = BOT_PROFILES[i % BOT_PROFILES.length];
        botsToCreate.push({
          wallet_address: `bot-${profile.name}`,
          balance: 500000,
        });
      }
      
      if (botsToCreate.length > 0) {
        await supabaseClient.from('users').insert(botsToCreate);
        const { data: newBots } = await supabaseClient
          .from('users')
          .select('id, wallet_address, balance')
          .like('wallet_address', 'bot-%')
          .limit(20);
        botUsers = newBots || [];
      }
    }

    if (botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[AI Traders] ${botUsers.length} bots ready`);

    let totalOrdersCreated = 0;
    let totalAggressiveTrades = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      if (currentPrice <= 0) continue;

      const tickSize = getAdaptiveTickSize(currentPrice);
      
      // Get current pattern for this token
      const pattern = patternGenerator.getOrCreatePattern(token.id, currentPrice);
      const patternBias = patternGenerator.getBias(pattern);
      const patternVolatility = patternGenerator.getVolatility(pattern);
      
      console.log(`[AI Traders] ${token.symbol}: Pattern=${pattern}, Bias=${patternBias.toFixed(2)}, Vol=${patternVolatility.toFixed(1)}x`);

      // Clean old stale orders (older than 2 minutes)
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open')
        .lt('created_at', new Date(Date.now() - 2 * 60 * 1000).toISOString());

      // Get current orderbook state
      const [buyRes, sellRes] = await Promise.all([
        supabaseClient
          .from('orders')
          .select('id, price, amount, filled_amount, user_id')
          .eq('token_id', token.id)
          .eq('side', 'buy')
          .in('status', ['open', 'partial'])
          .order('price', { ascending: false })
          .limit(50),
        supabaseClient
          .from('orders')
          .select('id, price, amount, filled_amount, user_id')
          .eq('token_id', token.id)
          .eq('side', 'sell')
          .in('status', ['open', 'partial'])
          .order('price', { ascending: true })
          .limit(50),
      ]);

      const buyOrders = buyRes.data || [];
      const sellOrders = sellRes.data || [];
      
      const bestBid = buyOrders.length > 0 ? parseFloat(String(buyOrders[0].price)) : currentPrice * 0.998;
      const bestAsk = sellOrders.length > 0 ? parseFloat(String(sellOrders[0].price)) : currentPrice * 1.002;

      const newOrders: any[] = [];
      
      // Generate pattern-based orders
      const patternOrders = generateOrdersForPattern(pattern, currentPrice, tickSize, patternGenerator);
      
      for (const orderSpec of patternOrders) {
        const botIndex = Math.floor(Math.random() * botUsers.length);
        const bot = botUsers[botIndex];
        
        const basePrice = currentPrice * (1 + orderSpec.priceOffset);
        const usdSize = (CONFIG.MIN_ORDER_USD + Math.random() * (CONFIG.MAX_ORDER_USD - CONFIG.MIN_ORDER_USD)) * orderSpec.sizeMultiplier;
        
        // Cap USD size
        const cappedUsd = Math.min(usdSize, CONFIG.WHALE_ORDER_USD);
        
        // For aggressive trades, cross the spread
        const isAggressive = Math.random() < CONFIG.AGGRESSIVE_TRADE_CHANCE;
        
        let price: number;
        if (isAggressive && orderSpec.side === 'buy' && sellOrders.length > 0) {
          // Cross the ask
          const targetPrice = parseFloat(String(sellOrders[0].price));
          price = roundToTick(targetPrice * (1 + CONFIG.AGGRESSIVE_CROSS), tickSize);
          totalAggressiveTrades++;
        } else if (isAggressive && orderSpec.side === 'sell' && buyOrders.length > 0) {
          // Cross the bid
          const targetPrice = parseFloat(String(buyOrders[0].price));
          price = roundToTick(targetPrice * (1 - CONFIG.AGGRESSIVE_CROSS), tickSize);
          totalAggressiveTrades++;
        } else {
          // Limit order within spread cap
          const maxOffset = currentPrice * CONFIG.HARD_SPREAD_CAP;
          const offset = Math.abs(basePrice - currentPrice);
          
          if (offset > maxOffset) {
            price = orderSpec.side === 'buy'
              ? roundToTick(currentPrice - Math.random() * maxOffset, tickSize)
              : roundToTick(currentPrice + Math.random() * maxOffset, tickSize);
          } else {
            price = roundToTick(basePrice, tickSize);
          }
        }
        
        // Ensure positive price
        price = Math.max(tickSize, price);
        const amount = cappedUsd / price;
        
        newOrders.push({
          user_id: bot.id,
          token_id: token.id,
          order_type: 'limit',
          side: orderSpec.side,
          price,
          amount,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }
      
      // Add some random limit orders for book depth
      const numRandomOrders = 3 + Math.floor(Math.random() * 5);
      for (let i = 0; i < numRandomOrders; i++) {
        const botIndex = Math.floor(Math.random() * botUsers.length);
        const bot = botUsers[botIndex];
        const botProfile = BOT_PROFILES.find(p => bot.wallet_address?.includes(p.name)) || BOT_PROFILES[0];
        
        const side: 'buy' | 'sell' = Math.random() < botProfile.buyBias ? 'buy' : 'sell';
        const offsetRange = CONFIG.HARD_SPREAD_CAP * patternVolatility;
        const offset = Math.random() * offsetRange * currentPrice;
        
        const price = side === 'buy'
          ? roundToTick(currentPrice - offset, tickSize)
          : roundToTick(currentPrice + offset, tickSize);
        
        const usdSize = CONFIG.MIN_ORDER_USD + Math.random() * (CONFIG.AVG_ORDER_USD - CONFIG.MIN_ORDER_USD);
        const amount = usdSize / Math.max(tickSize, price);
        
        newOrders.push({
          user_id: bot.id,
          token_id: token.id,
          order_type: 'limit',
          side,
          price: Math.max(tickSize, price),
          amount,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }

      // Insert orders
      if (newOrders.length > 0) {
        const { error } = await supabaseClient.from('orders').insert(newOrders);
        if (!error) {
          totalOrdersCreated += newOrders.length;
        } else {
          console.error(`[AI Traders] ${token.symbol} order insert error:`, error);
        }
      }

      console.log(`[AI Traders] ${token.symbol}: ${newOrders.length} orders created (${totalAggressiveTrades} aggressive)`);
    }

    console.log(`[AI Traders] Cycle complete: ${totalOrdersCreated} orders, ${totalAggressiveTrades} aggressive takers`);

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: botUsers.length,
      tokensProcessed: tokens.length,
      ordersCreated: totalOrdersCreated,
      aggressiveTrades: totalAggressiveTrades,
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
