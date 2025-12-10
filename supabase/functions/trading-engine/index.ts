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

      // Match orders - real two-sided transfer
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

              console.log(`[Trading Engine] Matching: ${matchAmount} @ ${matchPrice}`);
              console.log(`[Trading Engine] Buyer: ${buyOrder.user_id}, Seller: ${sellOrder.user_id}`);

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

              // MONEY MOVEMENT - Buyer side
              const buyerIsBot = buyOrder.is_bot;
              const sellerIsBot = sellOrder.is_bot;

              // Seller gets USD
              if (sellerIsBot) {
                const { data: sellerBot } = await supabaseClient
                  .from('users')
                  .select('balance')
                  .eq('id', sellOrder.user_id)
                  .single();
                if (sellerBot) {
                  await supabaseClient
                    .from('users')
                    .update({ balance: parseFloat(String(sellerBot.balance)) + total })
                    .eq('id', sellOrder.user_id);
                }
              } else {
                const { data: sellerProfile } = await supabaseClient
                  .from('profiles')
                  .select('balance')
                  .eq('id', sellOrder.user_id)
                  .single();
                if (sellerProfile) {
                  await supabaseClient
                    .from('profiles')
                    .update({ balance: parseFloat(String(sellerProfile.balance)) + total })
                    .eq('id', sellOrder.user_id);
                }
              }

              // Buyer gets tokens (balance was already deducted when placing limit order)
              const { data: buyerHolding } = await supabaseClient
                .from('holdings')
                .select('*')
                .eq('user_id', buyOrder.user_id)
                .eq('token_id', token.id)
                .single();

              const buyerCurrentAmount = buyerHolding ? parseFloat(String(buyerHolding.amount)) : 0;
              await supabaseClient.from('holdings').upsert({
                user_id: buyOrder.user_id,
                token_id: token.id,
                amount: buyerCurrentAmount + matchAmount,
                buy_price: matchPrice,
              }, { onConflict: 'user_id,token_id' });

              // Seller loses tokens (tokens were already deducted when placing limit sell)
              // No need to deduct again as limit sell already reserved tokens

              // Update token metrics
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

              console.log(`[Trading Engine] Trade complete: ${matchAmount} tokens @ $${matchPrice}`);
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
