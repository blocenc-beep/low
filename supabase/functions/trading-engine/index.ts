import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============== POOL-BOUND TRADING ENGINE ==============
// Key changes:
// 1. Bot-to-Bot trades DO NOT update token price
// 2. Only User-involved trades update price
// 3. Price movement clamped to 0.002% per tick

const CONFIG = {
  MAX_PRICE_MOVE_PERCENT: 0.00002, // 0.002% max price move per tick (ULTRA-TIGHT)
  BATCH_SIZE: 25,
  MAX_ORDERS_PER_SIDE: 100,
  MIN_MATCH_AMOUNT: 0.00000001,
  PARALLEL_TOKEN_LIMIT: 3,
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
  is_bot: boolean;
}

// ============== PROGRESSIVE MATCHING ENGINE ==============
class ProgressiveMatchingEngine {
  private fillState = new Map<number, number>();
  private lastMatchPrice: number;
  
  constructor(
    private buyOrders: OrderData[],
    private sellOrders: OrderData[],
    private currentPrice: number
  ) {
    this.lastMatchPrice = currentPrice;
  }
  
  findMatches(): MatchResult[] {
    const matches: MatchResult[] = [];
    
    // Sort sell orders by price (lowest first)
    const sortedSells = [...this.sellOrders].sort((a, b) => a.price - b.price);
    
    for (const buyOrder of this.buyOrders) {
      const buyRemaining = this.getRemainingAmount(buyOrder);
      if (buyRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      let remainingToBuy = buyRemaining;
      
      for (const sellOrder of sortedSells) {
        if (remainingToBuy < CONFIG.MIN_MATCH_AMOUNT) break;
        
        // Primary check: buyer willing to pay >= seller asking price
        if (buyOrder.price < sellOrder.price) continue;
        
        // No self-trading
        if (buyOrder.user_id === sellOrder.user_id) continue;
        
        const sellRemaining = this.getRemainingAmount(sellOrder);
        if (sellRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
        
        // Execute match
        const matchAmount = Math.min(remainingToBuy, sellRemaining);
        const matchPrice = sellOrder.price; // Best execution at seller's price
        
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
          buyerIsBot: buyOrder.is_bot,
          sellerIsBot: sellOrder.is_bot,
        });
        
        this.fillState.set(buyOrder.id, (this.fillState.get(buyOrder.id) || 0) + matchAmount);
        this.fillState.set(sellOrder.id, (this.fillState.get(sellOrder.id) || 0) + matchAmount);
        remainingToBuy -= matchAmount;
        this.lastMatchPrice = matchPrice;
      }
    }
    
    return matches;
  }
  
  private getRemainingAmount(order: OrderData): number {
    const additionalFill = this.fillState.get(order.id) || 0;
    return order.amount - order.filled_amount - additionalFill;
  }
  
  getLastPrice(): number {
    return this.lastMatchPrice;
  }
}

// ============== SETTLEMENT ENGINE ==============
class SettlementEngine {
  private balanceUpdates = new Map<string, number>();
  private holdingUpdates = new Map<string, { tokenId: string; amount: number; price: number }>();
  
  constructor(
    private supabase: any,
    private tokenId: string
  ) {}
  
