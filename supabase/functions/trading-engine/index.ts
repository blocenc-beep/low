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
// ULTRA-TIGHT LIMITS for professional smooth price movements
const CONFIG = {
  // Price safety - ULTRA-TIGHT (10x tighter than previous KuCoin-level)
  MAX_SINGLE_ORDER_IMPACT: 0.0001,  // Max 0.01% price impact per single order (was 0.05%)
  MAX_CUMULATIVE_IMPACT: 0.0005,    // Max 0.05% cumulative impact per cycle (was 0.2%)
  PRICE_STEP_LIMIT: 0.00005,        // Max 0.005% price step between fills (was 0.02%)
  PRICE_DEVIATION_LIMIT: 0.0001,    // NEW: Max 0.01% deviation from current price
  MIN_PRICE: 0.00000001,
  
  // Progressive fill settings
  FILL_PRIORITY_LEVELS: 15,
  MIN_LIQUIDITY_RATIO: 0.1,
  
  // Performance tuning
  BATCH_SIZE: 25,
  MAX_ORDERS_PER_SIDE: 100,
  MIN_MATCH_AMOUNT: 0.00000001,
  
  // Parallel execution
  PARALLEL_TOKEN_LIMIT: 3,
  
  // NEW: Slippage control for large orders
  MAX_SLIPPAGE_PERCENT: 0.02, // 2% max slippage before cancellation
};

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
  is_bot?: boolean;
}

// ============== SLIPPAGE CONTROL ==============
interface SlippageControlledResult {
  executedAmount: number;
  executedValue: number;
  avgPrice: number;
  remainingAmount: number;
  hitSlippageLimit: boolean;
  cancelledAmount: number;
}

function executeWithSlippageControl(
  startPrice: number,
  proposedMatches: MatchResult[],
  maxSlippagePercent: number
): SlippageControlledResult {
  const maxPrice = startPrice * (1 + maxSlippagePercent);
  const minPrice = startPrice * (1 - maxSlippagePercent);
  
  let executedAmount = 0;
  let executedValue = 0;
  const validMatches: MatchResult[] = [];
  
  for (const match of proposedMatches) {
    // Stop if we hit slippage limit
    if (match.trade.price > maxPrice || match.trade.price < minPrice) {
      console.log(`[Engine] Slippage limit hit at price ${match.trade.price.toFixed(6)} (limit: ${minPrice.toFixed(6)}-${maxPrice.toFixed(6)})`);
      break;
    }
    
    validMatches.push(match);
    executedAmount += match.trade.amount;
    executedValue += match.trade.total;
  }
  
  const cancelledAmount = proposedMatches
    .filter(m => !validMatches.includes(m))
    .reduce((sum, m) => sum + m.trade.amount, 0);
  
  return {
    executedAmount,
    executedValue,
    avgPrice: executedAmount > 0 ? executedValue / executedAmount : startPrice,
    remainingAmount: cancelledAmount,
    hitSlippageLimit: cancelledAmount > 0,
    cancelledAmount,
  };
}

// ============== PRIORITY MATCHING ==============
function prioritizeRealUserOrders(orders: OrderData[], currentPrice: number): OrderData[] {
  // Separate real and bot orders
  const realOrders = orders.filter(o => !VIRTUAL_BOT_IDS.has(o.user_id));
  const botOrders = orders.filter(o => VIRTUAL_BOT_IDS.has(o.user_id));
  
  // Sort real orders by proximity to market price (better execution)
  realOrders.sort((a, b) => 
    Math.abs(a.price - currentPrice) - Math.abs(b.price - currentPrice)
  );
  
  // Real users get priority, then bots fill gaps
  return [...realOrders, ...botOrders];
}

// ============== PROGRESSIVE MATCHING ENGINE ==============
class ProgressiveMatchingEngine {
  private fillState = new Map<number, number>();
  private priceMovement = 0;
  private lastMatchPrice: number;
  private cumulativeImpact = 0; // NEW: Track cumulative price impact
  
  constructor(
    private buyOrders: OrderData[],
    private sellOrders: OrderData[],
    private currentPrice: number
  ) {
    this.lastMatchPrice = currentPrice;
  }
  
