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

    // Simulate trading activity
    for (const token of tokens) {
      const numTrades = Math.floor(Math.random() * 5) + 1;
      
      for (let i = 0; i < numTrades; i++) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const side = Math.random() > 0.5 ? 'buy' : 'sell';
        const currentPrice = parseFloat(String(token.current_price));
        const priceVariation = currentPrice * 0.001 * (Math.random() * 2 - 1);
        const orderPrice = currentPrice + priceVariation;
        const amount = Math.random() * 0.1 + 0.01;

        await supabaseClient.from('orders').insert({
          user_id: bot.id,
          token_id: token.id,
          order_type: 'limit',
          side,
          price: orderPrice,
          amount,
          is_bot: true,
        });

        // Occasionally execute market orders
        if (Math.random() > 0.7) {
          const marketSide = Math.random() > 0.5 ? 'buy' : 'sell';
          const marketAmount = Math.random() * 0.05 + 0.01;
          const total = currentPrice * marketAmount;

          await supabaseClient.from('trades').insert({
            token_id: token.id,
            buyer_id: marketSide === 'buy' ? bot.id : null,
            seller_id: marketSide === 'sell' ? bot.id : null,
            price: currentPrice,
            amount: marketAmount,
            total,
          });
        }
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
