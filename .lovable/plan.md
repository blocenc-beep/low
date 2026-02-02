
# Smart Bot এবং Pool-Scaled Orderbook Fix Plan

## সমস্যা সারসংক্ষেপ

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         বর্তমান সমস্যা                               │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  1️⃣ ORDER SIZE ISSUE:                                               │
│     └─► Fixed $5-$50 orders হচ্ছে Pool size $1,100 থাকলেও         │
│     └─► ORDER_SIZE_TIERS pool এর সাথে scale করছে না               │
│                                                                      │
│  2️⃣ ORDERBOOK EMPTY ISSUE:                                          │
│     └─► 15 সেকেন্ড gap এ নতুন bot orders place হচ্ছে না            │
│     └─► Trading Engine ম্যাচ করলে orderbook খালি হয়ে যায়          │
│     └─► Flash Liquidity আছে কিন্তু কাজ করছে না ঠিকমতো             │
│                                                                      │
│  3️⃣ BOT BALANCE ISSUE:                                              │
│     └─► 8 bots আছে কিন্তু pool balance ব্যবহার হচ্ছে না সঠিকভাবে │
│     └─► market_maker_bots.usdt_balance = 5000 (individual)          │
│     └─► কিন্তু এগুলো actual order এ reflect হচ্ছে না              │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

---

## সমাধান পরিকল্পনা

### 1. Pool-Scaled Order Sizes

**File:** `supabase/functions/smart-market-maker/index.ts`

**সমস্যা:** Line 249-256 এ `ORDER_SIZE_TIERS` fixed values:
```typescript
ORDER_SIZE_TIERS: [
  { weight: 0.60, min: 5, max: 50, name: 'retail' },      // Fixed $5-50
  { weight: 0.25, min: 50, max: 200, name: 'active' },
  ...
]
```

**সমাধান:** Pool size এর উপর ভিত্তি করে Dynamic scaling:

```typescript
// NEW: Pool-aware order sizing
function getScaledOrderTiers(poolUsdt: number, poolTokens: number, price: number) {
  const totalPoolValue = poolUsdt + (poolTokens * price);
  
  // Scale factor based on pool size (baseline: $1000 pool)
  const scaleFactor = Math.max(0.5, Math.min(5, totalPoolValue / 1000));
  
  // Small pool ($100-$500): Very small orders
  if (totalPoolValue < 500) {
    return [
      { weight: 0.70, min: 1, max: 10 * scaleFactor, name: 'micro' },
      { weight: 0.25, min: 10, max: 25 * scaleFactor, name: 'retail' },
      { weight: 0.05, min: 25, max: 50 * scaleFactor, name: 'active' },
    ];
  }
  
  // Medium pool ($500-$5000): Standard orders
  if (totalPoolValue < 5000) {
    return [
      { weight: 0.55, min: 5, max: 25 * scaleFactor, name: 'retail' },
      { weight: 0.30, min: 25, max: 100 * scaleFactor, name: 'active' },
      { weight: 0.12, min: 100, max: 300 * scaleFactor, name: 'large' },
      { weight: 0.03, min: 300, max: 500 * scaleFactor, name: 'whale' },
    ];
  }
  
  // Large pool ($5000+): Bigger orders
  return [
    { weight: 0.50, min: 10, max: 50 * scaleFactor, name: 'retail' },
    { weight: 0.28, min: 50, max: 200 * scaleFactor, name: 'active' },
    { weight: 0.15, min: 200, max: 1000 * scaleFactor, name: 'large' },
    { weight: 0.07, min: 1000, max: 5000 * scaleFactor, name: 'whale' },
  ];
}
```

**ফলাফল:** GHF এর $2,200 pool এর জন্য:
- Retail: $5-$27 (55%)
- Active: $27-$110 (30%)  
- Large: $110-$330 (12%)
- Whale: $330-$550 (3%)

---

### 2. Instant Liquidity Refill (Orderbook Empty Fix)

**File:** `supabase/functions/trading-engine/index.ts`

**সমস্যা:** ম্যাচ হওয়ার পর bot orders শেষ হয়ে যায়, 15 সেকেন্ড পরে নতুন আসে।

