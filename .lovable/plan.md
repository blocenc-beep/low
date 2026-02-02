
# Smart Bot + Orderbook Matching + Chart Candle Fix Plan

## সমস্যা সারসংক্ষেপ

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                          তিনটি প্রধান সমস্যা                             │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  1️⃣ ORDERBOOK MATCHING ISSUE:                                           │
│     └─► 2% Price Band ফিল্টার অনেক ম্যাচ ব্লক করছে                     │
│     └─► Real user buy করতে চাইলে orderbook থেকে matching হচ্ছে না       │
│     └─► Buy order $117k কিন্তু sell orders সব $117.8k+ এ              │
│                                                                          │
│  2️⃣ BOT SMARTNESS ISSUE:                                                │
│     └─► Bot এখন pool থেকে auto-analyze করে trade করছে না              │
│     └─► Fixed price range এ orders দিচ্ছে (mid price থেকে 0.1%-1.3%)  │
│     └─► যখন real user trade করে, bot সেই price এ adapt করে না          │
│                                                                          │
│  3️⃣ CHART CANDLE ALGORITHM ISSUE:                                       │
│     └─► Wick generation খুবই ছোট (0.002% - 0.02%)                       │
│     └─► Candle body movement অনেক বেশি (1%-2% per minute)              │
│     └─► Real trade না হলেও huge price swings দেখাচ্ছে                   │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## সমস্যা ১: Orderbook Matching

### বর্তমান সমস্যা বিশ্লেষণ

`trading-engine/index.ts` এ matching logic:
- **2% Price Band Filter**: শুধুমাত্র `current_price ± 2%` রেঞ্জের orders match করা হচ্ছে
- **সমস্যা**: Bot orders mid price থেকে 0.4%-1.3% দূরে থাকছে, কিন্তু user যদি market price এ buy করতে চায়, সেই orders পাচ্ছে না

### বর্তমান Order Distribution (GHF উদাহরণ)

| Price | Type | সমস্যা |
|-------|------|--------|
| $1.475 | Mid Price | Current token price |
| $1.470 | Buy Orders | 0.3% below (OK) |
| $1.480 | Sell Orders | 0.3% above (OK) |

**কিন্তু** matching engine `current_price` থেকে 2% band দেখছে, অথচ bot orders `patternPrice` থেকে তৈরি হচ্ছে - এই দুটো sync না থাকলে mismatch হয়।

### সমাধান

**File: `supabase/functions/trading-engine/index.ts`**

```typescript
// PROBLEM: Using token.current_price which might be stale
const currentPrice = parseFloat(String(token.current_price || 0));

// FIX: Calculate real mid-price from actual orderbook
const calculateMidPrice = (buys: OrderData[], sells: OrderData[]): number => {
  const bestBid = buys.length > 0 ? Math.max(...buys.map(o => o.price)) : 0;
  const bestAsk = sells.length > 0 ? Math.min(...sells.map(o => o.price)) : 0;
  
  if (bestBid > 0 && bestAsk > 0) {
    return (bestBid + bestAsk) / 2;
  }
  return bestAsk > 0 ? bestAsk : bestBid;
};

// Use orderbook-derived mid price for matching
const orderbookMid = calculateMidPrice(parsedBuys, parsedSells);
const matchingPrice = orderbookMid > 0 ? orderbookMid : currentPrice;

// Widen the band for matching from 2% to 3%
const MAX_MATCHING_BAND = 0.03; // 3% instead of 2%
```

### নতুন Matching Logic

```typescript
// BEFORE (Line 137-138):
const maxAllowedPrice = this.currentPrice * (1 + CONFIG.MAX_PRICE_IMPACT);
const minAllowedPrice = this.currentPrice * (1 - CONFIG.MAX_PRICE_IMPACT);

// AFTER: Use wider band and orderbook-derived price
const matchingMid = this.calculateOrderbookMid();
const maxAllowedPrice = matchingMid * (1 + 0.03); // 3% band
const minAllowedPrice = matchingMid * (1 - 0.03);

// Also: If buy.price >= sell.price, ALWAYS match (crossing orders)
// Don't additionally require within band - that's redundant
```

