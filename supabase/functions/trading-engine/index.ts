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

// ============== IMPROVED MATCHING ENGINE CONFIG ==============
const CONFIG = {
  // RELAXED price protection for better matching
  MAX_SINGLE_TRADE_IMPACT: 0.10,      // 10% price impact per single trade (was 0.5%)
  MAX_CUMULATIVE_IMPACT: 0.20,        // 20% cumulative impact per cycle
  PRICE_BAND_PERCENT: 0.50,           // 50% price band (much more relaxed)
  MIN_PRICE: 0.00000001,
  
  // Matching algorithm settings
  PRICE_TIME_PRIORITY: true,
  PRO_RATA_ENABLED: false,            // Disable pro-rata for simpler matching
  
  // Performance tuning
  BATCH_SIZE: 100,
  MAX_ORDERS_PER_SIDE: 500,
  MIN_MATCH_AMOUNT: 0.00000001,
  PARALLEL_TOKEN_LIMIT: 10,
  
  // Execution quality
  BEST_EXECUTION: true,
  PARTIAL_FILL_MIN: 0.00000001,
  
  // Real user priority
  REAL_USER_PRIORITY_BOOST: 2.0,
  
  // Slippage control - RELAXED
  MAX_SLIPPAGE_PERCENT: 0.50,         // 50% max slippage
};

// ============== TYPES ==============
interface OrderData {
  id: number;
  price: number;
  amount: number;
  filled_amount: number;
  user_id: string;
  is_bot?: boolean;
  created_at?: string;
  order_type?: string;
  side: string;
}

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
  buyerIsBot: boolean;
  sellerIsBot: boolean;
}

// ============== SIMPLE MATCHING ENGINE ==============
class SimpleMatchingEngine {
  private fillState = new Map<number, number>();
  private matchCount = 0;
  private lastMatchPrice: number;

  constructor(
    private buyOrders: OrderData[],
    private sellOrders: OrderData[],
    private currentPrice: number,
    private tokenSymbol: string
  ) {
    this.lastMatchPrice = currentPrice;
  }

