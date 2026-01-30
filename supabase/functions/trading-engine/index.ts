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

// ============== PROGRESSIVE PRICE DISCOVERY CONFIG ==============
const CONFIG = {
  // Tick size for price rounding (0.0010)
  TICK_SIZE: 0.0010,
  PRICE_DECIMALS: 4,
  
  // Price safety - ANTI-MANIPULATION
  MAX_SINGLE_ORDER_IMPACT: 0.02,   // Max 2% price impact per single order
  MAX_CUMULATIVE_IMPACT: 0.05,     // Max 5% cumulative impact per cycle
  PRICE_STEP_LIMIT: 0.005,         // Max 0.5% price step between fills
  MIN_PRICE: 0.00000001,
  
  // Progressive fill settings
  FILL_PRIORITY_LEVELS: 10,        // Fill through 10 price levels max
  MIN_LIQUIDITY_RATIO: 0.1,        // Minimum 10% of order must be fillable
  
  // Performance tuning
  BATCH_SIZE: 25,
  MAX_ORDERS_PER_SIDE: 100,
  MIN_MATCH_AMOUNT: 0.00000001,
  
  // Parallel execution
  PARALLEL_TOKEN_LIMIT: 3,
};

// ============== TICK SIZE UTILITIES ==============
function roundToTick(price: number): number {
  if (price <= 0) return 0;
  return Math.round(price / CONFIG.TICK_SIZE) * CONFIG.TICK_SIZE;
}

