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
    const { data: tokens } = await supabaseClient.from('tokens').select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ error: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    // Create bot traders if they don't exist (one-time setup)
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id')
      .like('wallet_address', 'bot-wallet-%');

    const botCount = existingBots?.length || 0;
    if (botCount < 20) {
      const botsToCreate = [];
      for (let i = botCount; i < 20; i++) {
        botsToCreate.push({
          wallet_address: `bot-wallet-${i}`,
          balance: 1000000,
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
        status: 404,
      });
    }

    // BATCH ALL OPERATIONS - collect in memory first
    const tradesInserts = [];
    const tokenUpdates = [];
    const orderInserts = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price));
      
      // CEX-style trading: 30% chance to execute market order
      if (Math.random() < 0.3) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const side = Math.random() > 0.5 ? 'buy' : 'sell';
        
        // Price movement 0.2% - 0.7%
        const priceChange = (Math.random() * 0.005 + 0.002);
        const newPrice = side === 'buy' 
          ? currentPrice * (1 + priceChange)
          : currentPrice * (1 - priceChange);
        
        const amount = Math.random() * 0.5 + 0.1;
        const total = newPrice * amount;

        tradesInserts.push({
          token_id: token.id,
          buyer_id: side === 'buy' ? bot.id : null,
          seller_id: side === 'sell' ? bot.id : null,
          price: newPrice,
          amount,
          total,
        });

        // Calculate market cap (Current Price × Total Supply)
        const totalSupply = parseFloat(String(token.total_supply || 0));
        const marketCap = newPrice * totalSupply;

        tokenUpdates.push({
          id: token.id,
          current_price: newPrice,
          market_cap: marketCap,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
        });
      }

      // Check current bot orders for this token
      const { data: existingOrders } = await supabaseClient
        .from('orders')
        .select('id')
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open');

      const existingOrderCount = existingOrders?.length || 0;
      
      // Maintain 100-200 bot orders per token for realistic depth (target $2M-$20M liquidity)
      if (existingOrderCount < 100) {
        const ordersToCreate = 30;
        
        for (let i = 0; i < ordersToCreate; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const side = i < ordersToCreate / 2 ? 'buy' : 'sell';
          
          // Realistic spread: tighter near price (60%), wider further (40%)
          const spreadType = Math.random() < 0.6 ? 'tight' : 'wide';
          const spread = spreadType === 'tight' 
            ? Math.random() * 0.01 + 0.005  // 0.5% - 1.5%
            : Math.random() * 0.03 + 0.02;   // 2% - 5%
          
          const orderPrice = side === 'buy' 
            ? currentPrice * (1 - spread)
            : currentPrice * (1 + spread);
          
          const amount = Math.random() * 2 + 0.1;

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

    // EXECUTE ALL BATCHED OPERATIONS AT ONCE (cost optimization)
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

    if (orderInserts.length > 0) {
      await supabaseClient.from('orders').insert(orderInserts);
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        trades: tradesInserts.length,
        orders: orderInserts.length,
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