  /**
   * SIMPLE MATCHING: Buy price >= Sell price = MATCH
   * No complex conditions, just basic order book matching
   */
  findMatches(): MatchResult[] {
    const matches: MatchResult[] = [];
    
    // Sort: Buy orders by price DESC (highest first), Sell orders by price ASC (lowest first)
    const sortedBuys = [...this.buyOrders]
      .filter(o => this.getRemainingAmount(o) > CONFIG.MIN_MATCH_AMOUNT)
      .sort((a, b) => {
        // Real users first, then by price
        const aIsReal = !VIRTUAL_BOT_IDS.has(a.user_id);
        const bIsReal = !VIRTUAL_BOT_IDS.has(b.user_id);
        if (aIsReal !== bIsReal) return aIsReal ? -1 : 1;
        return b.price - a.price; // Highest price first
      });

    const sortedSells = [...this.sellOrders]
      .filter(o => this.getRemainingAmount(o) > CONFIG.MIN_MATCH_AMOUNT)
      .sort((a, b) => {
        const aIsReal = !VIRTUAL_BOT_IDS.has(a.user_id);
        const bIsReal = !VIRTUAL_BOT_IDS.has(b.user_id);
        if (aIsReal !== bIsReal) return aIsReal ? -1 : 1;
        return a.price - b.price; // Lowest price first
      });

    if (sortedBuys.length === 0 || sortedSells.length === 0) {
      console.log(`[Engine] ${this.tokenSymbol}: No orders to match`);
      return matches;
    }

    console.log(`[Engine] ${this.tokenSymbol}: ${sortedBuys.length} buys, ${sortedSells.length} sells`);
    console.log(`[Engine] ${this.tokenSymbol}: Best bid: $${sortedBuys[0]?.price.toFixed(8)}, Best ask: $${sortedSells[0]?.price.toFixed(8)}`);

    // CRITICAL FIX: Match ALL crossing orders
    for (const buyOrder of sortedBuys) {
      let buyRemaining = this.getRemainingAmount(buyOrder);
      if (buyRemaining <= CONFIG.MIN_MATCH_AMOUNT) continue;

      for (const sellOrder of sortedSells) {
        if (buyRemaining <= CONFIG.MIN_MATCH_AMOUNT) break;

        const sellRemaining = this.getRemainingAmount(sellOrder);
        if (sellRemaining <= CONFIG.MIN_MATCH_AMOUNT) continue;

        // CORE MATCHING CONDITION: Buyer willing to pay >= Seller asking
        if (buyOrder.price >= sellOrder.price) {
          // No self-trading
          if (buyOrder.user_id === sellOrder.user_id && !VIRTUAL_BOT_IDS.has(buyOrder.user_id)) {
            continue;
          }

          // Execute at the SELLER'S price (maker price - better for buyer)
          const matchPrice = sellOrder.price;
          const fillAmount = Math.min(buyRemaining, sellRemaining);

          if (fillAmount < CONFIG.PARTIAL_FILL_MIN) continue;

          const buyerIsBot = VIRTUAL_BOT_IDS.has(buyOrder.user_id);
          const sellerIsBot = VIRTUAL_BOT_IDS.has(sellOrder.user_id);

          matches.push({
            trade: {
              buyer_id: buyOrder.user_id,
              seller_id: sellOrder.user_id,
              price: matchPrice,
              amount: fillAmount,
              total: matchPrice * fillAmount,
            },
            buyOrderId: buyOrder.id,
            sellOrderId: sellOrder.id,
            buyerIsBot,
            sellerIsBot,
          });

          // Update fill state
          this.recordFill(buyOrder.id, fillAmount);
          this.recordFill(sellOrder.id, fillAmount);
          buyRemaining -= fillAmount;
          this.lastMatchPrice = matchPrice;
          this.matchCount++;

          console.log(`[Engine] MATCH: Buy#${buyOrder.id} @ $${buyOrder.price.toFixed(8)} <-> Sell#${sellOrder.id} @ $${sellOrder.price.toFixed(8)} = ${fillAmount.toFixed(6)} @ $${matchPrice.toFixed(8)}`);
        }
      }
    }

    console.log(`[Engine] ${this.tokenSymbol}: Found ${matches.length} matches`);
    return matches;
  }

  private getRemainingAmount(order: OrderData): number {
    const additionalFill = this.fillState.get(order.id) || 0;
    return Math.max(0, order.amount - order.filled_amount - additionalFill);
  }

  private recordFill(orderId: number, amount: number) {
    const current = this.fillState.get(orderId) || 0;
    this.fillState.set(orderId, current + amount);
  }

  getLastPrice(): number {
    return this.lastMatchPrice;
  }

  getMatchCount(): number {
    return this.matchCount;
  }

  getFillState(): Map<number, number> {
    return this.fillState;
  }
}

