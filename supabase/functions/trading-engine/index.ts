import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs
const VIRTUAL_BOT_IDS = new Set([
  '00000000-0001-0000-0000-000000000001',
  '00000000-0001-0000-0000-000000000002',
  '00000000-0001-0000-0000-000000000003',
  '00000000-0001-0000-0000-000000000004',
  '00000000-0001-0000-0000-000000000005',
  '00000000-0001-0000-0000-000000000006',
  '00000000-0001-0000-0000-000000000007',
  '00000000-0001-0000-0000-000000000008',
  '00000000-0001-0000-0000-000000000009',
  '00000000-0001-0000-0000-000000000010',
]);

// ============== FLASH CRASH PREVENTION CONSTANTS ==============
// Synced with src/lib/priceValidation.ts for consistent protection
const PRICE_SAFETY = {
  // Price band deviation limit - reject orders beyond this from market
  MAX_PRICE_DEVIATION: 0.10, // 10% max deviation from last traded price
  
  // Maximum slippage for any single match - prevents flash crashes
  MAX_SLIPPAGE: 0.05, // 5% max price impact per order
  
  // Minimum price to prevent $0 or negative orders
  MIN_PRICE: 0.00000001,
  
  // Gap detection - if spread > this, order book needs filling
  GAP_THRESHOLD: 0.02, // 2% gap triggers warning
};

// ============== MARKET ORDER SIMULATION ==============
// Simulates aggressive orders eating into the book