function isValidTickPrice(price: number): boolean {
  if (price <= 0) return false;
  const remainder = price % CONFIG.TICK_SIZE;
  return remainder < 0.0000001 || remainder > CONFIG.TICK_SIZE - 0.0000001;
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

interface OrderData {
  id: number;
  price: number;
  amount: number;
  filled_amount: number;
  user_id: string;
}

// ============== PROGRESSIVE MATCHING ENGINE ==============
class ProgressiveMatchingEngine {
  private fillState = new Map<number, number>();
  private priceMovement = 0; // Track cumulative price movement
  private lastMatchPrice: number;
  
  constructor(
    private buyOrders: OrderData[],
    private sellOrders: OrderData[],
    private currentPrice: number
  ) {
    this.lastMatchPrice = currentPrice;
  }
  
  // Progressive matching - fills through price levels gradually
  findMatches(): MatchResult[] {
    const matches: MatchResult[] = [];
    
    // Sort sell orders by price (lowest first) - best prices first
    const sortedSells = [...this.sellOrders].sort((a, b) => a.price - b.price);
    
    for (const buyOrder of this.buyOrders) {
      const buyRemaining = this.getRemainingAmount(buyOrder);
      if (buyRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      let remainingToBuy = buyRemaining;
      let orderPriceImpact = 0;
      
      // Progressive fill through price levels
      for (const sellOrder of sortedSells) {
        if (remainingToBuy < CONFIG.MIN_MATCH_AMOUNT) break;
        
        // Price check - buyer must be willing to pay seller's price
        if (buyOrder.price < sellOrder.price) continue;
        
        // No self-trading for real users
        if (this.isSelfTrade(buyOrder.user_id, sellOrder.user_id)) continue;
        
        const sellRemaining = this.getRemainingAmount(sellOrder);
        if (sellRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
        
        // ====== PROGRESSIVE PRICE PROTECTION ======
        
        // Check if this fill would cause too large a price step
        const priceStep = this.currentPrice > 0 
          ? Math.abs(sellOrder.price - this.lastMatchPrice) / this.currentPrice 
          : 0;
        
        if (priceStep > CONFIG.PRICE_STEP_LIMIT && matches.length > 0) {
          // Skip this level - too big of a jump
          console.log(`[Engine] Skipping price level ${sellOrder.price} - step too large (${(priceStep * 100).toFixed(2)}%)`);
          continue;
        }
        
        // Check cumulative impact
        const potentialNewImpact = this.currentPrice > 0
          ? Math.abs(sellOrder.price - this.currentPrice) / this.currentPrice
          : 0;
        
        if (this.priceMovement + potentialNewImpact > CONFIG.MAX_CUMULATIVE_IMPACT) {
          console.log(`[Engine] Cumulative impact limit reached (${(this.priceMovement * 100).toFixed(2)}%)`);
          break; // Stop matching this order - cumulative limit reached
        }
        
        // Check single order impact limit
        const newOrderImpact = this.currentPrice > 0
          ? Math.abs(sellOrder.price - this.currentPrice) / this.currentPrice
          : 0;
        
        if (orderPriceImpact + newOrderImpact > CONFIG.MAX_SINGLE_ORDER_IMPACT) {
          console.log(`[Engine] Single order impact limit for order ${buyOrder.id}`);
          break; // This order has moved price enough
        }
        
        // ====== EXECUTE MATCH ======
        const matchAmount = Math.min(remainingToBuy, sellRemaining);
        // Round match price to tick size
        const matchPrice = roundToTick(sellOrder.price);
        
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
          buyerIsBot: VIRTUAL_BOT_IDS.has(buyOrder.user_id),
          sellerIsBot: VIRTUAL_BOT_IDS.has(sellOrder.user_id),
        });
        
        // Update tracking
        this.fillState.set(buyOrder.id, (this.fillState.get(buyOrder.id) || 0) + matchAmount);
        this.fillState.set(sellOrder.id, (this.fillState.get(sellOrder.id) || 0) + matchAmount);
        remainingToBuy -= matchAmount;
        
        // Update price movement tracking
        orderPriceImpact += newOrderImpact;
        this.priceMovement = Math.max(this.priceMovement, potentialNewImpact);
        this.lastMatchPrice = matchPrice;
      }
    }
    
    return matches;
  }
  
  private getRemainingAmount(order: OrderData): number {
    const additionalFill = this.fillState.get(order.id) || 0;
    return order.amount - order.filled_amount - additionalFill;
  }
  
  private isSelfTrade(buyerId: string, sellerId: string): boolean {
    return buyerId === sellerId && !VIRTUAL_BOT_IDS.has(buyerId);
  }
  
  getLastPrice(): number {
    return this.lastMatchPrice;
  }
  
  getTotalPriceImpact(): number {
    return this.priceMovement;
  }
}

// ============== BATCH SETTLEMENT ENGINE ==============
class SettlementEngine {
  private balanceUpdates = new Map<string, number>();
  private holdingUpdates = new Map<string, { tokenId: string; amount: number; price: number }>();
  
  constructor(
    private supabase: any,
    private tokenId: string
  ) {}
  
  // Queue balance and holding changes
  queueSettlement(match: MatchResult) {
    const { trade, buyerIsBot, sellerIsBot } = match;
    
    // Seller receives USD
    if (!sellerIsBot) {
      const current = this.balanceUpdates.get(trade.seller_id) || 0;
      this.balanceUpdates.set(trade.seller_id, current + trade.total);
      
      // Queue holding reduction
      const holdingKey = `${trade.seller_id}:sell`;
      const existing = this.holdingUpdates.get(holdingKey) || { tokenId: this.tokenId, amount: 0, price: 0 };
      existing.amount -= trade.amount;
      this.holdingUpdates.set(holdingKey, existing);
    }
    
    // Buyer receives tokens (balance already deducted on order placement)
    if (!buyerIsBot) {
      const holdingKey = `${trade.buyer_id}:buy`;
      const existing = this.holdingUpdates.get(holdingKey) || { tokenId: this.tokenId, amount: 0, price: 0 };
      existing.amount += trade.amount;
      existing.price = trade.price; // Use latest price for avg calculation
      this.holdingUpdates.set(holdingKey, existing);
    }
  }
  
  // Execute all settlements in parallel batches
  async executeSettlements(): Promise<void> {
    const promises: Promise<any>[] = [];
    
    // Process balance updates
    for (const [userId, amount] of this.balanceUpdates) {
      if (amount === 0) continue;
      promises.push(this.updateBalance(userId, amount));
    }
    
    // Process holding updates
    for (const [key, update] of this.holdingUpdates) {
      if (update.amount === 0) continue;
      const [userId, type] = key.split(':');
      if (type === 'sell') {
        promises.push(this.reduceHolding(userId, update.amount));
      } else {
        promises.push(this.addHolding(userId, update.amount, update.price));
      }
    }
    
    // Execute in parallel batches
    const batchSize = 10;
    for (let i = 0; i < promises.length; i += batchSize) {
      const batch = promises.slice(i, i + batchSize);
      await Promise.all(batch);
    }
  }
  
  private async updateBalance(userId: string, amount: number) {
    const { data: profile } = await this.supabase
      .from('profiles')
      .select('balance')
      .eq('id', userId)
      .single();
    
    if (profile) {
      await this.supabase
        .from('profiles')
        .update({ balance: parseFloat(String(profile.balance || 0)) + amount })
        .eq('id', userId);
    }
  }
  
  private async reduceHolding(userId: string, amount: number) {
    const { data: holding } = await this.supabase
      .from('holdings')
      .select('*')
      .eq('user_id', userId)
      .eq('token_id', this.tokenId)
      .maybeSingle();
    
    if (holding) {
      const newAmount = parseFloat(String(holding.amount)) + amount; // amount is negative
      if (newAmount > 0.00000001) {
        await this.supabase.from('holdings').update({ amount: newAmount }).eq('id', holding.id);
      } else {
        await this.supabase.from('holdings').delete().eq('id', holding.id);
      }
    }
  }
  
  private async addHolding(userId: string, amount: number, price: number) {
    const { data: holding } = await this.supabase
      .from('holdings')
      .select('*')
      .eq('user_id', userId)
      .eq('token_id', this.tokenId)
      .maybeSingle();
    
    if (holding) {
      const currentAmount = parseFloat(String(holding.amount));
      const currentBuyPrice = parseFloat(String(holding.buy_price || price));
      const newAvgPrice = (currentAmount * currentBuyPrice + amount * price) / (currentAmount + amount);
      
      await this.supabase
        .from('holdings')
        .update({ amount: currentAmount + amount, buy_price: newAvgPrice })
        .eq('id', holding.id);
    } else {
      await this.supabase.from('holdings').insert({
        user_id: userId,
        token_id: this.tokenId,
        amount,
        buy_price: price,
      });
    }
  }
}

// ============== TOKEN PROCESSOR ==============
async function processToken(supabase: any, token: any): Promise<number> {
  console.log(`[Engine] Processing ${token.symbol}`);
  
  // Fetch orders in parallel
  const [buyResult, sellResult] = await Promise.all([
    supabase
      .from('orders')
      .select('id, price, amount, filled_amount, user_id')
      .eq('token_id', token.id)
      .eq('side', 'buy')
      .in('status', ['open', 'partial'])
      .order('price', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(CONFIG.MAX_ORDERS_PER_SIDE),
    supabase
      .from('orders')
      .select('id, price, amount, filled_amount, user_id')
      .eq('token_id', token.id)
      .eq('side', 'sell')
      .in('status', ['open', 'partial'])
      .order('price', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(CONFIG.MAX_ORDERS_PER_SIDE),
  ]);
  
  const buyOrders = (buyResult.data || []).map((o: any) => ({
    id: o.id,
    // Round price to tick size
    price: roundToTick(parseFloat(String(o.price || 0))),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
  }));
  
  const sellOrders = (sellResult.data || []).map((o: any) => ({
    id: o.id,
    // Round price to tick size
    price: roundToTick(parseFloat(String(o.price || 0))),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
  }));
  
  if (!buyOrders.length || !sellOrders.length) {
    console.log(`[Engine] ${token.symbol}: No matching opportunities`);
    return 0;
  }
  
  // Run progressive matching engine
  const currentPrice = parseFloat(String(token.current_price || 0));
  const engine = new ProgressiveMatchingEngine(buyOrders, sellOrders, currentPrice);
  const matches = engine.findMatches();
  
  if (matches.length === 0) {
    console.log(`[Engine] ${token.symbol}: No matches found`);
    return 0;
  }
  
  const priceImpact = engine.getTotalPriceImpact();
  console.log(`[Engine] ${token.symbol}: Found ${matches.length} matches, price impact: ${(priceImpact * 100).toFixed(2)}%`);
  
  // Initialize settlement engine
  const settlement = new SettlementEngine(supabase, token.id);
  
  // Process matches in batches
  const trades: any[] = [];
  const orderUpdates: { id: number; filled: number; amount: number }[] = [];
  let lastTradePrice = roundToTick(engine.getLastPrice()); // Use engine's tracked price, tick aligned
  let totalVolume = 0;
  const cumulativeFills = new Map<number, number>();
  
  for (const match of matches) {
    // Queue for settlement
    settlement.queueSettlement(match);
    
    // Record trade (skip bot-to-bot)
    if (!match.buyerIsBot || !match.sellerIsBot) {
      trades.push({
        token_id: token.id,
        buyer_id: match.trade.buyer_id,
        seller_id: match.trade.seller_id,
        price: match.trade.price,
        amount: match.trade.amount,
        total: match.trade.total,
      });
    }
    
    // Track order fills
    const buyPrev = cumulativeFills.get(match.buyOrderId) || 0;
    cumulativeFills.set(match.buyOrderId, buyPrev + match.trade.amount);
    
    const sellPrev = cumulativeFills.get(match.sellOrderId) || 0;
    cumulativeFills.set(match.sellOrderId, sellPrev + match.trade.amount);
    
    // Track order fills with tick-aligned price
    lastTradePrice = roundToTick(match.trade.price);
    totalVolume += match.trade.total;
  }
  
  // Batch insert trades
  if (trades.length > 0) {
    for (let i = 0; i < trades.length; i += CONFIG.BATCH_SIZE) {
      const batch = trades.slice(i, i + CONFIG.BATCH_SIZE);
      await supabase.from('trades').insert(batch);
    }
  }
  
  // Update orders with cumulative fills
  const orderFillPromises: Promise<any>[] = [];
  for (const [orderId, fillAmount] of cumulativeFills) {
    const originalOrder = [...buyOrders, ...sellOrders].find(o => o.id === orderId);
    if (!originalOrder) continue;
    
    const newFilled = originalOrder.filled_amount + fillAmount;
    const status = newFilled >= originalOrder.amount - 0.00000001 ? 'filled' : 'partial';
    
    orderFillPromises.push(
      supabase
        .from('orders')
        .update({ filled_amount: newFilled, status })
        .eq('id', orderId)
    );
  }
  
  // Execute order updates in parallel
  await Promise.all(orderFillPromises);
  
  // Execute settlements
  await settlement.executeSettlements();
  
  // Update token price and stats
  const marketCap = lastTradePrice * parseFloat(String(token.total_supply || 0));
  const currentHigh = parseFloat(String(token.high_24h || 0));
  const currentLow = parseFloat(String(token.low_24h || 0));
  const openPrice = parseFloat(String(token.open_24h || lastTradePrice));
  const priceChange = openPrice > 0 ? ((lastTradePrice - openPrice) / openPrice) * 100 : 0;
  
  await supabase
    .from('tokens')
    .update({
      current_price: lastTradePrice,
      market_price: lastTradePrice,
      market_cap: marketCap,
      volume_24h: parseFloat(String(token.volume_24h || 0)) + totalVolume,
      high_24h: currentHigh > 0 ? Math.max(currentHigh, lastTradePrice) : lastTradePrice,
      low_24h: currentLow > 0 ? Math.min(currentLow, lastTradePrice) : lastTradePrice,
      price_change_24h: priceChange,
    })
    .eq('id', token.id);
  
  console.log(`[Engine] ${token.symbol}: Executed ${matches.length} matches, last price $${lastTradePrice.toFixed(6)}`);
  
  return matches.length;
}

// ============== MAIN HANDLER ==============
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const startTime = Date.now();
  
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    const { data: tokens } = await supabase
      .from('tokens')
      .select('*')
      .eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Process tokens in parallel batches
    let totalMatches = 0;
    
    for (let i = 0; i < tokens.length; i += CONFIG.PARALLEL_TOKEN_LIMIT) {
      const batch = tokens.slice(i, i + CONFIG.PARALLEL_TOKEN_LIMIT);
      const results = await Promise.all(
        batch.map(token => processToken(supabase, token).catch(err => {
          console.error(`[Engine] Error processing ${token.symbol}:`, err);
          return 0;
        }))
      );
      totalMatches += results.reduce((sum, r) => sum + r, 0);
    }

    const duration = Date.now() - startTime;
    console.log(`[Engine] Complete: ${totalMatches} matches in ${duration}ms`);

    return new Response(JSON.stringify({ 
      success: true, 
      matches: totalMatches,
      duration_ms: duration,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    
  } catch (error) {
    console.error('[Engine] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