// ============== MAIN HANDLER ==============
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  try {
    const startTime = Date.now();
    let body: any = {};
    
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const targetTokenId = body.tokenId;
    console.log(`[Trading Engine] Starting cycle, target: ${targetTokenId || 'all tokens'}`);

    // Get active tokens (status: active OR listed)
    let tokenQuery = supabase
      .from('tokens')
      .select('id, symbol, current_price, total_supply, volume_24h, high_24h, low_24h')
      .in('status', ['active', 'listed']);
    
    if (targetTokenId) {
      tokenQuery = tokenQuery.eq('id', targetTokenId);
    }

    const { data: tokens, error: tokensError } = await tokenQuery.limit(CONFIG.PARALLEL_TOKEN_LIMIT);

    if (tokensError) {
      console.error('[Trading Engine] Token fetch error:', tokensError);
      throw tokensError;
    }

    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'No active tokens' 
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalMatches = 0;
    let totalTrades = 0;

    // Process each token
    for (const token of tokens) {
      try {
        const currentPrice = parseFloat(String(token.current_price || 0));
        if (currentPrice <= 0) {
          console.log(`[Engine] ${token.symbol}: Skipping - no price`);
          continue;
        }

        // Get ALL open buy orders for this token
        const { data: buyOrders, error: buyError } = await supabase
          .from('orders')
          .select('id, price, amount, filled_amount, user_id, is_bot, created_at, order_type, side')
          .eq('token_id', token.id)
          .eq('side', 'buy')
          .in('status', ['open', 'partial'])
          .order('price', { ascending: false })
          .limit(CONFIG.MAX_ORDERS_PER_SIDE);

        if (buyError) {
          console.error(`[Engine] ${token.symbol}: Buy orders fetch error:`, buyError);
          continue;
        }

        // Get ALL open sell orders for this token
        const { data: sellOrders, error: sellError } = await supabase
          .from('orders')
          .select('id, price, amount, filled_amount, user_id, is_bot, created_at, order_type, side')
          .eq('token_id', token.id)
          .eq('side', 'sell')
          .in('status', ['open', 'partial'])
          .order('price', { ascending: true })
          .limit(CONFIG.MAX_ORDERS_PER_SIDE);

        if (sellError) {
          console.error(`[Engine] ${token.symbol}: Sell orders fetch error:`, sellError);
          continue;
        }

        if (!buyOrders?.length || !sellOrders?.length) {
          console.log(`[Engine] ${token.symbol}: No matching orders (${buyOrders?.length || 0} buys, ${sellOrders?.length || 0} sells)`);
          continue;
        }

        // Parse orders
        const parsedBuys: OrderData[] = buyOrders.map(o => ({
          id: o.id,
          price: parseFloat(String(o.price || 0)),
          amount: parseFloat(String(o.amount || 0)),
          filled_amount: parseFloat(String(o.filled_amount || 0)),
          user_id: o.user_id || '',
          is_bot: o.is_bot || false,
          created_at: o.created_at || '',
          order_type: o.order_type || 'limit',
          side: o.side,
        }));

        const parsedSells: OrderData[] = sellOrders.map(o => ({
          id: o.id,
          price: parseFloat(String(o.price || 0)),
          amount: parseFloat(String(o.amount || 0)),
          filled_amount: parseFloat(String(o.filled_amount || 0)),
          user_id: o.user_id || '',
          is_bot: o.is_bot || false,
          created_at: o.created_at || '',
          order_type: o.order_type || 'limit',
          side: o.side,
        }));

        // Run matching engine
        const engine = new SimpleMatchingEngine(
          parsedBuys,
          parsedSells,
          currentPrice,
          token.symbol
        );

        const matches = engine.findMatches();
        
        if (matches.length === 0) {
          console.log(`[Engine] ${token.symbol}: No crossing orders`);
          continue;
        }

        totalMatches += matches.length;

        // Execute settlements
        let lastTradePrice = currentPrice;
        let totalVolume = 0;

        for (const match of matches) {
          try {
            const { trade, buyOrderId, sellOrderId, buyerIsBot, sellerIsBot } = match;

            // 1. Insert trade record
            const { error: tradeError } = await supabase.from('trades').insert({
              token_id: token.id,
              buyer_id: trade.buyer_id,
              seller_id: trade.seller_id,
              price: trade.price,
              amount: trade.amount,
              total: trade.total,
            });

            if (tradeError) {
              console.error(`[Engine] Trade insert error:`, tradeError);
              continue;
            }

            // 2. Update buy order
            const buyFillAmount = engine.getFillState().get(buyOrderId) || 0;
            const buyOrder = parsedBuys.find(o => o.id === buyOrderId);
            if (buyOrder) {
              const newFilled = buyOrder.filled_amount + buyFillAmount;
              const newStatus = newFilled >= buyOrder.amount - 0.00000001 ? 'filled' : 'partial';
              await supabase.from('orders').update({
                filled_amount: newFilled,
                status: newStatus,
              }).eq('id', buyOrderId);
            }

            // 3. Update sell order
            const sellFillAmount = engine.getFillState().get(sellOrderId) || 0;
            const sellOrder = parsedSells.find(o => o.id === sellOrderId);
            if (sellOrder) {
              const newFilled = sellOrder.filled_amount + sellFillAmount;
              const newStatus = newFilled >= sellOrder.amount - 0.00000001 ? 'filled' : 'partial';
              await supabase.from('orders').update({
                filled_amount: newFilled,
                status: newStatus,
              }).eq('id', sellOrderId);
            }

            // 4. Update seller balance (gets USDT)
            if (!sellerIsBot) {
              const { data: sellerProfile } = await supabase
                .from('profiles')
                .select('balance')
                .eq('id', trade.seller_id)
                .single();

              if (sellerProfile) {
                await supabase.from('profiles').update({
                  balance: parseFloat(String(sellerProfile.balance || 0)) + trade.total
                }).eq('id', trade.seller_id);
              }
            }

            // 5. Update buyer holdings (gets tokens)
            if (!buyerIsBot) {
              const { data: buyerHolding } = await supabase
                .from('holdings')
                .select('amount, buy_price')
                .eq('user_id', trade.buyer_id)
                .eq('token_id', token.id)
                .single();

              const currentAmount = buyerHolding ? parseFloat(String(buyerHolding.amount || 0)) : 0;
              const currentBuyPrice = buyerHolding ? parseFloat(String(buyerHolding.buy_price || 0)) : 0;
              const newAmount = currentAmount + trade.amount;
              const newBuyPrice = currentAmount > 0
                ? (currentAmount * currentBuyPrice + trade.amount * trade.price) / newAmount
                : trade.price;

              await supabase.from('holdings').upsert({
                user_id: trade.buyer_id,
                token_id: token.id,
                amount: newAmount,
                buy_price: newBuyPrice,
              }, { onConflict: 'user_id,token_id' });
            }

            // 6. Update seller holdings (loses tokens)
            if (!sellerIsBot) {
              const { data: sellerHolding } = await supabase
                .from('holdings')
                .select('amount')
                .eq('user_id', trade.seller_id)
                .eq('token_id', token.id)
                .single();

              if (sellerHolding) {
                const newAmount = parseFloat(String(sellerHolding.amount || 0)) - trade.amount;
                if (newAmount > 0.00000001) {
                  await supabase.from('holdings').update({
                    amount: newAmount
                  }).eq('user_id', trade.seller_id).eq('token_id', token.id);
                } else {
                  await supabase.from('holdings').delete()
                    .eq('user_id', trade.seller_id)
                    .eq('token_id', token.id);
                }
              }
            }

            lastTradePrice = trade.price;
            totalVolume += trade.total;
            totalTrades++;

            console.log(`[Engine] ${token.symbol}: Trade executed - ${trade.amount.toFixed(6)} @ $${trade.price.toFixed(8)}`);

          } catch (matchError) {
            console.error(`[Engine] Match execution error:`, matchError);
          }
        }

        // Update token price and stats
        if (totalTrades > 0) {
          const totalSupply = parseFloat(String(token.total_supply || 0));
          const currentHigh = parseFloat(String(token.high_24h || lastTradePrice));
          const currentLow = parseFloat(String(token.low_24h || lastTradePrice)) || lastTradePrice;

          await supabase.from('tokens').update({
            current_price: lastTradePrice,
            market_cap: lastTradePrice * totalSupply,
            volume_24h: parseFloat(String(token.volume_24h || 0)) + totalVolume,
            high_24h: Math.max(currentHigh, lastTradePrice),
            low_24h: Math.min(currentLow, lastTradePrice),
          }).eq('id', token.id);

          console.log(`[Engine] ${token.symbol}: Updated price to $${lastTradePrice.toFixed(8)}`);
        }

      } catch (tokenError) {
        console.error(`[Engine] Token ${token.symbol} processing error:`, tokenError);
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[Trading Engine] Completed: ${totalMatches} matches, ${totalTrades} trades in ${duration}ms`);

    return new Response(JSON.stringify({ 
      success: true,
      matches: totalMatches,
      trades: totalTrades,
      duration: `${duration}ms`
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Trading Engine] Fatal error:', errorMessage);
    return new Response(JSON.stringify({ 
      success: false, 
      error: errorMessage 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
