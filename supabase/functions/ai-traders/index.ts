import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    // Only trade on listed tokens (not launch pool)
    const { data: tokens } = await supabaseClient
      .from('tokens')
      .select('*')
      .eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No listed tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create bot traders if they don't exist
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id')
      .like('wallet_address', 'bot-wallet-%');

    const botCount = existingBots?.length || 0;
    if (botCount < 50) { // Increased to 50 bots for more realistic volume
      const botsToCreate = [];
      for (let i = botCount; i < 50; i++) {
        botsToCreate.push({
          wallet_address: `bot-wallet-${i}`,
          balance: Math.random() * 500000 + 100000, // $100K-$600K per bot
        });
      }
      await supabaseClient.from('users').insert(botsToCreate);
    }

    const { data: botUsers } = await supabaseClient
      .from('users')
      .select('*')
      .like('wallet_address', 'bot-wallet-%');

    if (!botUsers) {
      return new Response(JSON.stringify({ error: 'No bot users found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // BATCH ALL OPERATIONS
    const tradesInserts = [];
    const tokenUpdates = [];
    const orderInserts = [];
    const orderCancels = [];
    const holdingsUpdates = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price));
      
      // Get bot holdings for this token
      const { data: botHoldings } = await supabaseClient
        .from('holdings')
        .select('*')
        .eq('token_id', token.id)
        .in('user_id', botUsers.map(b => b.id));

      const holdingsMap = new Map();
      if (botHoldings) {
        botHoldings.forEach(h => {
          holdingsMap.set(h.user_id, {
            amount: parseFloat(String(h.amount)),
            buy_price: parseFloat(String(h.buy_price || 0)),
            id: h.id,
          });
        });
      }

      // Market orders (20% chance) - creates real price movement
      if (Math.random() < 0.2) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const botBalance = parseFloat(String(bot.balance || 0));
        const holding = holdingsMap.get(bot.id);
        
        // Bots make decisions based on profit/loss
        const canSell = holding && holding.amount > 0;
        const canBuy = botBalance > currentPrice;
        
        // Random but realistic behavior
        let side: 'buy' | 'sell';
        if (canSell && canBuy) {
          // If bot has tokens, check profit/loss
          if (holding) {
            const profitPercent = ((currentPrice - holding.buy_price) / holding.buy_price) * 100;
            // Take profit if > 15%, cut loss if < -10%, otherwise random
            if (profitPercent > 15 || (profitPercent < -10 && Math.random() > 0.3)) {
              side = 'sell';
            } else if (profitPercent > 0 && profitPercent < 5) {
              side = Math.random() > 0.6 ? 'buy' : 'sell'; // Accumulate more
            } else {
              side = Math.random() > 0.5 ? 'buy' : 'sell';
            }
          } else {
            side = Math.random() > 0.5 ? 'buy' : 'sell';
          }
        } else if (canBuy) {
          side = 'buy';
        } else if (canSell) {
          side = 'sell';
        } else {
          continue;
        }

        // Price movement 0.1% - 0.5% (more realistic)
        const priceChange = Math.random() * 0.004 + 0.001;
        const newPrice = side === 'buy' 
          ? currentPrice * (1 + priceChange)
          : currentPrice * (1 - priceChange);
        
        const maxAmount = side === 'sell' && holding 
          ? Math.min(holding.amount, Math.random() * 1 + 0.05)
          : Math.random() * 0.5 + 0.05;
        const amount = maxAmount;
        const total = newPrice * amount;

        if (side === 'buy' && botBalance < total) continue;
        if (side === 'sell' && (!holding || holding.amount < amount)) continue;

        tradesInserts.push({
          token_id: token.id,
          buyer_id: side === 'buy' ? bot.id : null,
          seller_id: side === 'sell' ? bot.id : null,
          price: newPrice,
          amount,
          total,
        });

        // Update holdings
        if (side === 'buy') {
          const newAmount = (holding?.amount || 0) + amount;
          const newAvgPrice = holding 
            ? ((holding.amount * holding.buy_price) + (amount * newPrice)) / newAmount
            : newPrice;
          
          holdingsUpdates.push({
            user_id: bot.id,
            token_id: token.id,
            amount: newAmount,
            buy_price: newAvgPrice,
            existing_id: holding?.id,
          });
        } else {
          const newAmount = (holding?.amount || 0) - amount;
          if (newAmount > 0.00000001) {
            holdingsUpdates.push({
              user_id: bot.id,
              token_id: token.id,
              amount: newAmount,
              buy_price: holding?.buy_price || newPrice,
              existing_id: holding?.id,
            });
          } else if (holding?.id) {
            holdingsUpdates.push({
              delete_id: holding.id,
            });
          }
        }

        const totalSupply = parseFloat(String(token.total_supply || 0));
        const marketCap = newPrice * totalSupply;

        tokenUpdates.push({
          id: token.id,
          current_price: newPrice,
          market_cap: marketCap,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
        });
      }

      // Limit orders - maintain realistic depth (100-200 orders)
      const { data: existingOrders } = await supabaseClient
        .from('orders')
        .select('id')
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open');

      const existingOrderCount = existingOrders?.length || 0;

      // Cancel some random orders (10% chance per cycle)
      if (existingOrders && existingOrders.length > 0 && Math.random() < 0.1) {
        const ordersToCancel = existingOrders.slice(0, Math.floor(Math.random() * 5) + 1);
        orderCancels.push(...ordersToCancel.map(o => o.id));
      }
      
      if (existingOrderCount < 100) {
        const ordersToCreate = Math.min(30, 150 - existingOrderCount);
        
        for (let i = 0; i < ordersToCreate; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const side = Math.random() > 0.5 ? 'buy' : 'sell';
          
          // 70% tight spread, 30% wider spread
          const spreadType = Math.random() < 0.7 ? 'tight' : 'wide';
          const spread = spreadType === 'tight' 
            ? Math.random() * 0.008 + 0.002  // 0.2% - 1%
            : Math.random() * 0.025 + 0.015; // 1.5% - 4%
          
          const orderPrice = side === 'buy' 
            ? currentPrice * (1 - spread)
            : currentPrice * (1 + spread);
          
          const amount = Math.random() * 1.5 + 0.05;

          orderInserts.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side,
            price: orderPrice,
            amount,
            is_bot: true,
          });
        }
      }
    }

    // EXECUTE ALL BATCHED OPERATIONS
    if (tradesInserts.length > 0) {
      await supabaseClient.from('trades').insert(tradesInserts);
    }

    if (tokenUpdates.length > 0) {
      for (const update of tokenUpdates) {
        await supabaseClient
          .from('tokens')
          .update({
            current_price: update.current_price,
            market_cap: update.market_cap,
            volume_24h: update.volume_24h,
          })
          .eq('id', update.id);
      }
    }

    if (holdingsUpdates.length > 0) {
      for (const update of holdingsUpdates) {
        if (update.delete_id) {
          await supabaseClient.from('holdings').delete().eq('id', update.delete_id);
        } else if (update.existing_id) {
          await supabaseClient
            .from('holdings')
            .update({ amount: update.amount, buy_price: update.buy_price })
            .eq('id', update.existing_id);
        } else {
          await supabaseClient.from('holdings').insert({
            user_id: update.user_id,
            token_id: update.token_id,
            amount: update.amount,
            buy_price: update.buy_price,
          });
        }
      }
    }

    if (orderCancels.length > 0) {
      await supabaseClient.from('orders').delete().in('id', orderCancels);
    }

    if (orderInserts.length > 0) {
      await supabaseClient.from('orders').insert(orderInserts);
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        trades: tradesInserts.length,
        orders: orderInserts.length,
        cancelled: orderCancels.length,
      }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error in AI traders:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
