import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============== STABILITY CONFIG ==============
// AI Traders should NOT move price significantly - they add liquidity only
const STABILITY_CONFIG = {
  // Maximum price impact from AI trader orders
  MAX_PRICE_IMPACT: 0.002, // 0.2% max deviation from current price
  
  // Hard spread cap for limit orders
  HARD_SPREAD_CAP: 0.003, // ±0.3% from current price
  
  // Reduced trade frequency to prevent spam
  BASE_TRADE_FREQUENCY: 0.2, // 20% base chance to trade
};

// ============== TRADER PERSONALITIES (Simplified) ==============
interface TraderPersonality {
  name: string;
  type: string;
  tradeFrequency: number;
  positionSizing: { min: number; max: number };
  preferMarket: boolean; // true = market orders, false = limit orders
}

const TRADER_TYPES: Record<string, TraderPersonality> = {
  whale: {
    name: 'Institutional Whale',
    type: 'whale',
    tradeFrequency: 0.1,
    positionSizing: { min: 200, max: 1000 },
    preferMarket: false, // Whales use limits to avoid slippage
  },
  scalper: {
    name: 'Day Scalper',
    type: 'scalper',
    tradeFrequency: 0.4,
    positionSizing: { min: 30, max: 150 },
    preferMarket: false, // Scalpers place tight limits
  },
  swing: {
    name: 'Swing Trader',
    type: 'swing',
    tradeFrequency: 0.15,
    positionSizing: { min: 100, max: 500 },
    preferMarket: false,
  },
  retail: {
    name: 'Retail Trader',
    type: 'retail',
    tradeFrequency: 0.25,
    positionSizing: { min: 20, max: 100 },
    preferMarket: true, // Retail uses market orders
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

// ============== ASSIGN PERSONALITY ==============
function assignPersonality(botIndex: number): TraderPersonality {
  const types = Object.keys(TRADER_TYPES);
  // Weight distribution: more retail/scalpers, fewer whales
  const weights = { retail: 40, scalper: 30, swing: 20, whale: 10 };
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

// ============== CALCULATE TIGHT LIMIT PRICE ==============
function calculateLimitPrice(
  currentPrice: number,
  side: 'buy' | 'sell',
  personality: TraderPersonality
): number {
  const tickSize = getAdaptiveTickSize(currentPrice);
  const spreadCap = STABILITY_CONFIG.HARD_SPREAD_CAP;
  
  // Random offset within spread cap
  const maxOffset = currentPrice * spreadCap;
  const offset = Math.random() * maxOffset * 0.8; // Use 80% of cap for safety
  
  const price = side === 'buy'
    ? currentPrice - offset
    : currentPrice + offset;
  
  return roundToTick(price, tickSize);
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
    console.log('[AI Traders] Starting stable trading cycle...');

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

    // Get or create bot users (fewer bots for stability)
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-%')
      .limit(20); // Reduced from 50

    let botUsers = existingBots || [];
    
    // Create bots if needed
    const targetBots = 20;
    if (botUsers.length < targetBots) {
      const botsToCreate = [];
      for (let i = botUsers.length; i < targetBots; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const botName = suffix > 0 ? `${BOT_NAMES[nameIndex]}_${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-${botName}`,
          balance: 500000, // Reduced balance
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

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      
      if (currentPrice <= 0) continue;

      // Clean old stale orders (older than 2 minutes)
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open')
        .lt('created_at', new Date(Date.now() - 2 * 60 * 1000).toISOString());

      const newOrders: any[] = [];

      // Each bot decides whether to place a limit order (NO market orders/trades)
      for (let botIdx = 0; botIdx < botUsers.length; botIdx++) {
        const bot = botUsers[botIdx];
        const personality = assignPersonality(botIdx);
        
        // Reduced trade frequency
        const shouldTrade = Math.random() < (personality.tradeFrequency * STABILITY_CONFIG.BASE_TRADE_FREQUENCY);
        if (!shouldTrade) continue;
        
        // Decide buy or sell (balanced)
        const side: 'buy' | 'sell' = Math.random() < 0.5 ? 'buy' : 'sell';
        
        // Calculate tight limit price
        const price = calculateLimitPrice(currentPrice, side, personality);
        
        // Random size within personality range
        const { min, max } = personality.positionSizing;
        const usdSize = min + Math.random() * (max - min);
        const amount = usdSize / price;
        
        // Create LIMIT order only (no market orders that move price)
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
      }

      // Insert orders
      if (newOrders.length > 0) {
        const { error } = await supabaseClient.from('orders').insert(newOrders);
        if (!error) {
          totalOrdersCreated += newOrders.length;
        }
      }

      console.log(`[AI Traders] ${token.symbol}: ${newOrders.length} limit orders placed`);
    }

    // NOTE: We no longer do order matching here - that's handled by trading-engine
    // AI Traders only ADD liquidity, they don't execute trades that move price

    console.log(`[AI Traders] Cycle complete: ${totalOrdersCreated} orders`);

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: botUsers.length,
      tokensProcessed: tokens.length,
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
