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

// ============== ADVANCED MATCHING ENGINE CONFIG ==============
const CONFIG = {
  // Price protection - tight but realistic limits
  MAX_SINGLE_TRADE_IMPACT: 0.005,    // Max 0.5% price impact per single trade
  MAX_CUMULATIVE_IMPACT: 0.02,       // Max 2% cumulative impact per cycle
  PRICE_BAND_PERCENT: 0.05,          // 5% price band from market price
  MIN_PRICE: 0.00000001,
  
  // Matching algorithm settings
  PRICE_TIME_PRIORITY: true,         // FIFO within same price level
  PRO_RATA_ENABLED: true,            // Share fills among same-price orders
  PRO_RATA_MIN_AMOUNT: 100,          // Min order size for pro-rata
  
  // Performance tuning
  BATCH_SIZE: 50,
  MAX_ORDERS_PER_SIDE: 200,
  MIN_MATCH_AMOUNT: 0.00000001,
  PARALLEL_TOKEN_LIMIT: 5,
  
  // Execution quality
  BEST_EXECUTION: true,              // Always fill at best available price
  PARTIAL_FILL_MIN: 0.001,           // Minimum partial fill amount
  
  // Real user priority
  REAL_USER_PRIORITY_BOOST: 1.5,     // Real users get 50% priority boost
  
  // Slippage control
  MAX_SLIPPAGE_PERCENT: 0.03,        // 3% max slippage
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
  makerOrderId: number;
  takerOrderId: number;
}

interface PriceLevel {
  price: number;
  orders: OrderData[];
  totalAmount: number;
}

// ============== PRICE LEVEL AGGREGATOR ==============
class OrderBookAggregator {
  private buyLevels: Map<number, PriceLevel> = new Map();
  private sellLevels: Map<number, PriceLevel> = new Map();
  