  queueSettlement(match: MatchResult) {
    const { trade, buyerIsBot, sellerIsBot } = match;
    
    // Seller receives USD (only if not a bot)
    if (!sellerIsBot) {
      const current = this.balanceUpdates.get(trade.seller_id) || 0;
      this.balanceUpdates.set(trade.seller_id, current + trade.total);
      
      const holdingKey = `${trade.seller_id}:sell`;
      const existing = this.holdingUpdates.get(holdingKey) || { tokenId: this.tokenId, amount: 0, price: 0 };
      existing.amount -= trade.amount;
      this.holdingUpdates.set(holdingKey, existing);
    }
    
    // Buyer receives tokens (only if not a bot)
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
async function processToken(supabase: any, token: any): Promise<{ matches: number; priceUpdated: boolean }> {
  console.log(`[Engine] Processing ${token.symbol}`);
  
  // Fetch orders WITH is_bot flag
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
  
  const buyOrders: OrderData[] = (buyResult.data || []).map((o: any) => ({
    id: o.id,
    price: parseFloat(String(o.price || 0)),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
    is_bot: o.is_bot === true,
  }));
  
  const sellOrders: OrderData[] = (sellResult.data || []).map((o: any) => ({
    id: o.id,
    price: parseFloat(String(o.price || 0)),
    amount: parseFloat(String(o.amount)),
    filled_amount: parseFloat(String(o.filled_amount || 0)),
    user_id: o.user_id || '',
    is_bot: o.is_bot === true,
  }));
  
  if (!buyOrders.length || !sellOrders.length) {
    console.log(`[Engine] ${token.symbol}: No matching opportunities`);
    return { matches: 0, priceUpdated: false };
  }
  
  const currentPrice = parseFloat(String(token.current_price || 0));
  const engine = new ProgressiveMatchingEngine(buyOrders, sellOrders, currentPrice);
  const matches = engine.findMatches();
  
  if (matches.length === 0) {
    console.log(`[Engine] ${token.symbol}: No matches found`);
    return { matches: 0, priceUpdated: false };
  }
  
  console.log(`[Engine] ${token.symbol}: Found ${matches.length} matches`);
  
  const settlement = new SettlementEngine(supabase, token.id);
  
  const trades: any[] = [];
  const cumulativeFills = new Map<number, number>();
  let lastUserInvolvedTradePrice: number | null = null;
  let totalVolume = 0;
  let userInvolvedTrades = 0;
  let botOnlyTrades = 0;
  
  for (const match of matches) {
    settlement.queueSettlement(match);
    
    // ========== BOT-TO-BOT PRICE SKIP (CRITICAL) ==========
    const isBotToBot = match.buyerIsBot && match.sellerIsBot;
    
    if (isBotToBot) {
      // Bot-to-bot: record trade but DON'T track for price update
      botOnlyTrades++;
      console.log(`[Engine] ${token.symbol}: Bot-to-bot trade at $${match.trade.price.toFixed(4)} - NO price update`);
    } else {
      // User involved: this trade CAN affect price
      userInvolvedTrades++;
      lastUserInvolvedTradePrice = match.trade.price;
      
      // Record trade for user-involved matches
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
    
    totalVolume += match.trade.total;
  }
  
  // Insert trades (only user-involved)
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
  
  await Promise.all(orderFillPromises);
  await settlement.executeSettlements();
  
  // ========== PRICE UPDATE ONLY FOR USER-INVOLVED TRADES ==========
  let priceUpdated = false;
  
  if (lastUserInvolvedTradePrice !== null && currentPrice > 0) {
    // CLAMP price movement to 0.002% max
    const maxMove = currentPrice * CONFIG.MAX_PRICE_MOVE_PERCENT;
    const rawMove = lastUserInvolvedTradePrice - currentPrice;
    const clampedMove = Math.sign(rawMove) * Math.min(Math.abs(rawMove), maxMove);
    const newPrice = currentPrice + clampedMove;
    
    const marketCap = newPrice * parseFloat(String(token.total_supply || 0));
    const currentHigh = parseFloat(String(token.high_24h || 0));
    const currentLow = parseFloat(String(token.low_24h || 0));
    const openPrice = parseFloat(String(token.open_24h || newPrice));
    const priceChange = openPrice > 0 ? ((newPrice - openPrice) / openPrice) * 100 : 0;
    
    await supabase
      .from('tokens')
      .update({
        current_price: newPrice,
        market_price: newPrice,
        market_cap: marketCap,
        volume_24h: parseFloat(String(token.volume_24h || 0)) + totalVolume,
        high_24h: currentHigh > 0 ? Math.max(currentHigh, newPrice) : newPrice,
        low_24h: currentLow > 0 ? Math.min(currentLow, newPrice) : newPrice,
        price_change_24h: priceChange,
      })
      .eq('id', token.id);
    
    priceUpdated = true;
    console.log(`[Engine] ${token.symbol}: Price updated $${currentPrice.toFixed(4)} → $${newPrice.toFixed(4)} (user trade)`);
  } else if (botOnlyTrades > 0) {
    // Only update volume for bot-only trades, NOT price
    await supabase
      .from('tokens')
      .update({
        volume_24h: parseFloat(String(token.volume_24h || 0)) + totalVolume,
      })
      .eq('id', token.id);
    
    console.log(`[Engine] ${token.symbol}: ${botOnlyTrades} bot-only trades, volume updated, price unchanged`);
  }
  
  console.log(`[Engine] ${token.symbol}: ${userInvolvedTrades} user trades, ${botOnlyTrades} bot trades`);
  
  return { matches: matches.length, priceUpdated };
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
    let priceUpdates = 0;
    
    for (let i = 0; i < tokens.length; i += CONFIG.PARALLEL_TOKEN_LIMIT) {
      const batch = tokens.slice(i, i + CONFIG.PARALLEL_TOKEN_LIMIT);
      const results = await Promise.all(
        batch.map(token => processToken(supabase, token).catch(err => {
          console.error(`[Engine] Error processing ${token.symbol}:`, err);
          return { matches: 0, priceUpdated: false };
        }))
      );
      totalMatches += results.reduce((sum, r) => sum + r.matches, 0);
      priceUpdates += results.filter(r => r.priceUpdated).length;
    }

    const duration = Date.now() - startTime;
    console.log(`[Engine] Complete: ${totalMatches} matches, ${priceUpdates} price updates in ${duration}ms`);

    return new Response(JSON.stringify({ 
      success: true, 
      matches: totalMatches,
      priceUpdates,
      duration_ms: duration,
      note: 'Bot-to-bot trades do not update price',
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