---

## সমস্যা ২: Smart Bot - Auto Analyze + Pool-Aware Trading

### বর্তমান সমস্যা

Bot orders এখন:
1. Fixed spread (0.1% - 1.3% from mid) এ orders দিচ্ছে
2. Pool balance দেখে order size adjust করছে কিন্তু **price adapt করছে না**
3. Real user trade হলে সেই price level এ liquidity refill করছে না

### সমাধান: Intelligent Bot Order Placement

**File: `supabase/functions/smart-market-maker/index.ts`**

### নতুন Function: `generateAdaptiveOrders()`

```typescript
// NEW: Analyze recent real trades and adapt bot orders accordingly
async function getRecentTradeContext(
  supabase: any,
  tokenId: string,
  currentPrice: number
): Promise<{
  vwap: number;
  lastRealTradePrice: number;
  buyPressure: number;
  sellPressure: number;
  suggestedMidPrice: number;
}> {
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  
  // Get recent real trades (non-bot)
  const { data: realTrades } = await supabase
    .from('trades')
    .select('price, amount, total, buyer_id, seller_id')
    .eq('token_id', tokenId)
    .gte('created_at', fiveMinAgo)
    .order('created_at', { ascending: false })
    .limit(50);
  
  if (!realTrades || realTrades.length === 0) {
    return {
      vwap: currentPrice,
      lastRealTradePrice: currentPrice,
      buyPressure: 0.5,
      sellPressure: 0.5,
      suggestedMidPrice: currentPrice,
    };
  }
  
  // Filter real user trades
  const userTrades = realTrades.filter(t => 
    !VIRTUAL_BOT_IDS.includes(t.buyer_id) || !VIRTUAL_BOT_IDS.includes(t.seller_id)
  );
  
  if (userTrades.length === 0) {
    return {
      vwap: currentPrice,
      lastRealTradePrice: currentPrice,
      buyPressure: 0.5,
      sellPressure: 0.5,
      suggestedMidPrice: currentPrice,
    };
  }
  
  // Calculate VWAP
  const totalVolume = userTrades.reduce((sum, t) => sum + parseFloat(String(t.total || 0)), 0);
  const vwap = userTrades.reduce((sum, t) => 
    sum + parseFloat(String(t.price || 0)) * parseFloat(String(t.total || 0)), 0
  ) / (totalVolume || 1);
  
  // Last real trade price
  const lastRealTradePrice = parseFloat(String(userTrades[0].price));
  
  // Buy vs Sell pressure
  const buyVolume = userTrades
    .filter(t => !VIRTUAL_BOT_IDS.includes(t.buyer_id))
    .reduce((sum, t) => sum + parseFloat(String(t.total || 0)), 0);
  const sellVolume = userTrades
    .filter(t => !VIRTUAL_BOT_IDS.includes(t.seller_id))
    .reduce((sum, t) => sum + parseFloat(String(t.total || 0)), 0);
  
  const totalPressure = buyVolume + sellVolume || 1;
  
  return {
    vwap,
    lastRealTradePrice,
    buyPressure: buyVolume / totalPressure,
    sellPressure: sellVolume / totalPressure,
    suggestedMidPrice: (vwap + lastRealTradePrice) / 2,
  };
}
```

### Smart Order Placement

