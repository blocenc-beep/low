import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs - we'll use UUIDs that don't exist in auth.users
const VIRTUAL_BOT_IDS = [
  '00000000-0001-0000-0000-000000000001',
  '00000000-0001-0000-0000-000000000002',
  '00000000-0001-0000-0000-000000000003',
  '00000000-0001-0000-0000-000000000004',
  '00000000-0001-0000-0000-000000000005',
];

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
      const volatilityFactor = algoConfig.volatility_factor || 0.02; // 2% default volatility
      const botAggression = algoConfig.bot_aggression || 1.0;
      
      // Random price movement for natural chart
      const priceChange = (Math.random() - 0.5) * 2 * volatilityFactor;
      const newPrice = currentPrice * (1 + priceChange);

      // Clear old bot orders
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // PYRAMID ORDER LEVELS - create realistic orderbook depth
      const orderLevels = [
        { spread: 0.001, sizeMultiplier: 0.5 },   // Tight spread, smaller size
        { spread: 0.003, sizeMultiplier: 1.0 },   // Near
        { spread: 0.007, sizeMultiplier: 2.0 },   // Mid
        { spread: 0.015, sizeMultiplier: 4.0 },   // Far
        { spread: 0.030, sizeMultiplier: 8.0 },   // Wall
      ];

      const ordersToInsert: any[] = [];
      
      for (let levelIdx = 0; levelIdx < orderLevels.length; levelIdx++) {
        const level = orderLevels[levelIdx];
        const actualSpread = level.spread * spreadMultiplier;
        
        // Use different bot IDs for different levels
        const buyBotId = VIRTUAL_BOT_IDS[levelIdx % VIRTUAL_BOT_IDS.length];
        const sellBotId = VIRTUAL_BOT_IDS[(levelIdx + 2) % VIRTUAL_BOT_IDS.length];
        
        // Base order size scales with price and level
        const baseSize = (100 / newPrice) * level.sizeMultiplier * botAggression;
        // Add randomness
        const buyAmount = baseSize * (0.8 + Math.random() * 0.4);
        const sellAmount = baseSize * (0.8 + Math.random() * 0.4);
        
        // BUY ORDER (BID) - below current price
        const buyPrice = newPrice * (1 - actualSpread);
        ordersToInsert.push({
          user_id: buyBotId,
          token_id: token.id,
          side: 'buy',
          order_type: 'limit',
          price: buyPrice,
          amount: buyAmount,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });

        // SELL ORDER (ASK) - above current price
        const sellPrice = newPrice * (1 + actualSpread);
        ordersToInsert.push({
          user_id: sellBotId,
          token_id: token.id,
          side: 'sell',
          order_type: 'limit',
          price: sellPrice,
          amount: sellAmount,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }

      // Insert all orders at once
      if (ordersToInsert.length > 0) {
        const { error: insertError } = await supabase.from('orders').insert(ordersToInsert);
        if (insertError) {
          console.error('[Smart MM] Order insert error:', insertError);
        } else {
          totalOrdersPlaced += ordersToInsert.length;
          console.log(`[Smart MM] Placed ${ordersToInsert.length} orders for ${token.symbol}`);
        }
      }

      // WASH TRADING - create small trades to move the price and build chart
      const washTradeChance = algoConfig.wash_trade_frequency || 0.7; // 70% chance per run
      
      if (Math.random() < washTradeChance) {
        // Small trade amount (0.5-2% of typical order)
        const baseWashAmount = (50 / newPrice) * (0.5 + Math.random() * 1.5);
        const washPrice = newPrice * (1 + (Math.random() - 0.5) * 0.002); // ±0.1% from new price
        
        const buyerBot = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
        const sellerBot = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
        
        // Insert wash trade
        const { error: tradeError } = await supabase.from('trades').insert({
          token_id: token.id,
          buyer_id: buyerBot,
          seller_id: sellerBot,
          price: washPrice,
          amount: baseWashAmount,
          total: baseWashAmount * washPrice,
        });

        if (!tradeError) {
          tradesExecuted++;
          console.log(`[Smart MM] Wash trade: ${baseWashAmount.toFixed(4)} @ $${washPrice.toFixed(8)}`);
          
          // Update token price
          await supabase
            .from('tokens')
            .update({ 
              current_price: washPrice,
              market_price: washPrice,
              volume_24h: parseFloat(String(token.volume_24h || 0)) + (baseWashAmount * washPrice),
            })
            .eq('id', token.id);
        }
      }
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
