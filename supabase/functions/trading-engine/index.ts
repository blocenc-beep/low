import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs - same as in smart-market-maker
const VIRTUAL_BOT_IDS = new Set([
  '00000000-0001-0000-0000-000000000001',
  '00000000-0001-0000-0000-000000000002',
  '00000000-0001-0000-0000-000000000003',
  '00000000-0001-0000-0000-000000000004',
  '00000000-0001-0000-0000-000000000005',
]);

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    const { data: tokens } = await supabase.from('tokens').select('*').eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalMatches = 0;

    for (const token of tokens) {
      console.log(`[Trading Engine] Processing token: ${token.symbol}`);
      
      // Get open orders sorted for proper matching
      // BUY orders: highest price first (best bids)
      const { data: buyOrders } = await supabase
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'buy')
        .in('status', ['open', 'partial'])
        .order('price', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(50);

      // SELL orders: lowest price first (best asks)
      const { data: sellOrders } = await supabase
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'sell')
        .in('status', ['open', 'partial'])
        .order('price', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(50);

      if (!buyOrders || !sellOrders || buyOrders.length === 0 || sellOrders.length === 0) {
        console.log(`[Trading Engine] No matching opportunities for ${token.symbol}`);
        continue;
      }

      // Track order fills locally
      const orderFills = new Map<number, number>(); // orderId -> additional filled amount
      
      // PRICE-TIME PRIORITY MATCHING ALGORITHM
      for (const buyOrder of buyOrders) {
        const buyPrice = parseFloat(String(buyOrder.price));
        const buyFilled = parseFloat(String(buyOrder.filled_amount || 0));
        const additionalFill = orderFills.get(buyOrder.id) || 0;
        let buyRemaining = parseFloat(String(buyOrder.amount)) - buyFilled - additionalFill;
        
        if (buyRemaining < 0.00000001) continue;

        for (const sellOrder of sellOrders) {
          if (buyRemaining < 0.00000001) break;
          
          const sellPrice = parseFloat(String(sellOrder.price));
          
          // CRITICAL: Only match if buyer's price >= seller's price
          if (buyPrice < sellPrice) continue;
          
          // Skip if same user (no self-trading except bots)
          if (buyOrder.user_id === sellOrder.user_id && 
              !VIRTUAL_BOT_IDS.has(buyOrder.user_id)) continue;

          const sellFilled = parseFloat(String(sellOrder.filled_amount || 0));
          const sellAdditionalFill = orderFills.get(sellOrder.id) || 0;
          let sellRemaining = parseFloat(String(sellOrder.amount)) - sellFilled - sellAdditionalFill;
          
          if (sellRemaining < 0.00000001) continue;

          // Match at SELLER's price (price improvement for buyer)
          const matchPrice = sellPrice;
          const matchAmount = Math.min(buyRemaining, sellRemaining);

          if (matchAmount < 0.00000001) continue;

          const total = matchPrice * matchAmount;

          console.log(`[Trading Engine] MATCH: ${matchAmount.toFixed(6)} @ $${matchPrice.toFixed(8)}`);
          console.log(`  Buyer: ${buyOrder.user_id?.slice(0,8)}... (wanted $${buyPrice.toFixed(8)})`);
          console.log(`  Seller: ${sellOrder.user_id?.slice(0,8)}...`);

          // Create trade record
          const { error: tradeError } = await supabase.from('trades').insert({
            token_id: token.id,
            buyer_id: buyOrder.user_id,
            seller_id: sellOrder.user_id,
            price: matchPrice,
            amount: matchAmount,
            total,
          });

          if (tradeError) {
            console.error('[Trading Engine] Trade insert error:', tradeError);
            continue;
          }

          // Update local tracking
          orderFills.set(buyOrder.id, (orderFills.get(buyOrder.id) || 0) + matchAmount);
          orderFills.set(sellOrder.id, (orderFills.get(sellOrder.id) || 0) + matchAmount);
          buyRemaining -= matchAmount;
          totalMatches++;

          // Update buyer's order
          const newBuyFilled = buyFilled + (orderFills.get(buyOrder.id) || 0);
          const buyOrderAmount = parseFloat(String(buyOrder.amount));
          await supabase
            .from('orders')
            .update({
              filled_amount: newBuyFilled,
              status: newBuyFilled >= buyOrderAmount - 0.00000001 ? 'filled' : 'partial',
            })
            .eq('id', buyOrder.id);

          // Update seller's order
          const newSellFilled = sellFilled + (orderFills.get(sellOrder.id) || 0);
          const sellOrderAmount = parseFloat(String(sellOrder.amount));
          await supabase
            .from('orders')
            .update({
              filled_amount: newSellFilled,
              status: newSellFilled >= sellOrderAmount - 0.00000001 ? 'filled' : 'partial',
            })
            .eq('id', sellOrder.id);

          // MONEY MOVEMENT - only for real users (not bots)
          const sellerIsBot = VIRTUAL_BOT_IDS.has(sellOrder.user_id || '');
          const buyerIsBot = VIRTUAL_BOT_IDS.has(buyOrder.user_id || '');
          
          // Seller gets USD (only if real user)
          if (!sellerIsBot && sellOrder.user_id) {
            const { data: sellerProfile } = await supabase
              .from('profiles')
              .select('balance')
              .eq('id', sellOrder.user_id)
              .maybeSingle();
              
            if (sellerProfile) {
              await supabase
                .from('profiles')
                .update({ balance: parseFloat(String(sellerProfile.balance || 0)) + total })
                .eq('id', sellOrder.user_id);
              console.log(`[Trading Engine] Seller ${sellOrder.user_id.slice(0,8)} received $${total.toFixed(4)}`);
            }

            // Reduce seller's holdings
            const { data: sellerHolding } = await supabase
              .from('holdings')
              .select('*')
              .eq('user_id', sellOrder.user_id)
              .eq('token_id', token.id)
              .maybeSingle();
              
            if (sellerHolding) {
              const newAmount = parseFloat(String(sellerHolding.amount)) - matchAmount;
              if (newAmount > 0.00000001) {
                await supabase
                  .from('holdings')
                  .update({ amount: newAmount })
                  .eq('id', sellerHolding.id);
              } else {
                await supabase
                  .from('holdings')
                  .delete()
                  .eq('id', sellerHolding.id);
              }
            }
          }

          // Buyer gets tokens (only if real user)
          if (!buyerIsBot && buyOrder.user_id) {
            const { data: buyerHolding } = await supabase
              .from('holdings')
              .select('*')
              .eq('user_id', buyOrder.user_id)
              .eq('token_id', token.id)
              .maybeSingle();

            const buyerCurrentAmount = buyerHolding ? parseFloat(String(buyerHolding.amount)) : 0;
            const buyerAvgPrice = buyerHolding?.buy_price 
              ? ((buyerCurrentAmount * parseFloat(String(buyerHolding.buy_price))) + (matchAmount * matchPrice)) / (buyerCurrentAmount + matchAmount)
              : matchPrice;

            if (buyerHolding) {
              await supabase
                .from('holdings')
                .update({ 
                  amount: buyerCurrentAmount + matchAmount,
                  buy_price: buyerAvgPrice,
                })
                .eq('id', buyerHolding.id);
            } else {
              await supabase.from('holdings').insert({
                user_id: buyOrder.user_id,
                token_id: token.id,
                amount: matchAmount,
                buy_price: matchPrice,
              });
            }
            console.log(`[Trading Engine] Buyer ${buyOrder.user_id.slice(0,8)} received ${matchAmount.toFixed(4)} tokens`);
          }

          // Update token metrics
          const totalSupply = parseFloat(String(token.total_supply || 0));
          const marketCap = matchPrice * totalSupply;
          
          await supabase
            .from('tokens')
            .update({ 
              current_price: matchPrice,
              market_price: matchPrice,
              market_cap: marketCap,
              volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
            })
            .eq('id', token.id);
        }
      }
      
      console.log(`[Trading Engine] ${token.symbol}: ${totalMatches} matches`);
    }

    return new Response(JSON.stringify({ success: true, matches: totalMatches }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Trading Engine] Error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
