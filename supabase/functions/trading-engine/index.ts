import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs
const VIRTUAL_BOT_IDS = [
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
];

const VIRTUAL_BOT_IDS_SET = new Set(VIRTUAL_BOT_IDS);

// ============== ANTI-MANIPULATION MATCHING ENGINE CONFIG ==============
// CRITICAL: Keep limits in sync with atomic_match_order RPC function
// These are DEFAULT values - can be overridden by admin_settings
let CONFIG = {
  // HARD price protection - prevents pump/dump (default 3% - widened for better matching)
  MAX_PRICE_IMPACT: 0.03,             // Will be updated from admin_settings
  PRICE_BAND_PERCENT: 0.03,           // Price band for limit-limit matching (widened from 2%)
  MIN_PRICE: 0.00000001,
  MIN_SPREAD_PERCENT: 0.003,          // 0.3% default min spread
  
  // Matching algorithm settings
  PRICE_TIME_PRIORITY: true,
  PRO_RATA_ENABLED: false,
  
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
  
  // Flash Liquidity settings
  FLASH_LIQUIDITY_ENABLED: true,
  PARTIAL_FILL_MODE: true,
};

// ============== ADMIN SETTINGS LOADER ==============
interface MarketStabilitySettings {
  maxPriceImpactPercent: number;
  minSpreadPercent: number;
  flashLiquidityEnabled: boolean;
  partialFillMode: boolean;
}

