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

    // Create bot traders if they don't exist
    for (let i = 0; i < 20; i++) {
      const botWallet = `bot-wallet-${i}`;
      const { data: existingBot } = await supabaseClient
        .from('users')
        .select('id')
        .eq('wallet_address', botWallet)
        .single();

      if (!existingBot) {
        await supabaseClient.from('users').insert({
          wallet_address: botWallet,
          balance: 1000000,
        });
      }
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

    // CEX-style trading: Move price up/down with bot trades
    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price));
      
      // Occasionally execute market orders to move price
      if (Math.random() > 0.7) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const side = Math.random() > 0.5 ? 'buy' : 'sell';
        
        // Price movement 0.2% - 0.7%
        const priceChange = (Math.random() * 0.005 + 0.002); // 0.2% to 0.7%
        const newPrice = side === 'buy' 
          ? currentPrice * (1 + priceChange) // Buy moves price up
          : currentPrice * (1 - priceChange); // Sell moves price down
        
        const amount = Math.random() * 0.5 + 0.1;
        const total = newPrice * amount;

        // Update token price
        await supabaseClient.from('tokens').update({
          current_price: newPrice,
        }).eq('id', token.id);

        // Create trade
        await supabaseClient.from('trades').insert({
          token_id: token.id,
          buyer_id: side === 'buy' ? bot.id : null,
          seller_id: side === 'sell' ? bot.id : null,
          price: newPrice,
          amount,
          total,
        });
      }

      // Create limit orders for orderbook depth (20-30 orders per token)
      const numOrders = Math.floor(Math.random() * 10) + 20;
      
      for (let i = 0; i < numOrders; i++) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const side = i < numOrders / 2 ? 'buy' : 'sell';
        
        // Spread orders 0.5% - 5% from current price
        const priceSpread = (Math.random() * 0.045 + 0.005); // 0.5% to 5%
        const orderPrice = side === 'buy' 
          ? currentPrice * (1 - priceSpread)
          : currentPrice * (1 + priceSpread);
        
        const amount = Math.random() * 2 + 0.1;

        await supabaseClient.from('orders').insert({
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

    return new Response(JSON.stringify({ success: true, tradesCreated: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in AI traders:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