**সমাধান:** Trading Engine এ ম্যাচ শেষে **instant bot orders** place করা:

```typescript
// After all matches processed, refill orderbook immediately
if (matches.length > 0) {
  const filledBuyCount = matches.filter(m => /* buy orders that got filled */).length;
  const filledSellCount = matches.filter(m => /* sell orders that got filled */).length;
  
  // If significant liquidity consumed, inject new orders immediately
  if (filledBuyCount > 2 || filledSellCount > 2) {
    // Insert replacement bot orders around current price
    const refillOrders = generateRefillOrders(
      token.id, 
      lastTradePrice, 
      poolData,
      Math.max(filledBuyCount, filledSellCount) * 2  // 2x replacement
    );
    
    await supabase.from('orders').insert(refillOrders);
    console.log(`[Engine] ${token.symbol}: Refilled ${refillOrders.length} orders after ${matches.length} matches`);
  }
}
```

**নতুন Function:**
```typescript
function generateRefillOrders(
  tokenId: string, 
  price: number, 
  pool: PoolData | null,
  count: number
): OrderInsert[] {
  const orders: OrderInsert[] = [];
  const halfCount = Math.ceil(count / 2);
  
  for (let i = 0; i < halfCount; i++) {
    const spread = 0.002 + (i * 0.001); // 0.2% to 0.7% from mid
    
    // Buy order
    const buyPrice = price * (1 - spread);
    const buySize = 20 + Math.random() * 30; // $20-50 orders
    orders.push({
      token_id: tokenId,
      user_id: VIRTUAL_BOT_IDS[i % 10],
      side: 'buy',
      order_type: 'limit',
      price: buyPrice,
      amount: buySize / buyPrice,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
    
    // Sell order
    const sellPrice = price * (1 + spread);
    const sellSize = 20 + Math.random() * 30;
    orders.push({
      token_id: tokenId,
      user_id: VIRTUAL_BOT_IDS[(i + 5) % 10],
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
```

---

### 3. Ensure Minimum Orderbook Depth

**File:** `supabase/functions/smart-market-maker/index.ts`

**সমাধান:** Orderbook build করার সময় **minimum guaranteed orders** ensure করা:

```typescript
// NEW: Ensure minimum orderbook depth based on pool size
function ensureMinimumDepth(
  buyOrders: Order[], 
  sellOrders: Order[], 
  midPrice: number, 
  pool: PoolDistribution
): { buyOrders: Order[]; sellOrders: Order[] } {
  const totalPoolValue = pool.totalUsdt + (pool.totalTokens * midPrice);
  
  // Minimum orders based on pool value
  const minOrders = totalPoolValue > 5000 ? 15 : 
                    totalPoolValue > 1000 ? 10 : 
                    totalPoolValue > 500 ? 6 : 4;
  
  // Add more buy orders if needed
  while (buyOrders.length < minOrders) {
    const idx = buyOrders.length;
    const offset = 0.002 + (idx * 0.001);
    const price = midPrice * (1 - offset);
    const size = generatePoolAwareSize(pool, price);
    
    buyOrders.push({
      user_id: VIRTUAL_BOT_IDS[idx % 10],
      side: 'buy',
      order_type: 'limit',
      price: roundToTick(price, SPREAD_CONFIG.TICK_SIZE),
      amount: size / price,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
  }
  
  // Add more sell orders if needed  
  while (sellOrders.length < minOrders) {
    const idx = sellOrders.length;
    const offset = 0.002 + (idx * 0.001);
    const price = midPrice * (1 + offset);
    const size = generatePoolAwareSize(pool, price);
    
    sellOrders.push({
      user_id: VIRTUAL_BOT_IDS[(idx + 5) % 10],
      side: 'sell',
      order_type: 'limit',
      price: roundToTick(price, SPREAD_CONFIG.TICK_SIZE),
      amount: size / price,
      filled_amount: 0,
      is_bot: true,
      status: 'open',
    });
  }
  
  return { buyOrders, sellOrders };
}
```

---

### 4. Better Bot Balance Utilization

**File:** `supabase/functions/smart-market-maker/index.ts`