async function loadAdminSettings(supabase: any): Promise<void> {
  try {
    const { data } = await supabase
      .from('admin_settings')
      .select('setting_value')
      .eq('setting_key', 'market_stability')
      .single();
    
    if (data?.setting_value) {
      const settings = data.setting_value as MarketStabilitySettings;
      CONFIG.MAX_PRICE_IMPACT = (settings.maxPriceImpactPercent || 2) / 100;
      CONFIG.PRICE_BAND_PERCENT = CONFIG.MAX_PRICE_IMPACT;
      CONFIG.MIN_SPREAD_PERCENT = (settings.minSpreadPercent || 0.3) / 100;
      CONFIG.FLASH_LIQUIDITY_ENABLED = settings.flashLiquidityEnabled ?? true;
      CONFIG.PARTIAL_FILL_MODE = settings.partialFillMode ?? true;
      console.log(`[Trading Engine] Loaded admin settings: maxImpact=${CONFIG.MAX_PRICE_IMPACT * 100}%, minSpread=${CONFIG.MIN_SPREAD_PERCENT * 100}%, flashLiquidity=${CONFIG.FLASH_LIQUIDITY_ENABLED}`);
    }
  } catch (error) {
    console.log('[Trading Engine] Using default config (admin settings not found)');
  }
}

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
   * Calculate orderbook mid-price for better matching accuracy
   */
  private calculateOrderbookMid(): number {
    const bestBid = this.buyOrders.length > 0 
      ? Math.max(...this.buyOrders.map(o => o.price)) 
      : 0;
    const bestAsk = this.sellOrders.length > 0 
      ? Math.min(...this.sellOrders.map(o => o.price)) 
      : 0;
    
    if (bestBid > 0 && bestAsk > 0) {
      return (bestBid + bestAsk) / 2;
    }
    return bestAsk > 0 ? bestAsk : (bestBid > 0 ? bestBid : this.currentPrice);
  }

  /**
   * PROTECTED MATCHING: Buy price >= Sell price = MATCH
   * WITH 3% PRICE BAND PROTECTION to prevent pump/dump manipulation
   * Uses orderbook-derived mid price for more accurate matching
   */
  findMatches(): MatchResult[] {
    const matches: MatchResult[] = [];
    
    // Use orderbook mid-price for better matching (not stale current_price)
    const orderbookMid = this.calculateOrderbookMid();
    const matchingPrice = orderbookMid > 0 ? orderbookMid : this.currentPrice;
    
    // Calculate 3% price protection bounds (widened from 2%)
    const maxAllowedPrice = matchingPrice * (1 + CONFIG.MAX_PRICE_IMPACT);
    const minAllowedPrice = matchingPrice * (1 - CONFIG.MAX_PRICE_IMPACT);
    
    console.log(`[Engine] ${this.tokenSymbol}: 3% Price band: $${minAllowedPrice.toFixed(8)} - $${maxAllowedPrice.toFixed(8)} (orderbookMid: $${matchingPrice.toFixed(8)}, tokenPrice: $${this.currentPrice.toFixed(8)})`);
    
    // Sort: Buy orders by price DESC (highest first), Sell orders by price ASC (lowest first)
    const sortedBuys = [...this.buyOrders]
      .filter(o => {
        const remaining = this.getRemainingAmount(o);
        // ANTI-MANIPULATION: Only include buy orders within 3% of orderbook mid
        const withinBand = o.price <= maxAllowedPrice && o.price >= minAllowedPrice;
        return remaining > CONFIG.MIN_MATCH_AMOUNT && withinBand;
      })
      .sort((a, b) => {
        // Real users first, then by price
        const aIsReal = !VIRTUAL_BOT_IDS_SET.has(a.user_id);
        const bIsReal = !VIRTUAL_BOT_IDS_SET.has(b.user_id);
        if (aIsReal !== bIsReal) return aIsReal ? -1 : 1;
        return b.price - a.price; // Highest price first
      });

    const sortedSells = [...this.sellOrders]
      .filter(o => {
        const remaining = this.getRemainingAmount(o);
        // ANTI-MANIPULATION: Only include sell orders within 3% of orderbook mid
        const withinBand = o.price <= maxAllowedPrice && o.price >= minAllowedPrice;
        return remaining > CONFIG.MIN_MATCH_AMOUNT && withinBand;
      })
      .sort((a, b) => {
        const aIsReal = !VIRTUAL_BOT_IDS_SET.has(a.user_id);
        const bIsReal = !VIRTUAL_BOT_IDS_SET.has(b.user_id);
        if (aIsReal !== bIsReal) return aIsReal ? -1 : 1;
        return a.price - b.price; // Lowest price first
      });

    if (sortedBuys.length === 0 || sortedSells.length === 0) {
      console.log(`[Engine] ${this.tokenSymbol}: No orders within 3% band to match`);
      return matches;
    }

    console.log(`[Engine] ${this.tokenSymbol}: ${sortedBuys.length} buys, ${sortedSells.length} sells within 3% band`);
    console.log(`[Engine] ${this.tokenSymbol}: Best bid: $${sortedBuys[0]?.price.toFixed(8)}, Best ask: $${sortedSells[0]?.price.toFixed(8)}`);

    // Track cumulative price movement to prevent exceeding 2% in a single cycle
    let cumulativePriceMove = 0;
    
    // Match ALL crossing orders within 2% band
    for (const buyOrder of sortedBuys) {
      let buyRemaining = this.getRemainingAmount(buyOrder);
      if (buyRemaining <= CONFIG.MIN_MATCH_AMOUNT) continue;

      for (const sellOrder of sortedSells) {
        if (buyRemaining <= CONFIG.MIN_MATCH_AMOUNT) break;

        const sellRemaining = this.getRemainingAmount(sellOrder);
        if (sellRemaining <= CONFIG.MIN_MATCH_AMOUNT) continue;

        // CORE MATCHING CONDITION: Buyer willing to pay >= Seller asking
        if (buyOrder.price >= sellOrder.price) {
          // No self-trading (except for bots)
          if (buyOrder.user_id === sellOrder.user_id && !VIRTUAL_BOT_IDS_SET.has(buyOrder.user_id)) {
            continue;
          }

          // Execute at the SELLER'S price (maker price - better for buyer)
          const matchPrice = sellOrder.price;
          
          // Check cumulative price impact
          const priceMove = Math.abs(matchPrice - this.lastMatchPrice) / matchingPrice;
          if (cumulativePriceMove + priceMove > CONFIG.MAX_PRICE_IMPACT) {
            console.log(`[Engine] ${this.tokenSymbol}: Stopping - would exceed 3% cumulative impact`);
            break;
          }
          
          const fillAmount = Math.min(buyRemaining, sellRemaining);

          if (fillAmount < CONFIG.PARTIAL_FILL_MIN) continue;

          const buyerIsBot = VIRTUAL_BOT_IDS_SET.has(buyOrder.user_id);
          const sellerIsBot = VIRTUAL_BOT_IDS_SET.has(sellOrder.user_id);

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
          cumulativePriceMove += priceMove;
          this.lastMatchPrice = matchPrice;
          this.matchCount++;

          console.log(`[Engine] MATCH: Buy#${buyOrder.id} @ $${buyOrder.price.toFixed(8)} <-> Sell#${sellOrder.id} @ $${sellOrder.price.toFixed(8)} = ${fillAmount.toFixed(6)} @ $${matchPrice.toFixed(8)}`);
        }
      }
    }

    console.log(`[Engine] ${this.tokenSymbol}: Found ${matches.length} matches within 3% band`);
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

// ============== INSTANT LIQUIDITY REFILL GENERATOR ==============
// Injects immediate bot orders after real user trades to keep orderbook liquid
function generateInstantRefillOrders(
  tokenId: string,
  lastPrice: number,
  count: number
): Array<{
  token_id: string;
  user_id: string;
  side: string;
  order_type: string;
  price: number;
  amount: number;
  filled_amount: number;
  is_bot: boolean;
  status: string;
}> {
  const orders: Array<{
    token_id: string;
    user_id: string;
    side: string;
    order_type: string;
    price: number;
    amount: number;
    filled_amount: number;
    is_bot: boolean;
    status: string;
  }> = [];
  
  const halfCount = Math.ceil(count / 2);
  
  for (let i = 0; i < halfCount; i++) {
    // Spread from 0.2% to 1% from mid price
    const spreadPercent = 0.002 + (i * 0.002);
    
    // Generate random order sizes between $15-75 (pool-aware sizing handled by smart-market-maker)
    const buySize = 15 + Math.random() * 60;
    const sellSize = 15 + Math.random() * 60;
    
    // Buy order - below current price
    const buyPrice = lastPrice * (1 - spreadPercent);
    const buyBotIdx = i % VIRTUAL_BOT_IDS.length;
    orders.push({
      token_id: tokenId,
      user_id: VIRTUAL_BOT_IDS[buyBotIdx],
      side: 'buy',
      order_type: 'limit',
      price: buyPrice,
      amount: buySize / buyPrice,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
    
    // Sell order - above current price
    const sellPrice = lastPrice * (1 + spreadPercent);
    const sellBotIdx = (i + 5) % VIRTUAL_BOT_IDS.length;
    orders.push({
      token_id: tokenId,
      user_id: VIRTUAL_BOT_IDS[sellBotIdx],
      side: 'sell',
      order_type: 'limit',
      price: sellPrice,
      amount: sellSize / sellPrice,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
  }
  
  return orders;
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

    // Load admin settings first
    await loadAdminSettings(supabase);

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

        // ============ FLASH LIQUIDITY INJECTION ============
        // If orderbook is thin, inject liquidity from bot pools
        if (CONFIG.FLASH_LIQUIDITY_ENABLED) {
          const buyLiquidity = buyOrders?.reduce((sum, o) => sum + (parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || 0))), 0) || 0;
          const sellLiquidity = sellOrders?.reduce((sum, o) => sum + (parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || 0))), 0) || 0;
          
          const totalLiquidity = (buyLiquidity + sellLiquidity) * currentPrice;
          const MIN_LIQUIDITY_USD = 500; // Minimum $500 liquidity required
          
          if (totalLiquidity < MIN_LIQUIDITY_USD) {
            console.log(`[Engine] ${token.symbol}: Thin orderbook ($${totalLiquidity.toFixed(0)}), injecting flash liquidity`);
            
            // Call flash liquidity injection
            try {
              await supabase.rpc('inject_flash_liquidity', {
                p_token_id: token.id,
                p_side: buyLiquidity < sellLiquidity ? 'sell' : 'buy',
                p_target_price: currentPrice,
                p_amount: 100 / currentPrice, // Inject ~$100 worth
                p_max_impact_percent: CONFIG.MAX_PRICE_IMPACT
              });
            } catch (injErr) {
              console.log(`[Engine] Flash liquidity injection skipped: ${injErr}`);
            }
          }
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
          
          // ============== INSTANT LIQUIDITY REFILL ==============
          // After matches consumed liquidity, immediately inject replacement bot orders
          // This prevents orderbook from being empty between market maker cycles
          const filledBuyCount = matches.filter(m => !m.buyerIsBot).length;
          const filledSellCount = matches.filter(m => !m.sellerIsBot).length;
          
          // If real user trades consumed liquidity, refill immediately
          if (filledBuyCount > 0 || filledSellCount > 0) {
            const refillCount = Math.max(filledBuyCount, filledSellCount) * 2 + 4; // 2x replacement + 4 base
            const refillOrders = generateInstantRefillOrders(
              token.id,
              lastTradePrice,
              Math.min(refillCount, 12) // Max 12 orders per refill
            );
            
            if (refillOrders.length > 0) {
              const { error: refillError } = await supabase.from('orders').insert(refillOrders);
              if (!refillError) {
                console.log(`[Engine] ${token.symbol}: Instant refill - injected ${refillOrders.length} bot orders after ${filledBuyCount + filledSellCount} real user trades`);
              } else {
                console.log(`[Engine] ${token.symbol}: Refill insert failed:`, refillError.message);
              }
            }
          }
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
