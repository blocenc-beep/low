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
    console.log('[Launch Pool] Starting...');

    // Get active launch pool tokens
    const { data: tokens } = await supabaseClient
      .from('tokens')
      .select('*')
      .eq('launch_pool_active', true)
      .eq('status', 'launch_pool');

    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No active launch pools' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[Launch Pool] Found ${tokens.length} active launch pools`);

    // Get bot users
    const { data: botUsers } = await supabaseClient
      .from('users')
      .select('*')
      .like('wallet_address', 'bot-wallet-%');

    if (!botUsers || botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const tradesInserts = [];
    const holdingsInserts = [];
    const userBalanceUpdates = [];
    const tokenUpdates = [];

    for (const token of tokens) {
      // Check if launch pool has ended
      if (token.launch_pool_end_time && new Date(token.launch_pool_end_time) < new Date()) {
        console.log(`[Launch Pool] ${token.symbol} ended, listing now`);
        tokenUpdates.push({
          id: token.id,
          launch_pool_active: false,
          status: 'listed',
        });
        continue;
      }

      // Bots buy from launch pool (40% chance per cycle)
      if (Math.random() < 0.4) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const botBalance = parseFloat(String(bot.balance || 0));
        
        // Random amount to buy (0.1 - 2 tokens)
        const amount = Math.random() * 1.9 + 0.1;
        const price = parseFloat(String(token.market_price));
        const total = amount * price;

        if (botBalance >= total) {
          console.log(`[Launch Pool] Bot ${bot.wallet_address} buying ${amount} ${token.symbol} at $${price}`);

          tradesInserts.push({
            token_id: token.id,
            buyer_id: bot.id,
            seller_id: null, // Launch pool sale (from creator)
            price,
            amount,
            total,
          });

          holdingsInserts.push({
            user_id: bot.id,
            token_id: token.id,
            amount,
            buy_price: price,
          });

          userBalanceUpdates.push({
            id: bot.id,
            balance: botBalance - total,
          });

          // Update token liquidity
          const currentLiquidity = parseFloat(String(token.liquidity || 0));
          tokenUpdates.push({
            id: token.id,
            liquidity: currentLiquidity + total,
            volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
          });
        }
      }
    }

    // Batch execute all operations
    if (tradesInserts.length > 0) {
      await supabaseClient.from('trades').insert(tradesInserts);
      console.log(`[Launch Pool] Inserted ${tradesInserts.length} trades`);
    }

    if (holdingsInserts.length > 0) {
      // Group holdings by user and token to upsert
      for (const holding of holdingsInserts) {
        const { data: existing } = await supabaseClient
          .from('holdings')
          .select('*')
          .eq('user_id', holding.user_id)
          .eq('token_id', holding.token_id)
          .single();

        if (existing) {
          const newAmount = parseFloat(String(existing.amount)) + holding.amount;
          const newAvgPrice = (
            (parseFloat(String(existing.amount)) * parseFloat(String(existing.buy_price))) +
            (holding.amount * holding.buy_price)
          ) / newAmount;

          await supabaseClient
            .from('holdings')
            .update({ amount: newAmount, buy_price: newAvgPrice })
            .eq('id', existing.id);
        } else {
          await supabaseClient.from('holdings').insert(holding);
        }
      }
      console.log(`[Launch Pool] Updated ${holdingsInserts.length} holdings`);
    }

    if (userBalanceUpdates.length > 0) {
      for (const update of userBalanceUpdates) {
        await supabaseClient
          .from('users')
          .update({ balance: update.balance })
          .eq('id', update.id);
      }
      console.log(`[Launch Pool] Updated ${userBalanceUpdates.length} bot balances`);
    }

    if (tokenUpdates.length > 0) {
      for (const update of tokenUpdates) {
        await supabaseClient
          .from('tokens')
          .update(update)
          .eq('id', update.id);
      }
      console.log(`[Launch Pool] Updated ${tokenUpdates.length} tokens`);
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        trades: tradesInserts.length,
        pools_ended: tokenUpdates.filter(t => t.status === 'listed').length,
      }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('[Launch Pool] Error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
