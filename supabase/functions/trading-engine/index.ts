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

    for (const token of tokens) {
      // Get open orders for this token
      const { data: buyOrders } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'buy')
        .eq('status', 'open')
        .order('price', { ascending: false })
        .limit(10);

      const { data: sellOrders } = await supabaseClient
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'sell')
        .eq('status', 'open')
        .order('price', { ascending: true })
        .limit(10);

      if (!buyOrders || !sellOrders) continue;

      // Match orders
      for (const buyOrder of buyOrders) {
        for (const sellOrder of sellOrders) {
          const buyPrice = parseFloat(String(buyOrder.price));
          const sellPrice = parseFloat(String(sellOrder.price));

          if (buyPrice >= sellPrice) {
            const matchPrice = (buyPrice + sellPrice) / 2;
            const matchAmount = Math.min(
              parseFloat(String(buyOrder.amount)) - parseFloat(String(buyOrder.filled_amount)),
              parseFloat(String(sellOrder.amount)) - parseFloat(String(sellOrder.filled_amount))
            );

            if (matchAmount > 0) {
              const total = matchPrice * matchAmount;

              // Create trade
              await supabaseClient.from('trades').insert({
                token_id: token.id,
                buyer_id: buyOrder.user_id,
                seller_id: sellOrder.user_id,
                price: matchPrice,
                amount: matchAmount,
                total,
              });

              // Update orders
              const newBuyFilled = parseFloat(String(buyOrder.filled_amount)) + matchAmount;
              const newSellFilled = parseFloat(String(sellOrder.filled_amount)) + matchAmount;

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

              // Update user balances
              const { data: buyer } = await supabaseClient
                .from('profiles')
                .select('balance')
                .eq('id', buyOrder.user_id)
                .single();

              const { data: seller } = await supabaseClient
                .from('profiles')
                .select('balance')
                .eq('id', sellOrder.user_id)
                .single();

              if (buyer && seller) {
                await supabaseClient
                  .from('profiles')
                  .update({ balance: parseFloat(String(buyer.balance)) - total })
                  .eq('id', buyOrder.user_id);

                await supabaseClient
                  .from('profiles')
                  .update({ balance: parseFloat(String(seller.balance)) + total })
                  .eq('id', sellOrder.user_id);
                
                // Update holdings for buyer
                const { data: buyerHolding } = await supabaseClient
                  .from('holdings')
                  .select('*')
                  .eq('user_id', buyOrder.user_id)
                  .eq('token_id', token.id)
                  .single();

                if (buyerHolding) {
                  await supabaseClient
                    .from('holdings')
                    .update({ 
                      amount: parseFloat(String(buyerHolding.amount)) + matchAmount,
                      buy_price: matchPrice
                    })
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

                // Update holdings for seller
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

              // Update token metrics (Market Cap = Current Price × Total Supply)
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
            }
          }
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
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