  /**
   * Progressive matching with ULTRA-TIGHT price controls
   * Now includes hard price deviation limits
   */
  findMatches(): MatchResult[] {
    const matches: MatchResult[] = [];
    
    // Calculate price bands - max 0.01% deviation from current price
    const maxPrice = this.currentPrice * (1 + CONFIG.PRICE_DEVIATION_LIMIT);
    const minPrice = this.currentPrice * (1 - CONFIG.PRICE_DEVIATION_LIMIT);
    
    // Sort sell orders by price (lowest first)
    const sortedSells = [...this.sellOrders].sort((a, b) => a.price - b.price);
    
    for (const buyOrder of this.buyOrders) {
      const buyRemaining = this.getRemainingAmount(buyOrder);
      if (buyRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      // Check cumulative impact limit
      if (this.cumulativeImpact >= CONFIG.MAX_CUMULATIVE_IMPACT) {
        console.log(`[Engine] Cumulative impact limit reached: ${(this.cumulativeImpact * 100).toFixed(4)}%`);
        break;
      }
      
      let remainingToBuy = buyRemaining;
      
      for (const sellOrder of sortedSells) {
        if (remainingToBuy < CONFIG.MIN_MATCH_AMOUNT) break;
        
        // PRIMARY CHECK: Buyer willing to pay >= Seller asking price
        if (buyOrder.price < sellOrder.price) continue;
        
        // No self-trading for real users
        if (this.isSelfTrade(buyOrder.user_id, sellOrder.user_id)) continue;
        
        const sellRemaining = this.getRemainingAmount(sellOrder);
        if (sellRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
        
        // NEW: Hard price deviation check
        const matchPrice = sellOrder.price;
        if (matchPrice > maxPrice || matchPrice < minPrice) {
          // Price too far from current - skip this match
          continue;
        }
        
        // Check single order impact
        const singleImpact = Math.abs(matchPrice - this.currentPrice) / this.currentPrice;
        if (singleImpact > CONFIG.MAX_SINGLE_ORDER_IMPACT) {
          continue;
        }
        
        // Check price step limit
        const stepImpact = Math.abs(matchPrice - this.lastMatchPrice) / this.lastMatchPrice;
        if (stepImpact > CONFIG.PRICE_STEP_LIMIT && this.lastMatchPrice !== this.currentPrice) {
          continue;
        }
        
        // EXECUTE MATCH
        const matchAmount = Math.min(remainingToBuy, sellRemaining);
        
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
        
        // Track cumulative impact
        this.cumulativeImpact += singleImpact;
        this.lastMatchPrice = matchPrice;
        
        if (this.currentPrice > 0) {
          const impact = Math.abs(matchPrice - this.currentPrice) / this.currentPrice;
          this.priceMovement = Math.max(this.priceMovement, impact);
        }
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
  
  getCumulativeImpact(): number {
    return this.cumulativeImpact;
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
  
  queueSettlement(match: MatchResult) {
    const { trade, buyerIsBot, sellerIsBot } = match;
    
    if (!sellerIsBot) {
      const current = this.balanceUpdates.get(trade.seller_id) || 0;
      this.balanceUpdates.set(trade.seller_id, current + trade.total);
      
      const holdingKey = `${trade.seller_id}:sell`;
      const existing = this.holdingUpdates.get(holdingKey) || { tokenId: this.tokenId, amount: 0, price: 0 };
      existing.amount -= trade.amount;
      this.holdingUpdates.set(holdingKey, existing);
    }
    
    if (!buyerIsBot) {
      const holdingKey = `${trade.buyer_id}:buy`;
      const existing = this.holdingUpdates.get(holdingKey) || { tokenId: this.tokenId, amount: 0, price: 0 };
      existing.amount += trade.amount;
      existing.price = trade.price;
      this.holdingUpdates.set(holdingKey, existing);
    }
  }
  
  async executeSettlements(): Promise<void> {
    const promises: Promise<any>[] = [];
    
    for (const [userId, amount] of this.balanceUpdates) {
      if (amount === 0) continue;
      promises.push(this.updateBalance(userId, amount));
    }
    
    for (const [key, update] of this.holdingUpdates) {
      if (update.amount === 0) continue;
      const [userId, type] = key.split(':');
      if (type === 'sell') {
        promises.push(this.reduceHolding(userId, update.amount));
      } else {
        promises.push(this.addHolding(userId, update.amount, update.price));
      }
    }
    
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
      const newAmount = parseFloat(String(holding.amount)) + amount;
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
  
  const [buyResult, sellResult] = await Promise.all([
    supabase
      .from('orders')
      .select('id, price, amount, filled_amount, user_id, is_bot')
      .eq('token_id', token.id)
      .eq('side', 'buy')
      .in('status', ['open', 'partial'])
      .order('price', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(CONFIG.MAX_ORDERS_PER_SIDE),
    supabase
      .from('orders')
      .select('id, price, amount, filled_amount, user_id, is_bot')
      .eq('token_id', token.id)
      .eq('side', 'sell')
      .in('status', ['open', 'partial'])
      .order('price', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(CONFIG.MAX_ORDERS_PER_SIDE),
  ]);
  
  const rawBuyOrders = (buyResult.data || []).map((o: any) => ({
    id: o.id,
    price: parseFloat(String(o.price || 0)),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
    is_bot: o.is_bot || false,
  }));
  
  const rawSellOrders = (sellResult.data || []).map((o: any) => ({
    id: o.id,
    price: parseFloat(String(o.price || 0)),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
    is_bot: o.is_bot || false,
  }));
  
  // Prioritize real user orders over bot orders
  const currentPrice = parseFloat(String(token.current_price || 0));
  const buyOrders = prioritizeRealUserOrders(rawBuyOrders, currentPrice);
  const sellOrders = prioritizeRealUserOrders(rawSellOrders, currentPrice);
  
  if (!buyOrders.length || !sellOrders.length) {
    console.log(`[Engine] ${token.symbol}: No matching opportunities`);
    return 0;
  }
  
  const engine = new ProgressiveMatchingEngine(buyOrders, sellOrders, currentPrice);
  const allMatches = engine.findMatches();
  
  if (allMatches.length === 0) {
    console.log(`[Engine] ${token.symbol}: No matches found`);
    return 0;
  }
  
  // Apply slippage control - cancel matches that exceed 2% slippage
  const slippageResult = executeWithSlippageControl(
    currentPrice,
    allMatches,
    CONFIG.MAX_SLIPPAGE_PERCENT
  );
  
  if (slippageResult.hitSlippageLimit) {
    console.log(`[Engine] ${token.symbol}: Slippage limit hit! Cancelled ${slippageResult.cancelledAmount.toFixed(4)} tokens`);
  }
  
  // Only use matches that passed slippage control
  const matches = allMatches.slice(0, allMatches.length - Math.floor(slippageResult.cancelledAmount > 0 ? 
    allMatches.filter(m => m.trade.price > currentPrice * (1 + CONFIG.MAX_SLIPPAGE_PERCENT) || 
                          m.trade.price < currentPrice * (1 - CONFIG.MAX_SLIPPAGE_PERCENT)).length : 0));
  
  if (matches.length === 0) {
    console.log(`[Engine] ${token.symbol}: All matches cancelled due to slippage`);
    return 0;
  }
  
  const priceImpact = engine.getTotalPriceImpact();
  const cumulativeImpact = engine.getCumulativeImpact();
  console.log(`[Engine] ${token.symbol}: Executing ${matches.length} matches (${allMatches.length - matches.length} cancelled), impact: ${(priceImpact * 100).toFixed(4)}%`);
  
  const settlement = new SettlementEngine(supabase, token.id);
  
  const trades: any[] = [];
  let lastTradePrice = engine.getLastPrice();
  let totalVolume = 0;
  const cumulativeFills = new Map<number, number>();
  
  for (const match of matches) {
    settlement.queueSettlement(match);
    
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
    
    const buyPrev = cumulativeFills.get(match.buyOrderId) || 0;
    cumulativeFills.set(match.buyOrderId, buyPrev + match.trade.amount);
    
    const sellPrev = cumulativeFills.get(match.sellOrderId) || 0;
    cumulativeFills.set(match.sellOrderId, sellPrev + match.trade.amount);
    
    lastTradePrice = match.trade.price;
    totalVolume += match.trade.total;
  }
  
  if (trades.length > 0) {
    for (let i = 0; i < trades.length; i += CONFIG.BATCH_SIZE) {
      const batch = trades.slice(i, i + CONFIG.BATCH_SIZE);
      await supabase.from('trades').insert(batch);
    }
  }
  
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
  
  await Promise.all(orderFillPromises);
  
  await settlement.executeSettlements();
  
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