  constructor(buyOrders: OrderData[], sellOrders: OrderData[]) {
    // Aggregate buy orders by price level
    for (const order of buyOrders) {
      const remaining = order.amount - order.filled_amount;
      if (remaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      const roundedPrice = this.roundPrice(order.price);
      if (!this.buyLevels.has(roundedPrice)) {
        this.buyLevels.set(roundedPrice, { price: roundedPrice, orders: [], totalAmount: 0 });
      }
      const level = this.buyLevels.get(roundedPrice)!;
      level.orders.push(order);
      level.totalAmount += remaining;
    }
    
    // Aggregate sell orders by price level
    for (const order of sellOrders) {
      const remaining = order.amount - order.filled_amount;
      if (remaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      const roundedPrice = this.roundPrice(order.price);
      if (!this.sellLevels.has(roundedPrice)) {
        this.sellLevels.set(roundedPrice, { price: roundedPrice, orders: [], totalAmount: 0 });
      }
      const level = this.sellLevels.get(roundedPrice)!;
      level.orders.push(order);
      level.totalAmount += remaining;
    }
    
    // Sort orders within each level by time (FIFO)
    for (const level of this.buyLevels.values()) {
      level.orders.sort((a, b) => {
        // Real users first, then by time
        const aIsReal = !VIRTUAL_BOT_IDS.has(a.user_id);
        const bIsReal = !VIRTUAL_BOT_IDS.has(b.user_id);
        if (aIsReal !== bIsReal) return aIsReal ? -1 : 1;
        return (a.created_at || '').localeCompare(b.created_at || '');
      });
    }
    
    for (const level of this.sellLevels.values()) {
      level.orders.sort((a, b) => {
        const aIsReal = !VIRTUAL_BOT_IDS.has(a.user_id);
        const bIsReal = !VIRTUAL_BOT_IDS.has(b.user_id);
        if (aIsReal !== bIsReal) return aIsReal ? -1 : 1;
        return (a.created_at || '').localeCompare(b.created_at || '');
      });
    }
  }
  
  private roundPrice(price: number): number {
    // Round to 8 decimal places for grouping
    return Math.round(price * 100000000) / 100000000;
  }
  
  // Get sorted buy levels (highest price first - best bids)
  getSortedBuyLevels(): PriceLevel[] {
    return Array.from(this.buyLevels.values())
      .sort((a, b) => b.price - a.price);
  }
  
  // Get sorted sell levels (lowest price first - best asks)
  getSortedSellLevels(): PriceLevel[] {
    return Array.from(this.sellLevels.values())
      .sort((a, b) => a.price - b.price);
  }
  
  getBestBid(): number {
    const levels = this.getSortedBuyLevels();
    return levels.length > 0 ? levels[0].price : 0;
  }
  
  getBestAsk(): number {
    const levels = this.getSortedSellLevels();
    return levels.length > 0 ? levels[0].price : Infinity;
  }
  
  getSpread(): number {
    const bestBid = this.getBestBid();
    const bestAsk = this.getBestAsk();
    if (bestBid === 0 || bestAsk === Infinity) return 0;
    return (bestAsk - bestBid) / bestBid;
  }
}

// ============== ADVANCED MATCHING ENGINE ==============
class AdvancedMatchingEngine {
  private fillState = new Map<number, number>();
  private cumulativeImpact = 0;
  private lastMatchPrice: number;
  private matchCount = 0;
  
  constructor(
    private orderBook: OrderBookAggregator,
    private currentPrice: number,
    private tokenSymbol: string
  ) {
    this.lastMatchPrice = currentPrice;
  }
  
  /**
   * Main matching algorithm with multiple strategies:
   * 1. Price-Time Priority (FIFO)
   * 2. Pro-Rata for large orders at same level
   * 3. Best Execution guarantee
   * 4. Real user priority
   */
  findMatches(): MatchResult[] {
    const matches: MatchResult[] = [];
    
    const buyLevels = this.orderBook.getSortedBuyLevels();
    const sellLevels = this.orderBook.getSortedSellLevels();
    
    if (buyLevels.length === 0 || sellLevels.length === 0) {
      return matches;
    }
    
    // Price band protection
    const maxPrice = this.currentPrice * (1 + CONFIG.PRICE_BAND_PERCENT);
    const minPrice = this.currentPrice * (1 - CONFIG.PRICE_BAND_PERCENT);
    
    console.log(`[Engine] ${this.tokenSymbol} Order book: ${buyLevels.length} bid levels, ${sellLevels.length} ask levels`);
    console.log(`[Engine] ${this.tokenSymbol} Best bid: ${this.orderBook.getBestBid().toFixed(6)}, Best ask: ${this.orderBook.getBestAsk().toFixed(6)}`);
    console.log(`[Engine] ${this.tokenSymbol} Spread: ${(this.orderBook.getSpread() * 100).toFixed(4)}%`);
    
    // Match at each overlapping price level
    for (const buyLevel of buyLevels) {
      if (this.cumulativeImpact >= CONFIG.MAX_CUMULATIVE_IMPACT) {
        console.log(`[Engine] ${this.tokenSymbol}: Cumulative impact limit reached`);
        break;
      }
      
      for (const sellLevel of sellLevels) {
        // Core matching condition: buyer willing to pay >= seller asking
        if (buyLevel.price < sellLevel.price) {
          // No more matches possible at this buy level
          break;
        }
        
        // Price band check
        const matchPrice = this.calculateMatchPrice(buyLevel.price, sellLevel.price);
        if (matchPrice > maxPrice || matchPrice < minPrice) {
          continue;
        }
        
        // Match orders at this crossing point
        const levelMatches = this.matchAtPriceLevel(
          buyLevel.orders,
          sellLevel.orders,
          matchPrice
        );
        
        matches.push(...levelMatches);
      }
    }
    
    return matches;
  }
  
  /**
   * Calculate the execution price for crossing orders
   * Uses maker price (passive order) for best execution
   */
  private calculateMatchPrice(buyPrice: number, sellPrice: number): number {
    // Use the price that was in the book first (maker price)
    // In this case, we use the sell (ask) price as the maker
    // This gives the buyer a better price
    return sellPrice;
  }
  
  /**
   * Match orders at a specific price level
   * Supports FIFO and Pro-Rata modes
   */
  private matchAtPriceLevel(
    buyOrders: OrderData[],
    sellOrders: OrderData[],
    matchPrice: number
  ): MatchResult[] {
    const matches: MatchResult[] = [];
    
    // Calculate total available on each side
    const totalBuyAvailable = buyOrders.reduce(
      (sum, o) => sum + this.getRemainingAmount(o), 0
    );
    const totalSellAvailable = sellOrders.reduce(
      (sum, o) => sum + this.getRemainingAmount(o), 0
    );
    
    // Determine if we should use pro-rata or FIFO
    const useProRata = CONFIG.PRO_RATA_ENABLED && 
      buyOrders.length > 1 && 
      totalBuyAvailable >= CONFIG.PRO_RATA_MIN_AMOUNT;
    
    if (useProRata) {
      return this.proRataMatch(buyOrders, sellOrders, matchPrice, totalSellAvailable);
    } else {
      return this.fifoMatch(buyOrders, sellOrders, matchPrice);
    }
  }
  
  /**
   * FIFO (First-In-First-Out) matching
   * Orders at same price are filled in time priority
   */
  private fifoMatch(
    buyOrders: OrderData[],
    sellOrders: OrderData[],
    matchPrice: number
  ): MatchResult[] {
    const matches: MatchResult[] = [];
    
    for (const buyOrder of buyOrders) {
      let buyRemaining = this.getRemainingAmount(buyOrder);
      if (buyRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      for (const sellOrder of sellOrders) {
        if (buyRemaining < CONFIG.MIN_MATCH_AMOUNT) break;
        
        const sellRemaining = this.getRemainingAmount(sellOrder);
        if (sellRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
        
        // No self-trading for real users
        if (this.isSelfTrade(buyOrder.user_id, sellOrder.user_id)) continue;
        
        // Check impact limits
        const impact = Math.abs(matchPrice - this.currentPrice) / this.currentPrice;
        if (impact > CONFIG.MAX_SINGLE_TRADE_IMPACT) continue;
        
        // Execute the match
        const fillAmount = Math.min(buyRemaining, sellRemaining);
        
        if (fillAmount < CONFIG.PARTIAL_FILL_MIN) continue;
        
        const match = this.createMatch(buyOrder, sellOrder, matchPrice, fillAmount);
        matches.push(match);
        
        // Update state
        this.recordFill(buyOrder.id, fillAmount);
        this.recordFill(sellOrder.id, fillAmount);
        buyRemaining -= fillAmount;
        
        this.cumulativeImpact += impact;
        this.lastMatchPrice = matchPrice;
        this.matchCount++;
      }
    }
    
    return matches;
  }
  
  /**
   * Pro-Rata matching
   * Distributes fills proportionally among orders at same price
   */
  private proRataMatch(
    buyOrders: OrderData[],
    sellOrders: OrderData[],
    matchPrice: number,
    totalSellAvailable: number
  ): MatchResult[] {
    const matches: MatchResult[] = [];
    
    // Calculate total buy remaining
    const totalBuyRemaining = buyOrders.reduce(
      (sum, o) => sum + this.getRemainingAmount(o), 0
    );
    
    // The total amount that can be matched
    const totalMatchable = Math.min(totalBuyRemaining, totalSellAvailable);
    
    if (totalMatchable < CONFIG.MIN_MATCH_AMOUNT) return matches;
    
    // Distribute to each buyer proportionally
    for (const buyOrder of buyOrders) {
      const buyRemaining = this.getRemainingAmount(buyOrder);
      if (buyRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      // This buyer's share of the total
      const share = buyRemaining / totalBuyRemaining;
      let allocatedAmount = totalMatchable * share;
      
      // Apply real user boost
      if (!VIRTUAL_BOT_IDS.has(buyOrder.user_id)) {
        allocatedAmount = Math.min(
          allocatedAmount * CONFIG.REAL_USER_PRIORITY_BOOST,
          buyRemaining
        );
      }
      
      if (allocatedAmount < CONFIG.PARTIAL_FILL_MIN) continue;
      
      // Match with sell orders
      let remainingAllocation = allocatedAmount;
      
      for (const sellOrder of sellOrders) {
        if (remainingAllocation < CONFIG.MIN_MATCH_AMOUNT) break;
        
        const sellRemaining = this.getRemainingAmount(sellOrder);
        if (sellRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
        
        if (this.isSelfTrade(buyOrder.user_id, sellOrder.user_id)) continue;
        
        const fillAmount = Math.min(remainingAllocation, sellRemaining);
        
        if (fillAmount < CONFIG.PARTIAL_FILL_MIN) continue;
        
        const match = this.createMatch(buyOrder, sellOrder, matchPrice, fillAmount);
        matches.push(match);
        
        this.recordFill(buyOrder.id, fillAmount);
        this.recordFill(sellOrder.id, fillAmount);
        remainingAllocation -= fillAmount;
        
        const impact = Math.abs(matchPrice - this.currentPrice) / this.currentPrice;
        this.cumulativeImpact += impact;
        this.lastMatchPrice = matchPrice;
        this.matchCount++;
      }
    }
    
    return matches;
  }
  
  private createMatch(
    buyOrder: OrderData,
    sellOrder: OrderData,
    price: number,
    amount: number
  ): MatchResult {
    const buyerIsBot = VIRTUAL_BOT_IDS.has(buyOrder.user_id);
    const sellerIsBot = VIRTUAL_BOT_IDS.has(sellOrder.user_id);
    
    // Determine maker/taker (earlier order is maker)
    const buyerIsMaker = (buyOrder.created_at || '') < (sellOrder.created_at || '');
    
    return {
      trade: {
        buyer_id: buyOrder.user_id,
        seller_id: sellOrder.user_id,
        price,
        amount,
        total: price * amount,
      },
      buyOrderId: buyOrder.id,
      sellOrderId: sellOrder.id,
      buyerIsBot,
      sellerIsBot,
      makerOrderId: buyerIsMaker ? buyOrder.id : sellOrder.id,
      takerOrderId: buyerIsMaker ? sellOrder.id : buyOrder.id,
    };
  }
  
  private getRemainingAmount(order: OrderData): number {
    const additionalFill = this.fillState.get(order.id) || 0;
    return Math.max(0, order.amount - order.filled_amount - additionalFill);
  }
  
  private recordFill(orderId: number, amount: number) {
    const current = this.fillState.get(orderId) || 0;
    this.fillState.set(orderId, current + amount);
  }
  
  private isSelfTrade(buyerId: string, sellerId: string): boolean {
    return buyerId === sellerId && !VIRTUAL_BOT_IDS.has(buyerId);
  }
  
  getLastPrice(): number {
    return this.lastMatchPrice;
  }
  
  getCumulativeImpact(): number {
    return this.cumulativeImpact;
  }
  
  getMatchCount(): number {
    return this.matchCount;
  }
  
  getFillState(): Map<number, number> {
    return this.fillState;
  }
}

// ============== BATCH SETTLEMENT ENGINE ==============
class SettlementEngine {
  private balanceUpdates = new Map<string, number>();
  private holdingUpdates = new Map<string, { amount: number; price: number; type: 'add' | 'reduce' }>();
  
  constructor(
    private supabase: any,
    private tokenId: string
  ) {}
  
  queueSettlement(match: MatchResult) {
    const { trade, buyerIsBot, sellerIsBot } = match;
    
    // Seller receives USDT
    if (!sellerIsBot) {
      const current = this.balanceUpdates.get(trade.seller_id) || 0;
      this.balanceUpdates.set(trade.seller_id, current + trade.total);
      
      // Reduce seller's holdings
      const holdingKey = `${trade.seller_id}`;
      const existing = this.holdingUpdates.get(holdingKey);
      if (existing && existing.type === 'reduce') {
        existing.amount += trade.amount;
      } else {
        this.holdingUpdates.set(holdingKey, { 
          amount: trade.amount, 
          price: trade.price, 
          type: 'reduce' 
        });
      }
    }
    
    // Buyer receives tokens
    if (!buyerIsBot) {
      const holdingKey = `${trade.buyer_id}`;
      const existing = this.holdingUpdates.get(holdingKey);
      if (existing && existing.type === 'add') {
        // Weighted average price
        const totalAmount = existing.amount + trade.amount;
        existing.price = (existing.price * existing.amount + trade.price * trade.amount) / totalAmount;
        existing.amount = totalAmount;
      } else {
        this.holdingUpdates.set(holdingKey, { 
          amount: trade.amount, 
          price: trade.price, 
          type: 'add' 
        });
      }
    }
  }
  
  async executeSettlements(): Promise<void> {
    const promises: Promise<any>[] = [];
    
    // Execute balance updates
    for (const [userId, amount] of this.balanceUpdates) {
      if (Math.abs(amount) < 0.00000001) continue;
      promises.push(this.updateBalance(userId, amount));
    }
    
    // Execute holding updates
    for (const [userId, update] of this.holdingUpdates) {
      if (Math.abs(update.amount) < 0.00000001) continue;
      if (update.type === 'reduce') {
        promises.push(this.reduceHolding(userId, update.amount));
      } else {
        promises.push(this.addHolding(userId, update.amount, update.price));
      }
    }
    
    // Execute in batches for performance
    const batchSize = 15;
    for (let i = 0; i < promises.length; i += batchSize) {
      const batch = promises.slice(i, i + batchSize);
      await Promise.all(batch);
    }
  }
  
  private async updateBalance(userId: string, amount: number) {
    try {
      const { data: profile } = await this.supabase
        .from('profiles')
        .select('balance')
        .eq('id', userId)
        .single();
      
      if (profile) {
        const newBalance = parseFloat(String(profile.balance || 0)) + amount;
        await this.supabase
          .from('profiles')
          .update({ balance: Math.max(0, newBalance) })
          .eq('id', userId);
      }
    } catch (err) {
      console.error(`[Settlement] Balance update error for ${userId}:`, err);
    }
  }
  
  private async reduceHolding(userId: string, amount: number) {
    try {
      const { data: holding } = await this.supabase
        .from('holdings')
        .select('*')
        .eq('user_id', userId)
        .eq('token_id', this.tokenId)
        .maybeSingle();
      
      if (holding) {
        const newAmount = parseFloat(String(holding.amount)) - amount;
        if (newAmount > 0.00000001) {
          await this.supabase.from('holdings')
            .update({ amount: newAmount, updated_at: new Date().toISOString() })
            .eq('id', holding.id);
        } else {
          await this.supabase.from('holdings').delete().eq('id', holding.id);
        }
      }
    } catch (err) {
      console.error(`[Settlement] Holding reduce error for ${userId}:`, err);
    }
  }
  
  private async addHolding(userId: string, amount: number, price: number) {
    try {
      const { data: holding } = await this.supabase
        .from('holdings')
        .select('*')
        .eq('user_id', userId)
        .eq('token_id', this.tokenId)
        .maybeSingle();
      
      if (holding) {
        const currentAmount = parseFloat(String(holding.amount));
        const currentBuyPrice = parseFloat(String(holding.buy_price || price));
        const newAmount = currentAmount + amount;
        const newAvgPrice = (currentAmount * currentBuyPrice + amount * price) / newAmount;
        
        await this.supabase
          .from('holdings')
          .update({ 
            amount: newAmount, 
            buy_price: newAvgPrice,
            updated_at: new Date().toISOString()
          })
          .eq('id', holding.id);
      } else {
        await this.supabase.from('holdings').insert({
          user_id: userId,
          token_id: this.tokenId,
          amount,
          buy_price: price,
        });
      }
    } catch (err) {
      console.error(`[Settlement] Holding add error for ${userId}:`, err);
    }
  }
}

// ============== TOKEN PROCESSOR ==============
async function processToken(supabase: any, token: any): Promise<{ matches: number; volume: number }> {
  const startTime = Date.now();
  console.log(`[Engine] Processing ${token.symbol}`);
  
  // Fetch orders with created_at for FIFO sorting
  const [buyResult, sellResult] = await Promise.all([
    supabase
      .from('orders')
      .select('id, price, amount, filled_amount, user_id, is_bot, created_at, order_type')
      .eq('token_id', token.id)
      .eq('side', 'buy')
      .in('status', ['open', 'partial'])
      .order('price', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(CONFIG.MAX_ORDERS_PER_SIDE),
    supabase
      .from('orders')
      .select('id, price, amount, filled_amount, user_id, is_bot, created_at, order_type')
      .eq('token_id', token.id)
      .eq('side', 'sell')
      .in('status', ['open', 'partial'])
      .order('price', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(CONFIG.MAX_ORDERS_PER_SIDE),
  ]);
  
  const buyOrders: OrderData[] = (buyResult.data || []).map((o: any) => ({
    id: o.id,
    price: parseFloat(String(o.price || 0)),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
    is_bot: o.is_bot || false,
    created_at: o.created_at || '',
    order_type: o.order_type || 'limit',
  }));
  
  const sellOrders: OrderData[] = (sellResult.data || []).map((o: any) => ({
    id: o.id,
    price: parseFloat(String(o.price || 0)),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
    is_bot: o.is_bot || false,
    created_at: o.created_at || '',
    order_type: o.order_type || 'limit',
  }));
  
  if (!buyOrders.length || !sellOrders.length) {
    console.log(`[Engine] ${token.symbol}: No matching opportunities (${buyOrders.length} buys, ${sellOrders.length} sells)`);
    return { matches: 0, volume: 0 };
  }
  
  const currentPrice = parseFloat(String(token.current_price || 0));
  
  // Build aggregated order book
  const orderBook = new OrderBookAggregator(buyOrders, sellOrders);
  
  // Run advanced matching engine
  const engine = new AdvancedMatchingEngine(orderBook, currentPrice, token.symbol);
  const matches = engine.findMatches();
  
  if (matches.length === 0) {
    console.log(`[Engine] ${token.symbol}: No executable matches found`);
    return { matches: 0, volume: 0 };
  }
  
  console.log(`[Engine] ${token.symbol}: Found ${matches.length} matches, impact: ${(engine.getCumulativeImpact() * 100).toFixed(4)}%`);
  
  // Settlement
  const settlement = new SettlementEngine(supabase, token.id);
  
  const trades: any[] = [];
  let lastTradePrice = engine.getLastPrice();
  let totalVolume = 0;
  const fillState = engine.getFillState();
  
  for (const match of matches) {
    settlement.queueSettlement(match);
    
    // Only record trades involving at least one real user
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
    
    lastTradePrice = match.trade.price;
    totalVolume += match.trade.total;
  }
  
  // Insert trades
  if (trades.length > 0) {
    for (let i = 0; i < trades.length; i += CONFIG.BATCH_SIZE) {
      const batch = trades.slice(i, i + CONFIG.BATCH_SIZE);
      await supabase.from('trades').insert(batch);
    }
  }
  
  // Update order statuses
  const orderUpdatePromises: Promise<any>[] = [];
  const allOrders = [...buyOrders, ...sellOrders];
  
  for (const [orderId, fillAmount] of fillState) {
    const order = allOrders.find(o => o.id === orderId);
    if (!order) continue;
    
    const newFilled = order.filled_amount + fillAmount;
    const isFilled = newFilled >= order.amount - 0.00000001;
    
    orderUpdatePromises.push(
      supabase
        .from('orders')
        .update({ 
          filled_amount: newFilled, 
          status: isFilled ? 'filled' : 'partial' 
        })
        .eq('id', orderId)
    );
  }
  
  await Promise.all(orderUpdatePromises);
  
  // Execute settlements
  await settlement.executeSettlements();
  
  // Update token price and stats
  if (lastTradePrice > 0) {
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
  }
  
  const duration = Date.now() - startTime;
  console.log(`[Engine] ${token.symbol}: Executed ${matches.length} matches, volume $${totalVolume.toFixed(2)}, price $${lastTradePrice.toFixed(6)} in ${duration}ms`);
  
  return { matches: matches.length, volume: totalVolume };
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

    let totalMatches = 0;
    let totalVolume = 0;
    
    // Process tokens in parallel batches
    for (let i = 0; i < tokens.length; i += CONFIG.PARALLEL_TOKEN_LIMIT) {
      const batch = tokens.slice(i, i + CONFIG.PARALLEL_TOKEN_LIMIT);
      const results = await Promise.all(
        batch.map(token => processToken(supabase, token).catch(err => {
          console.error(`[Engine] Error processing ${token.symbol}:`, err);
          return { matches: 0, volume: 0 };
        }))
      );
      
      for (const r of results) {
        totalMatches += r.matches;
        totalVolume += r.volume;
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[Engine] Complete: ${totalMatches} matches, $${totalVolume.toFixed(2)} volume in ${duration}ms`);

    return new Response(JSON.stringify({ 
      success: true, 
      matches: totalMatches,
      volume: totalVolume,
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