```typescript
// In SmartOrderBook.build() - ADD context-aware order generation

static build(
  currentPrice: number,
  sentiment: number,
  volatility: number,
  activeBots: BotPersonality[],
  tokenMultipliers?: TokenAlgorithmMultipliers,
  poolDistribution?: PoolDistribution,
  open24h?: number,
  tradeContext?: TradeContext  // NEW PARAMETER
): { buyOrders: any[]; sellOrders: any[] } {
  
  // Use trade context to adjust mid price
  let adaptedMidPrice = currentPrice;
  if (tradeContext && tradeContext.vwap > 0) {
    // Weight: 70% pattern price, 30% recent trade VWAP
    adaptedMidPrice = currentPrice * 0.7 + tradeContext.vwap * 0.3;
    console.log(`[Smart Bot] Adapted mid: $${adaptedMidPrice.toFixed(4)} (pattern: $${currentPrice.toFixed(4)}, vwap: $${tradeContext.vwap.toFixed(4)})`);
  }
  
  // Adjust spread based on buy/sell pressure
  let spreadBias = 0;
  if (tradeContext) {
    if (tradeContext.buyPressure > 0.6) {
      // More buyers than sellers - move asks closer (supply liquidity)
      spreadBias = -0.001; // 0.1% tighter on ask side
    } else if (tradeContext.sellPressure > 0.6) {
      // More sellers - move bids closer
      spreadBias = 0.001; // 0.1% tighter on bid side
    }
  }
  
  // Generate orders around adapted mid price
  const { denseBuys, denseSells } = this.generateDenseOrderLadder(
    adaptedMidPrice,  // Use adapted price, not raw pattern price
    tickSize, 
    pool, 
    isPumped, 
    pumpPercent,
    open24h,
    spreadBias  // Pass spread adjustment
  );
  
  // ... rest of order generation
}
```

### Pool Auto-Analysis (No Limit Needed)

```typescript
// Bot should AUTO-DETECT available liquidity and trade accordingly

function getPoolAwareTradingLimits(
  pool: PoolDistribution,
  midPrice: number,
  botCount: number
): { maxBuyUsd: number; maxSellTokens: number; reservePercent: number } {
  const totalPoolValue = pool.totalUsdt + (pool.totalTokens * midPrice);
  
  // Dynamic reserve: smaller pools need higher reserve
  const reservePercent = totalPoolValue < 1000 ? 0.5 :  // 50% reserve for tiny pools
                         totalPoolValue < 5000 ? 0.4 :  // 40% for small
                         totalPoolValue < 20000 ? 0.3 : // 30% for medium
                         0.2;                           // 20% for large pools
  
  const availableUsdt = pool.totalUsdt * (1 - reservePercent);
  const availableTokens = pool.totalTokens * (1 - reservePercent);
  
  // Split among bots
  const perBotUsdt = availableUsdt / Math.max(1, botCount);
  const perBotTokens = availableTokens / Math.max(1, botCount);
  
  // Per-trade limits (max 10% of bot allocation per trade)
  return {
    maxBuyUsd: perBotUsdt * 0.1,
    maxSellTokens: perBotTokens * 0.1,
    reservePercent,
  };
}
```

---

## সমস্যা ৩: Chart Candle Algorithm

### বর্তমান সমস্যা

1. **Huge Price Swings**: GHF 23:06 ($1.39) থেকে 23:25 ($1.47) = 5.8% jump in 19 minutes
2. **Bot-Generated Trades**: সব trades bot vs bot হচ্ছে যা fake price movement তৈরি করছে
3. **Wick অনেক ছোট**: 0.002% - 0.02% wick কিন্তু body 1-2% swing

### সমাধান ১: Candle Generator এ Realistic Wick

**File: `supabase/functions/candle-generator/index.ts`**

```typescript
// CURRENT: Wick too small (0.00002 - 0.00008%)
const baseWickPercent = 0.00002 + Math.random() * 0.00006;

// FIX: More visible wicks (0.1% - 0.5% of candle body)
function generateRealisticWicks(
  openPrice: number,
  closePrice: number,
  existingHigh: number,
  existingLow: number,
  timeframe: string
): { highPrice: number; lowPrice: number } {
  const candleHigh = Math.max(openPrice, closePrice);
  const candleLow = Math.min(openPrice, closePrice);
  const bodySize = Math.abs(closePrice - openPrice);
  const isBullish = closePrice >= openPrice;
  
  // Timeframe multiplier
  const tfMult: Record<string, number> = {
    '1m': 0.3, '5m': 0.5, '15m': 0.7, '1h': 1.0, '4h': 1.2, '1D': 1.5,
  };
  const mult = tfMult[timeframe] || 1.0;
  
  // REALISTIC WICK: 10% - 50% of body size
  const wickRatio = 0.1 + Math.random() * 0.4;
  const wickSize = bodySize * wickRatio * mult;
  
  // Probabilistic wick placement
  const upperWickProb = isBullish ? 0.3 : 0.6;
  const lowerWickProb = isBullish ? 0.6 : 0.3;
  
  let upperWick = candleHigh;
  let lowerWick = candleLow;
  
  if (Math.random() < upperWickProb) {
    upperWick = candleHigh + wickSize * Math.random();
  }
  if (Math.random() < lowerWickProb) {
    lowerWick = candleLow - wickSize * Math.random();
  }
  
  // Cap wicks at 1% of candle price
  const maxWick = openPrice * 0.01;
  upperWick = Math.min(upperWick, candleHigh + maxWick);
  lowerWick = Math.max(lowerWick, candleLow - maxWick);
  
  return {
    highPrice: Math.max(existingHigh, upperWick, candleHigh),
    lowPrice: Math.min(existingLow, lowerWick, candleLow),
  };
}
```

