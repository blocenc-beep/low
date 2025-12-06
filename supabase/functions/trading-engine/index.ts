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

    let totalMatches = 0;

    for (const token of tokens) {
      // Get open orders for this token
      const { data: buyOrders } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'buy')
        .eq('status', 'open')
        .order('price', { ascending: false })
        .limit(50);

      const { data: sellOrders } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'sell')
        .eq('status', 'open')
        .order('price', { ascending: true })
        .limit(50);

      if (!buyOrders || !sellOrders) continue;

      // Match orders - real money movement
      for (const buyOrder of buyOrders) {
        for (const sellOrder of sellOrders) {
          const buyPrice = parseFloat(String(buyOrder.price));
          const sellPrice = parseFloat(String(sellOrder.price));

          if (buyPrice >= sellPrice) {
            const matchPrice = (buyPrice + sellPrice) / 2;
            const buyRemaining = parseFloat(String(buyOrder.amount)) - parseFloat(String(buyOrder.filled_amount || 0));
            const sellRemaining = parseFloat(String(sellOrder.amount)) - parseFloat(String(sellOrder.filled_amount || 0));
            const matchAmount = Math.min(buyRemaining, sellRemaining);

            if (matchAmount > 0.00000001) {
              const total = matchPrice * matchAmount;
              totalMatches++;

              // Create trade record
              await supabaseClient.from('trades').insert({
                token_id: token.id,
                buyer_id: buyOrder.user_id,
                seller_id: sellOrder.user_id,
                price: matchPrice,
                amount: matchAmount,
                total,
              });

              // Update orders
              const newBuyFilled = parseFloat(String(buyOrder.filled_amount || 0)) + matchAmount;
              const newSellFilled = parseFloat(String(sellOrder.filled_amount || 0)) + matchAmount;

              await supabaseClient
                .from('orders')
                .update({
                  filled_amount: newBuyFilled,
                  status: newBuyFilled >= parseFloat(String(buyOrder.amount)) ? 'filled' : 'partial',
                })
                .eq('id', buyOrder.id);

              await supabaseClient
                .from('orders')
                .update({
                  filled_amount: newSellFilled,
                  status: newSellFilled >= parseFloat(String(sellOrder.amount)) ? 'filled' : 'partial',
                })
                .eq('id', sellOrder.id);

              // REAL MONEY MOVEMENT - Update buyer
              if (buyOrder.user_id) {
                // Check if buyer is a bot (users table) or real user (profiles table)
                const { data: botBuyer } = await supabaseClient
                  .from('users')
                  .select('balance')
                  .eq('id', buyOrder.user_id)
                  .single();

                if (botBuyer) {
                  // Bot buyer - update users table
                  await supabaseClient
                    .from('users')
                    .update({ balance: parseFloat(String(botBuyer.balance)) - total })
                    .eq('id', buyOrder.user_id);
                } else {
                  // Real user - already deducted when placing limit order
                }

                // Update buyer holdings
                const { data: buyerHolding } = await supabaseClient
                  .from('holdings')
                  .select('*')
                  .eq('user_id', buyOrder.user_id)
                  .eq('token_id', token.id)
                  .single();

                if (buyerHolding) {
                  const newAmount = parseFloat(String(buyerHolding.amount)) + matchAmount;
                  const newAvgPrice = ((parseFloat(String(buyerHolding.amount)) * parseFloat(String(buyerHolding.buy_price || matchPrice))) + (matchAmount * matchPrice)) / newAmount;
                  
                  await supabaseClient
                    .from('holdings')
                    .update({ amount: newAmount, buy_price: newAvgPrice })
                    .eq('user_id', buyOrder.user_id)
                    .eq('token_id', token.id);
                } else {
                  await supabaseClient
                    .from('holdings')
                    .insert({
                      user_id: buyOrder.user_id,
                      token_id: token.id,
                      amount: matchAmount,
                      buy_price: matchPrice,
                    });
                }
              }

              // REAL MONEY MOVEMENT - Update seller
              if (sellOrder.user_id) {
                // Check if seller is a bot (users table) or real user (profiles table)
                const { data: botSeller } = await supabaseClient
                  .from('users')
                  .select('balance')
                  .eq('id', sellOrder.user_id)
                  .single();

                if (botSeller) {
                  // Bot seller - update users table and gets USD
                  await supabaseClient
                    .from('users')
                    .update({ balance: parseFloat(String(botSeller.balance)) + total })
                    .eq('id', sellOrder.user_id);
                } else {
                  // Real user seller - add USD to their profile
                  const { data: realSeller } = await supabaseClient
                    .from('profiles')
                    .select('balance')
                    .eq('id', sellOrder.user_id)
                    .single();
                    
                  if (realSeller) {
                    await supabaseClient
                      .from('profiles')
                      .update({ balance: parseFloat(String(realSeller.balance)) + total })
                      .eq('id', sellOrder.user_id);
                  }
                }

                // Update seller holdings (already deducted when placing limit sell)
                const { data: sellerHolding } = await supabaseClient
                  .from('holdings')
                  .select('*')
                  .eq('user_id', sellOrder.user_id)
                  .eq('token_id', token.id)
                  .single();

                if (sellerHolding) {
                  const newAmount = parseFloat(String(sellerHolding.amount)) - matchAmount;
                  if (newAmount > 0.00000001) {
                    await supabaseClient
                      .from('holdings')
                      .update({ amount: newAmount })
                      .eq('user_id', sellOrder.user_id)
                      .eq('token_id', token.id);
                  } else {
                    await supabaseClient
                      .from('holdings')
                      .delete()
                      .eq('user_id', sellOrder.user_id)
                      .eq('token_id', token.id);
                  }
                }
              }

              // Update token metrics - INSTANT PRICE UPDATE
              const totalSupply = parseFloat(String(token.total_supply || 0));
              const marketCap = matchPrice * totalSupply;
              
              await supabaseClient
                .from('tokens')
                .update({ 
                  current_price: matchPrice,
                  market_cap: marketCap,
                  volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
                })
                .eq('id', token.id);

              // Update local references for next iteration
              buyOrder.filled_amount = newBuyFilled;
              sellOrder.filled_amount = newSellFilled;
            }
          }
        }
      }
    }

    return new Response(JSON.stringify({ success: true, matches: totalMatches }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in trading engine:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
