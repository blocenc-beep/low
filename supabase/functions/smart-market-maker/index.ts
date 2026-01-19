import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface MarketMakerBot {
  id: string;
  token_id: string;
  bot_index: number;
  token_balance: number;
  usdt_balance: number;
  inventory_ratio: number;
  status: string;
  last_trade_at: string | null;
  defensive_mode: boolean;
}

/**
 * SMART MARKET MAKER
 * 
 * This bot ONLY places orders into the orders table with is_bot: true.
 * It does NOT execute trades directly - trades happen via the trading-engine.
 * 
 * Flow:
 * 1. Bot places buy/sell orders → orders table
 * 2. trading-engine function matches orders → creates trades
 * 3. Trades update token price → candle-generator creates candles
 */
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[Smart MM] Starting market maker cycle...');
    
    // Get all active tokens
    const { data: tokens } = await supabase.from('tokens').select('*').eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No active tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrdersPlaced = 0;
    let matchingTriggered = 0;

    for (const token of tokens) {
      // Get market maker bots for this token
      const { data: bots } = await supabase
        .from('market_maker_bots')
        .select('*')
        .eq('token_id', token.id)
        .eq('status', 'active');
      
      if (!bots || bots.length === 0) continue;

      const currentPrice = parseFloat(String(token.current_price || 0.01));
      const midPrice = currentPrice;

      // Clear old bot orders first (only stale ones)
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial'])
        .lt('created_at', fiveMinutesAgo);

      // PYRAMID STRATEGY: Place orders at different levels
      for (const bot of bots as MarketMakerBot[]) {
        const tokenBalance = parseFloat(String(bot.token_balance));
        const usdtBalance = parseFloat(String(bot.usdt_balance));
        
        // Minimum $100 per order for clean orderbook
        if (usdtBalance < 100 && tokenBalance * midPrice < 100) continue;

        // Calculate inventory ratio
        const tokenValue = tokenBalance * midPrice;
        const totalValue = tokenValue + usdtBalance;
        const inventoryRatio = totalValue > 0 ? tokenValue / totalValue : 0.5;

        // Determine spread based on defensive mode
        const isDefensive = bot.defensive_mode;
        
        // PYRAMID ORDER LEVELS - Only place a few orders to reduce orderbook clutter
        const orderLevels = isDefensive ? [
          { spread: 0.02, sizePercent: 0.3, label: 'mid' },
          { spread: 0.05, sizePercent: 0.7, label: 'wall' },
        ] : [
          { spread: 0.003, sizePercent: 0.1, label: 'tight' },
          { spread: 0.008, sizePercent: 0.2, label: 'near' },
          { spread: 0.02, sizePercent: 0.3, label: 'mid' },
          { spread: 0.05, sizePercent: 0.4, label: 'wall' },
        ];

        for (const level of orderLevels) {
          // INVENTORY BALANCING
          let buyPriceAdjust = 0;
          let sellPriceAdjust = 0;
          
          if (inventoryRatio > 0.6) {
            // Too many tokens, lower sell price to offload
            sellPriceAdjust = -0.003 * (inventoryRatio - 0.5);
          } else if (inventoryRatio < 0.4) {
            // Too much USDT, raise buy price to acquire tokens
            buyPriceAdjust = 0.003 * (0.5 - inventoryRatio);
          }

          const actualSpread = level.spread;
          const actualSize = level.sizePercent;

          // BUY ORDER (BID)
          const buyPrice = midPrice * (1 - actualSpread + buyPriceAdjust);
          const buyAmount = (usdtBalance * actualSize) / buyPrice;
          const buyTotal = buyAmount * buyPrice;
          
          // Minimum $100 per order
          if (buyTotal >= 100 && usdtBalance >= buyTotal) {
            const { error } = await supabase.from('orders').insert({
              user_id: bot.id,
              token_id: token.id,
              side: 'buy',
              order_type: 'limit',
              price: buyPrice,
              amount: buyAmount,
              filled_amount: 0,
              is_bot: true,
              status: 'open',
            });
            if (!error) totalOrdersPlaced++;
          }

          // SELL ORDER (ASK)
          const sellPrice = midPrice * (1 + actualSpread + sellPriceAdjust);
          const sellAmount = tokenBalance * actualSize;
          const sellTotal = sellAmount * sellPrice;
          
          // Minimum $100 per order
          if (sellTotal >= 100 && tokenBalance >= sellAmount) {
            const { error } = await supabase.from('orders').insert({
              user_id: bot.id,
              token_id: token.id,
              side: 'sell',
              order_type: 'limit',
              price: sellPrice,
              amount: sellAmount,
              filled_amount: 0,
              is_bot: true,
              status: 'open',
            });
            if (!error) totalOrdersPlaced++;
          }
        }

        // Update inventory ratio in DB
        await supabase
          .from('market_maker_bots')
          .update({ inventory_ratio: inventoryRatio, last_trade_at: new Date().toISOString() })
          .eq('id', bot.id);
      }

      // TRIGGER ORDER MATCHING via trading-engine
      // This ensures bot orders get matched with each other or with user orders
      try {
        const { data: matchResult, error: matchError } = await supabase.functions.invoke('trading-engine', {
          body: { token_id: token.id }
        });
        
        if (!matchError && matchResult) {
          matchingTriggered++;
          console.log(`[Smart MM] Trading engine triggered for ${token.symbol}`);
        }
      } catch (e) {
        console.log(`[Smart MM] Could not trigger trading-engine: ${e}`);
      }

      // ANTI-DRAIN: Check for rapid losses
      const oneMinuteAgo = new Date(Date.now() - 60000).toISOString();
      const { data: recentTrades } = await supabase
        .from('trades')
        .select('*')
        .eq('token_id', token.id)
        .gte('created_at', oneMinuteAgo);

      if (recentTrades && recentTrades.length > 0) {
        for (const bot of bots as MarketMakerBot[]) {
          const botSells = recentTrades.filter(t => t.seller_id === bot.id);
          const totalSold = botSells.reduce((sum, t) => sum + parseFloat(String(t.amount)), 0);
          
          const tokenBalance = parseFloat(String(bot.token_balance));
          const lossPercent = tokenBalance > 0 ? totalSold / (tokenBalance + totalSold) : 0;
          
          if (lossPercent > 0.3) {
            await supabase.from('market_maker_bots').update({ defensive_mode: true }).eq('id', bot.id);
          } else if (bot.defensive_mode && lossPercent < 0.1) {
            await supabase.from('market_maker_bots').update({ defensive_mode: false }).eq('id', bot.id);
          }
        }
      }
    }

    console.log(`[Smart MM] Placed ${totalOrdersPlaced} orders, triggered ${matchingTriggered} matching cycles`);

    return new Response(JSON.stringify({ 
      success: true, 
      orders_placed: totalOrdersPlaced,
      matching_triggered: matchingTriggered,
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