### সমাধান ২: Market Maker Price Movement Limit

**File: `supabase/functions/smart-market-maker/index.ts`**

```typescript
// CURRENT: 0.08% per cycle but compounding creates 5%+ swings
patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, 0.0008);

// FIX: Stricter cumulative daily limit enforcement
const MAX_CUMULATIVE_DAILY_CHANGE = 0.03; // 3% max per day

// Track cumulative change from daily open
const dailyChange = Math.abs(patternPrice - marketState.dailyOpenPrice) / marketState.dailyOpenPrice;

if (dailyChange > MAX_CUMULATIVE_DAILY_CHANGE) {
  // Force price back toward daily open
  const pullbackStrength = (dailyChange - MAX_CUMULATIVE_DAILY_CHANGE) * 10;
  patternPrice = patternPrice + (marketState.dailyOpenPrice - patternPrice) * pullbackStrength;
  console.log(`[Daily Cap] ${token.symbol}: Forced pullback, daily change was ${(dailyChange*100).toFixed(2)}%`);
}

// Also reduce per-tick movement
const MAX_TICK_MOVE = 0.0003; // 0.03% per tick (was 0.08%)
patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, MAX_TICK_MOVE);
```

---

## Implementation Summary

| File | পরিবর্তন |
|------|----------|
| `supabase/functions/trading-engine/index.ts` | Wider matching band (3%), orderbook-derived mid price |
| `supabase/functions/smart-market-maker/index.ts` | Trade context analysis, adaptive order placement, stricter daily cap |
| `supabase/functions/candle-generator/index.ts` | Realistic wick generation (10-50% of body) |

---

## Expected Behavior After Fix

```text
Before:                                    After:
├─ Orders don't match                     ├─ 3% band + orderbook-mid matching
├─ Bot places fixed-spread orders         ├─ Bot adapts to real trade VWAP
├─ 5%+ daily price swings                 ├─ 3% max daily cap enforced
├─ Tiny/no visible wicks                  ├─ Wicks 10-50% of candle body
└─ User trades but no liquidity           └─ Bot provides liquidity at VWAP
```

---

## Technical Details

### Matching Engine Flow (After Fix)

```text
1. Get all open orders
2. Calculate orderbook mid = (best_bid + best_ask) / 2
3. Apply 3% band around orderbook mid
4. Sort: Real users first, then by price-time priority
5. Match crossing orders (buy.price >= sell.price)
6. Execute, update balances
7. If liquidity consumed → instant refill at last trade price
```

### Smart Bot Order Flow (After Fix)

```text
1. Fetch recent real trades (last 5 min)
2. Calculate VWAP and buy/sell pressure
3. Adapt mid price: 70% pattern + 30% VWAP
4. Calculate pool-aware limits (no manual limit needed)
5. Generate orders with spread bias based on pressure
6. Place orders around adapted mid price
```

### Candle Generation Flow (After Fix)

```text
1. Get current token price
2. Find or create candle for current period
3. Update OHLC from actual trades
4. Generate realistic wicks (10-50% of body)
5. Cap wicks at 1% of price
6. Save updated candle
```