**বর্তমান সমস্যা:** বটগুলোর individual balance আছে কিন্তু ব্যবহার হচ্ছে না।

**সমাধান:** Bot individual balance থেকে order size calculate করা:

```typescript
// Load actual bot balances from market_maker_bots
async function loadBotBalances(supabase: any, tokenId: string): Promise<Map<string, { usdt: number; tokens: number }>> {
  const { data: bots } = await supabase
    .from('market_maker_bots')
    .select('bot_index, usdt_balance, token_balance')
    .eq('token_id', tokenId)
    .eq('status', 'active');
  
  const balanceMap = new Map();
  
  if (bots) {
    bots.forEach((bot, idx) => {
      const botId = VIRTUAL_BOT_IDS[bot.bot_index - 1] || VIRTUAL_BOT_IDS[idx];
      balanceMap.set(botId, {
        usdt: parseFloat(String(bot.usdt_balance || 0)),
        tokens: parseFloat(String(bot.token_balance || 0)),
      });
    });
  }
  
  return balanceMap;
}

// Use in order generation
function generateBotOrder(
  botId: string, 
  side: 'buy' | 'sell', 
  price: number,
  botBalances: Map<string, { usdt: number; tokens: number }>
): Order | null {
  const balance = botBalances.get(botId);
  if (!balance) return null;
  
  if (side === 'buy') {
    const maxBuyUsdt = balance.usdt * 0.2; // Use max 20% per order
    if (maxBuyUsdt < 1) return null; // Skip if < $1
    
    const size = Math.min(maxBuyUsdt, generateScaledOrderSize(balance.usdt));
    return { /* order with size */ };
  } else {
    const maxSellTokens = balance.tokens * 0.2;
    if (maxSellTokens * price < 1) return null;
    
    const size = Math.min(maxSellTokens * price, generateScaledOrderSize(balance.tokens * price));
    return { /* order with size */ };
  }
}
```

---

## Bot সংখ্যা Analysis

```text
┌─────────────────────────────────────────────────────────────┐
│                   Current Bot Setup                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Token   │ Pool USDT  │ Pool Tokens │ Bots │ Status        │
│  ────────┼────────────┼─────────────┼──────┼───────────    │
│  BTC     │ $500,000   │ 5           │ 8    │ ✅ Adequate   │
│  TON     │ $100,000   │ 15,000      │ 8    │ ✅ Adequate   │
│  GHF     │ $1,100     │ 1,100       │ 8    │ ✅ Adequate   │
│  GGF     │ $47,695    │ 175,000     │ 0    │ ❌ NEEDS FIX  │
│                                                             │
│  8 bots sufficient for:                                     │
│  - Small pools (<$5k): 8 bots = plenty                      │
│  - Medium pools ($5k-$50k): 8 bots = good                  │
│  - Large pools ($50k+): 8 bots = minimum, 12-16 better     │
│                                                             │
│  VERDICT: 8 bots যথেষ্ট for current pool sizes             │
│  GGF needs bot creation (0 bots found)                      │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Files to Modify

| File | পরিবর্তন |
|------|----------|
| `supabase/functions/smart-market-maker/index.ts` | Pool-scaled order sizes, minimum depth, bot balance usage |
| `supabase/functions/trading-engine/index.ts` | Instant liquidity refill after matches |

---

## Expected Behavior After Fix

```text
Before:                              After:
├─ Fixed $5-50 orders               ├─ Pool-scaled $5-$500 orders
├─ Orderbook empty 15s              ├─ Instant refill after match
├─ 8 small orders total             ├─ Minimum 10-15 orders always
├─ Bot balance ignored              ├─ Bot balance limits respected
└─ GGF: 0 bots                      └─ GGF: 8 bots created
```

---

## Technical Summary

1. **Dynamic Order Sizing**: Pool value $2,200 → orders scale to $5-$550 range
2. **Instant Refill**: Trading Engine refills orderbook immediately after matches
3. **Minimum Depth**: Always maintain 6-15 orders per side based on pool
4. **Bot Balance Usage**: Each bot's individual balance limits their order sizes
5. **GGF Fix**: Create 8 bots for GGF token (currently has 0)