interface MatchResult {
  trade: {
    buyer_id: string;
    seller_id: string;
    price: number;
    amount: number;
    total: number;
  };
  buyOrderId: number;
  sellOrderId: number;
  buyFullyFilled: boolean;
  sellFullyFilled: boolean;
}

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
      return new Response(JSON.stringify({ message: 'No tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalMatches = 0;

    for (const token of tokens) {
      console.log(`[Trade Engine v2] Processing ${token.symbol}`);
      
      // === GET ORDERS ===
      // Buy orders: highest price first (best bids)
      const { data: buyOrders } = await supabase
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'buy')
        .in('status', ['open', 'partial'])
        .order('price', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(100);

      // Sell orders: lowest price first (best asks)
      const { data: sellOrders } = await supabase
        .from('orders')
        .select('*')
        .eq('token_id', token.id)
        .eq('side', 'sell')
        .in('status', ['open', 'partial'])
        .order('price', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(100);

      if (!buyOrders?.length || !sellOrders?.length) {
        console.log(`[Trade Engine v2] ${token.symbol}: No matching opportunities (buy=${buyOrders?.length || 0}, sell=${sellOrders?.length || 0})`);
        continue;
      }

      // === GAP DETECTION ===
      const bestBid = parseFloat(String(buyOrders[0]?.price || 0));
      const bestAsk = parseFloat(String(sellOrders[0]?.price || 0));
      const spread = bestAsk > 0 && bestBid > 0 ? (bestAsk - bestBid) / bestBid : 0;
      
      if (spread > PRICE_SAFETY.GAP_THRESHOLD) {
        console.log(`[Trade Engine v2] ${token.symbol}: Wide spread detected (${(spread * 100).toFixed(2)}%) - market maker should fill gap`);
      }

      // Track fill states
      const fillState = new Map<number, number>();
      const matches: MatchResult[] = [];
      
      // Get current market price for flash crash prevention
      const currentMarketPrice = parseFloat(String(token.current_price || 0));
      const maxAllowedDeviation = currentMarketPrice * PRICE_SAFETY.MAX_PRICE_DEVIATION;
      const minAllowedPrice = currentMarketPrice * (1 - PRICE_SAFETY.MAX_SLIPPAGE);
      const maxAllowedPrice = currentMarketPrice * (1 + PRICE_SAFETY.MAX_SLIPPAGE);

      // === PRICE-TIME PRIORITY MATCHING WITH FLASH CRASH PREVENTION ===
      for (const buyOrder of buyOrders) {
        const buyPrice = parseFloat(String(buyOrder.price));
        const buyFilled = parseFloat(String(buyOrder.filled_amount || 0));
        const additionalFill = fillState.get(buyOrder.id) || 0;
        let buyRemaining = parseFloat(String(buyOrder.amount)) - buyFilled - additionalFill;
        
        if (buyRemaining < 0.00000001) continue;

        // === FLASH CRASH PREVENTION: Skip orders too far from market ===
        if (currentMarketPrice > 0) {
          const buyDeviation = Math.abs(buyPrice - currentMarketPrice) / currentMarketPrice;
          if (buyDeviation > PRICE_SAFETY.MAX_PRICE_DEVIATION) {
            console.log(`[Trade Engine] Skipping buy order - ${(buyDeviation * 100).toFixed(1)}% from market`);
            continue;
          }
        }

        for (const sellOrder of sellOrders) {
          if (buyRemaining < 0.00000001) break;
          
          const sellPrice = parseFloat(String(sellOrder.price));
          
          // === FLASH CRASH PREVENTION: Skip sell orders too far from market ===
          if (currentMarketPrice > 0) {
            const sellDeviation = Math.abs(sellPrice - currentMarketPrice) / currentMarketPrice;
            if (sellDeviation > PRICE_SAFETY.MAX_PRICE_DEVIATION) {
              console.log(`[Trade Engine] Skipping sell order - ${(sellDeviation * 100).toFixed(1)}% from market`);
              continue;
            }
          }
          
          // Only match if buyer's limit >= seller's limit
          if (buyPrice < sellPrice) continue;
          
          // No self-trading for real users
          if (buyOrder.user_id === sellOrder.user_id && 
              !VIRTUAL_BOT_IDS.has(buyOrder.user_id)) continue;

          const sellFilled = parseFloat(String(sellOrder.filled_amount || 0));
          const sellAdditionalFill = fillState.get(sellOrder.id) || 0;
          let sellRemaining = parseFloat(String(sellOrder.amount)) - sellFilled - sellAdditionalFill;
          
          if (sellRemaining < 0.00000001) continue;

          // === BEST EXECUTION RULE ===
          // Execute at the BEST available price for the taker
          // For a buy order matching a sell: use the LOWER price (seller's ask)
          // This gives price improvement to the buyer
          const matchPrice = sellPrice;
          
          // === SLIPPAGE CHECK: Don't let single match move price >5% ===
          if (currentMarketPrice > 0) {
            const priceImpact = Math.abs(matchPrice - currentMarketPrice) / currentMarketPrice;
            if (priceImpact > PRICE_SAFETY.MAX_SLIPPAGE) {
              console.log(`[Trade Engine] Stopping - would cause ${(priceImpact * 100).toFixed(1)}% price impact`);
              break; // Stop matching this order
            }
          }
          
          const matchAmount = Math.min(buyRemaining, sellRemaining);

          if (matchAmount < 0.00000001) continue;

          // Record match
          matches.push({
            trade: {
              buyer_id: buyOrder.user_id,
              seller_id: sellOrder.user_id,
              price: matchPrice,
              amount: matchAmount,
              total: matchPrice * matchAmount,
            },
            buyOrderId: buyOrder.id,
            sellOrderId: sellOrder.id,
            buyFullyFilled: (buyFilled + additionalFill + matchAmount) >= parseFloat(String(buyOrder.amount)) - 0.00000001,
            sellFullyFilled: (sellFilled + sellAdditionalFill + matchAmount) >= parseFloat(String(sellOrder.amount)) - 0.00000001,
          });

          // Update fill tracking
          fillState.set(buyOrder.id, (fillState.get(buyOrder.id) || 0) + matchAmount);
          fillState.set(sellOrder.id, (fillState.get(sellOrder.id) || 0) + matchAmount);
          buyRemaining -= matchAmount;
        }
      }

      // === EXECUTE MATCHES ===
      let lastTradePrice = parseFloat(String(token.current_price || 0));

      for (const match of matches) {
        // Check if both parties are bots
        const buyerIsBot = VIRTUAL_BOT_IDS.has(match.trade.buyer_id || '');
        const sellerIsBot = VIRTUAL_BOT_IDS.has(match.trade.seller_id || '');
        
        // Only log trades involving at least one real user
        if (!buyerIsBot || !sellerIsBot) {
          const { error: tradeError } = await supabase.from('trades').insert({
            token_id: token.id,
            ...match.trade,
          });

          if (tradeError) {
            console.error('[Trade Engine v2] Trade error:', tradeError);
          }
        }
        // Note: Bot-to-bot trades are skipped from logging but price still updates

        totalMatches++;
        lastTradePrice = match.trade.price;

        // Update buy order
        const buyFillAmount = fillState.get(match.buyOrderId) || 0;
        const { data: buyOrderData } = await supabase
          .from('orders')
          .select('filled_amount, amount')
          .eq('id', match.buyOrderId)
          .single();
        
        if (buyOrderData) {
          const newFilled = parseFloat(String(buyOrderData.filled_amount || 0)) + match.trade.amount;
          await supabase
            .from('orders')
            .update({
              filled_amount: newFilled,
              status: newFilled >= parseFloat(String(buyOrderData.amount)) - 0.00000001 ? 'filled' : 'partial',
            })
            .eq('id', match.buyOrderId);
        }

        // Update sell order
        const { data: sellOrderData } = await supabase
          .from('orders')
          .select('filled_amount, amount')
          .eq('id', match.sellOrderId)
          .single();
        
        if (sellOrderData) {
          const newFilled = parseFloat(String(sellOrderData.filled_amount || 0)) + match.trade.amount;
          await supabase
            .from('orders')
            .update({
              filled_amount: newFilled,
              status: newFilled >= parseFloat(String(sellOrderData.amount)) - 0.00000001 ? 'filled' : 'partial',
            })
            .eq('id', match.sellOrderId);
        }

        // === SETTLE REAL USERS ===
        // (buyerIsBot and sellerIsBot already defined above)

        // Seller receives USD
        if (!sellerIsBot && match.trade.seller_id) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('balance')
            .eq('id', match.trade.seller_id)
            .maybeSingle();
          
          if (profile) {
            await supabase
              .from('profiles')
              .update({ balance: parseFloat(String(profile.balance || 0)) + match.trade.total })
              .eq('id', match.trade.seller_id);
          }

          // Reduce holdings
          const { data: holding } = await supabase
            .from('holdings')
            .select('*')
            .eq('user_id', match.trade.seller_id)
            .eq('token_id', token.id)
            .maybeSingle();
          
          if (holding) {
            const newAmount = parseFloat(String(holding.amount)) - match.trade.amount;
            if (newAmount > 0.00000001) {
              await supabase.from('holdings').update({ amount: newAmount }).eq('id', holding.id);
            } else {
              await supabase.from('holdings').delete().eq('id', holding.id);
            }
          }
        }

        // Buyer receives tokens
        if (!buyerIsBot && match.trade.buyer_id) {
          const { data: holding } = await supabase
            .from('holdings')
            .select('*')
            .eq('user_id', match.trade.buyer_id)
            .eq('token_id', token.id)
            .maybeSingle();

          const currentAmount = holding ? parseFloat(String(holding.amount)) : 0;
          const currentBuyPrice = holding?.buy_price ? parseFloat(String(holding.buy_price)) : match.trade.price;
          const newAvgPrice = currentAmount > 0
            ? ((currentAmount * currentBuyPrice) + (match.trade.amount * match.trade.price)) / (currentAmount + match.trade.amount)
            : match.trade.price;

          if (holding) {
            await supabase
              .from('holdings')
              .update({ 
                amount: currentAmount + match.trade.amount,
                buy_price: newAvgPrice,
              })
              .eq('id', holding.id);
          } else {
            await supabase.from('holdings').insert({
              user_id: match.trade.buyer_id,
              token_id: token.id,
              amount: match.trade.amount,
              buy_price: match.trade.price,
            });
          }
        }
      }

      // === UPDATE TOKEN PRICE + 24H STATS ===
      if (matches.length > 0) {
        const totalVolume = matches.reduce((sum, m) => sum + m.trade.total, 0);
        const marketCap = lastTradePrice * parseFloat(String(token.total_supply || 0));
        
        // Update 24h high/low based on trade prices
        const currentHigh = parseFloat(String(token.high_24h || 0));
        const currentLow = parseFloat(String(token.low_24h || 0));
        
        // Calculate new high (max of current high and last trade price)
        const newHigh = currentHigh > 0 ? Math.max(currentHigh, lastTradePrice) : lastTradePrice;
        // Calculate new low (min of current low and last trade price, but only if low > 0)
        const newLow = currentLow > 0 ? Math.min(currentLow, lastTradePrice) : lastTradePrice;
        
        // FIX: Calculate 24h price change percentage based on open_24h (midnight price)
        // Not from low - this gives accurate "change since start of day" calculation
        const openPrice24h = parseFloat(String(token.open_24h || token.current_price || lastTradePrice));
        const priceChange24h = openPrice24h > 0 ? ((lastTradePrice - openPrice24h) / openPrice24h) * 100 : 0;
        
        await supabase
          .from('tokens')
          .update({
            current_price: lastTradePrice,
            market_price: lastTradePrice,
            market_cap: marketCap,
            volume_24h: parseFloat(String(token.volume_24h || 0)) + totalVolume,
            high_24h: newHigh,
            low_24h: newLow,
            price_change_24h: priceChange24h,
          })
          .eq('id', token.id);
      }

      console.log(`[Trade Engine v2] ${token.symbol}: ${matches.length} matches executed`);
    }

    return new Response(JSON.stringify({ success: true, matches: totalMatches }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    
  } catch (error) {
    console.error('[Trade Engine v2] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
