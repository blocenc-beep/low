import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============== STABILITY + TRADE EXECUTION CONFIG ==============
const CONFIG = {
  // Spread and price limits
  HARD_SPREAD_CAP: 0.003,        // ±0.3% from current price for limit orders
  AGGRESSIVE_CROSS: 0.001,       // 0.1% crossing spread for takers
  
  // Trade frequencies
  LIMIT_ORDER_CHANCE: 0.15,      // 15% chance for limit orders (liquidity)
  AGGRESSIVE_TRADE_CHANCE: 0.08, // 8% chance for spread-crossing trades (execution)
  
  // Minimum order sizes
  MIN_ORDER_USD: 50,
  MAX_ORDER_USD: 500,
};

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

// Human-like bot names
const BOT_NAMES = [
  'alex_trades', 'moonboy420', 'crypto_king', 'jessica_eth', 'whale_hunter',
  'diamond_hands', 'lambo_soon', 'degen_master', 'btc_maxi', 'eth_believer',
  'pump_master', 'hodl_gang', 'ape_strong', 'to_the_moon', 'buy_dip',
  'rekt_again', 'paper_hands', 'fomo_buyer', 'chad_trader', 'wojak_sad'
];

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
    console.log('[AI Traders] Starting trading cycle...');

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
    const targetBots = 20;
    if (botUsers.length < targetBots) {
      const botsToCreate = [];
      for (let i = botUsers.length; i < targetBots; i++) {
        const nameIndex = i % BOT_NAMES.length;
        botsToCreate.push({
          wallet_address: `bot-${BOT_NAMES[nameIndex]}`,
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
    let totalTradesExecuted = 0;

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      if (currentPrice <= 0) continue;

      const tickSize = getAdaptiveTickSize(currentPrice);

      // Clean old stale orders (older than 3 minutes)
      await supabaseClient
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open')
        .lt('created_at', new Date(Date.now() - 3 * 60 * 1000).toISOString());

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
      
      const bestBid = buyOrders.length > 0 ? parseFloat(String(buyOrders[0].price)) : currentPrice * 0.999;
      const bestAsk = sellOrders.length > 0 ? parseFloat(String(sellOrders[0].price)) : currentPrice * 1.001;

      const newOrders: any[] = [];
      const matchedTrades: any[] = [];

      // Each bot decides what to do
      for (let botIdx = 0; botIdx < botUsers.length; botIdx++) {
        const bot = botUsers[botIdx];
        const roll = Math.random();
        
        // ===== AGGRESSIVE TAKER: Cross the spread to execute trade =====
        if (roll < CONFIG.AGGRESSIVE_TRADE_CHANCE) {
          const side: 'buy' | 'sell' = Math.random() < 0.5 ? 'buy' : 'sell';
          const usdSize = CONFIG.MIN_ORDER_USD + Math.random() * (CONFIG.MAX_ORDER_USD - CONFIG.MIN_ORDER_USD);
          
          if (side === 'buy' && sellOrders.length > 0) {
            // Buy: cross the ask (pay slightly MORE than best ask)
            const targetAsk = sellOrders[0];
            const targetPrice = parseFloat(String(targetAsk.price));
            const crossPrice = roundToTick(targetPrice * (1 + CONFIG.AGGRESSIVE_CROSS), tickSize);
            const amount = usdSize / crossPrice;
            
            // Place aggressive buy order that WILL match with the sell
            newOrders.push({
              user_id: bot.id,
              token_id: token.id,
              order_type: 'limit',
              side: 'buy',
              price: crossPrice,
              amount,
              filled_amount: 0,
              is_bot: true,
              status: 'open',
            });
            
            matchedTrades.push({ type: 'aggressive_buy', price: crossPrice });
          } else if (side === 'sell' && buyOrders.length > 0) {
            // Sell: cross the bid (accept slightly LESS than best bid)
            const targetBid = buyOrders[0];
            const targetPrice = parseFloat(String(targetBid.price));
            const crossPrice = roundToTick(targetPrice * (1 - CONFIG.AGGRESSIVE_CROSS), tickSize);
            const amount = usdSize / crossPrice;
            
            // Place aggressive sell order that WILL match with the buy
            newOrders.push({
              user_id: bot.id,
              token_id: token.id,
              order_type: 'limit',
              side: 'sell',
              price: crossPrice,
              amount,
              filled_amount: 0,
              is_bot: true,
              status: 'open',
            });
            
            matchedTrades.push({ type: 'aggressive_sell', price: crossPrice });
          }
        }
        // ===== PASSIVE MAKER: Add liquidity within spread =====
        else if (roll < CONFIG.AGGRESSIVE_TRADE_CHANCE + CONFIG.LIMIT_ORDER_CHANCE) {
          const side: 'buy' | 'sell' = Math.random() < 0.5 ? 'buy' : 'sell';
          const maxOffset = currentPrice * CONFIG.HARD_SPREAD_CAP;
          const offset = Math.random() * maxOffset * 0.8;
          
          const price = side === 'buy'
            ? roundToTick(currentPrice - offset, tickSize)
            : roundToTick(currentPrice + offset, tickSize);
          
          const usdSize = CONFIG.MIN_ORDER_USD + Math.random() * (CONFIG.MAX_ORDER_USD - CONFIG.MIN_ORDER_USD);
          const amount = usdSize / price;
          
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
        // ===== IDLE: Do nothing this cycle =====
      }

      // Insert orders
      if (newOrders.length > 0) {
        const { error } = await supabaseClient.from('orders').insert(newOrders);
        if (!error) {
          totalOrdersCreated += newOrders.length;
          totalTradesExecuted += matchedTrades.length;
        }
      }

      console.log(`[AI Traders] ${token.symbol}: ${newOrders.length} orders (${matchedTrades.length} aggressive)`);
    }

    console.log(`[AI Traders] Cycle complete: ${totalOrdersCreated} orders, ${totalTradesExecuted} aggressive takers`);

    return new Response(JSON.stringify({ 
      success: true, 
      botsActive: botUsers.length,
      tokensProcessed: tokens.length,
      ordersCreated: totalOrdersCreated,
      aggressiveTrades: totalTradesExecuted,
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
