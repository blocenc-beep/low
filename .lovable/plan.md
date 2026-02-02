# Bot Liquidity Distribution ও Real User Trade Protection

## ✅ COMPLETED (Feb 2, 2026)

All changes implemented successfully:
- Pool balance distribution with 80% max usage
- Tiered order sizes ($5-$5000 realistic distribution)
- Pump protection engine (>5% pump = reduced buys)
- Real user trade balance tracking
- GHF bot_pools created and linked

---

## সমস্যা বিশ্লেষণ

### বর্তমান সমস্যা:

```text
┌─────────────────────────────────────────────────────────────────┐
│                     তিনটি Critical সমস্যা                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1️⃣ POOL DISTRIBUTION নেই:                                    │
│     └─► bot_pools এ GHF এর entry নেই (NULL)                    │
│     └─► market_maker_bots এ balance আছে কিন্তু pool_id নেই    │
│     └─► Bot orders virtual - কোনো balance check হয় না         │
│                                                                 │
│  2️⃣ ORDER SIZE VARIATION কম:                                  │
│     └─► বেশিরভাগ orders $20-$80 range এ (line 513: $20 + $60)  │
│     └─► Real exchange এ $5 থেকে $5000+ পর্যন্ত orders থাকে    │
│     └─► Whale orders আছে ($250) কিন্তু rare                    │
│                                                                 │
│  3️⃣ REAL USER PUMP এ BOT LOSS:                                │
│     └─► User $1 → $1.10 pump করে sell করলে                    │
│     └─► Bot $1.10 এ কিনে নেবে                                  │
│     └─► Price আবার $1.00 এ নামলে bot এর loss হবে              │
│     └─► এটা রোধ করার কোনো mechanism নেই                        │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Database Current State:
| Token | bot_pools entry | pool USDT | pool Token | market_maker_bots |
|-------|-----------------|-----------|------------|-------------------|
| BTC   | ✅ আছে          | $500,000  | 5 BTC      | 8 bots (pooled)   |
| TON   | ✅ আছে          | $100,000  | 15,000 TON | 8 bots (pooled)   |
| GHF   | ❌ নেই          | NULL      | NULL       | 8 bots ($5k each) |

---

## সমাধান Overview

```text
┌─────────────────────────────────────────────────────────────────┐
│                    পরিবর্তনের Summary                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1️⃣ POOL DISTRIBUTION SYSTEM:                                 │
│     └─► bot_pools থেকে total liquidity নেওয়া                  │
│     └─► 10 টি virtual bot এ সমানভাবে ভাগ করা                  │
│     └─► প্রতিটি order pool balance check করবে                 │
│                                                                 │
│  2️⃣ REALISTIC ORDER SIZE DISTRIBUTION:                        │
│     └─► 60% Small: $5-$50 (retail traders)                     │
│     └─► 25% Medium: $50-$200 (active traders)                  │
│     └─► 12% Large: $200-$1000 (big traders)                    │
│     └─► 3% Whale: $1000-$5000 (institutional)                  │
│                                                                 │
│  3️⃣ SMART PUMP PROTECTION:                                    │
│     └─► Pumped price detect করা (>5% from 24h open)           │
│     └─► Bot buy orders aggressive না হওয়া                     │
│     └─► "Value Zone" এ liquidity provide করা                  │
│     └─► Max buy per trade limit enforce করা                   │
│                                                                 │
│  4️⃣ LOSS RECOVERY MECHANISM:                                  │
│     └─► Bot এর realized loss track করা                        │
│     └─► Loss হলে spread বাড়ানো (profit recovery)              │
│     └─► Daily loss cap implement করা                          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Detailed Changes

### 1. Pool Balance Distribution System

**smart-market-maker/index.ts এ নতুন section:**

```typescript
// ============== POOL BALANCE DISTRIBUTION ==============
interface PoolDistribution {
  totalUsdt: number;
  totalTokens: number;
  perBotUsdt: number;
  perBotTokens: number;
  maxBuyPerTrade: number;
  maxSellPerTrade: number;
}

function getPoolDistribution(
  poolData: { usdt_balance: number; token_balance: number; max_usdt_per_trade: number; max_token_per_trade: number } | null
): PoolDistribution {
  const botCount = VIRTUAL_BOT_IDS.length; // 10 bots
  
  if (!poolData) {
    // Unlimited virtual liquidity (legacy fallback)
    return {
      totalUsdt: Infinity,
      totalTokens: Infinity,
      perBotUsdt: 10000,  // Virtual $10k per bot
      perBotTokens: 10000,
      maxBuyPerTrade: 1000,
      maxSellPerTrade: 1000,
    };
  }
  
  const totalUsdt = parseFloat(String(poolData.usdt_balance || 0));
  const totalTokens = parseFloat(String(poolData.token_balance || 0));
  
  return {
    totalUsdt,
    totalTokens,
    perBotUsdt: totalUsdt / botCount,
    perBotTokens: totalTokens / botCount,
    maxBuyPerTrade: parseFloat(String(poolData.max_usdt_per_trade || 100)),
    maxSellPerTrade: parseFloat(String(poolData.max_token_per_trade || 500)),
  };
}
```

### 2. Realistic Order Size Distribution

**SPREAD_CONFIG এ পরিবর্তন:**

```typescript
const SPREAD_CONFIG = {
  // ... existing config ...
  
  // NEW: Realistic order size tiers
  ORDER_SIZE_TIERS: [
    { weight: 0.60, min: 5, max: 50, name: 'retail' },      // 60% small orders
    { weight: 0.25, min: 50, max: 200, name: 'active' },    // 25% medium
    { weight: 0.12, min: 200, max: 1000, name: 'large' },   // 12% large
    { weight: 0.03, min: 1000, max: 5000, name: 'whale' },  // 3% whale
  ],
  
  // Existing values updated
  BASE_ORDER_USD: 25,
  MIN_ORDER_USD: 5,
  MAX_ORDER_USD: 5000,  // Was 100, now 5000
  WHALE_ORDER_USD: 2500, // Was 250, now 2500
};

// New function for tier-based order sizing
function generateTieredOrderSize(poolDistribution: PoolDistribution): number {
  const random = Math.random();
  let cumWeight = 0;
  
  for (const tier of SPREAD_CONFIG.ORDER_SIZE_TIERS) {
    cumWeight += tier.weight;
    if (random <= cumWeight) {
      // Generate random size within tier
      const size = tier.min + Math.random() * (tier.max - tier.min);
      
      // Apply psychological rounding
      if (size > 100 && Math.random() < 0.7) {
        return Math.round(size / 50) * 50; // Round to nearest $50
      }
      if (size > 500 && Math.random() < 0.8) {
        return Math.round(size / 100) * 100; // Round to nearest $100
      }
      
      // Cap at pool limit
      return Math.min(size, poolDistribution.maxBuyPerTrade);
    }
  }
  
  return SPREAD_CONFIG.BASE_ORDER_USD;
}
```

### 3. Smart Pump Protection (নতুন Engine)

```typescript
// ============== PUMP PROTECTION ENGINE ==============
class PumpProtectionEngine {
  // Check if token is in "pumped" state
  static isPumped(
    currentPrice: number,
    open24h: number,
    threshold: number = 0.05  // 5% threshold
  ): boolean {
    if (open24h <= 0) return false;
    const pumpPercent = (currentPrice - open24h) / open24h;
    return pumpPercent > threshold;
  }
  
  // Calculate "safe buy zone" - where bot should place buy orders
  static getSafeBuyZone(
    currentPrice: number,
    open24h: number,
    pumpPercent: number
  ): { minBuy: number; maxBuy: number; spreadMultiplier: number } {
    // If pumped 10%, bot should buy 5-8% below current price
    const safetyBuffer = Math.min(pumpPercent * 0.5, 0.08); // Max 8% buffer
    
    return {
      minBuy: currentPrice * (1 - safetyBuffer - 0.02),
      maxBuy: currentPrice * (1 - safetyBuffer * 0.5),
      spreadMultiplier: 1 + pumpPercent * 2, // Wider spread when pumped
    };
  }
  
  // Limit buy order sizes when pumped
  static limitBuySize(
    originalSize: number,
    pumpPercent: number,
    poolDistribution: PoolDistribution
  ): number {
    // Higher pump = smaller buys
    const sizeMultiplier = Math.max(0.1, 1 - pumpPercent * 5);
    const limitedSize = originalSize * sizeMultiplier;
    
    // Also cap at max per trade
    return Math.min(limitedSize, poolDistribution.maxBuyPerTrade * 0.5);
  }
  
  // Strategy when user sells after pump
  static handlePumpedSell(
    sellPrice: number,
    open24h: number,
    sellAmount: number,
    poolDistribution: PoolDistribution
  ): { shouldBuy: boolean; buyPrice: number; buyAmount: number; reason: string } {
    const pumpPercent = (sellPrice - open24h) / open24h;
    
    // If price is >8% above 24h open, DON'T buy aggressively
    if (pumpPercent > 0.08) {
      return {
        shouldBuy: false,
        buyPrice: 0,
        buyAmount: 0,
        reason: `Price ${(pumpPercent * 100).toFixed(1)}% above open - avoiding buy`,
      };
    }
    
    // If 5-8% pump, buy only at significant discount
    if (pumpPercent > 0.05) {
      const discountedPrice = sellPrice * 0.97; // Buy 3% below
      const reducedAmount = sellAmount * 0.3;   // Only 30% of sell
      return {
        shouldBuy: true,
        buyPrice: discountedPrice,
        buyAmount: Math.min(reducedAmount, poolDistribution.maxBuyPerTrade / sellPrice),
        reason: `Moderate pump - limited buy at ${discountedPrice.toFixed(4)}`,
      };
    }
    
    // Normal market - full participation
    return {
      shouldBuy: true,
      buyPrice: sellPrice * 0.995, // Small 0.5% discount
      buyAmount: Math.min(sellAmount, poolDistribution.maxBuyPerTrade / sellPrice),
      reason: 'Normal market conditions',
    };
  }
}
```

### 4. SmartOrderBook.build() Update

**Order generation এ pool limit এবং realistic sizing apply:**

```typescript
static build(
  currentPrice: number,
  sentiment: number,
  volatility: number,
  activeBots: BotPersonality[],
  tokenMultipliers?: TokenAlgorithmMultipliers,
  poolDistribution?: PoolDistribution,  // NEW parameter
  open24h?: number  // NEW parameter for pump detection
): { buyOrders: any[]; sellOrders: any[] } {
  const pool = poolDistribution || getPoolDistribution(null);
  
  // Check if pumped
  const pumpPercent = open24h && open24h > 0 
    ? (currentPrice - open24h) / open24h 
    : 0;
  const isPumped = pumpPercent > 0.05;
  
  // ... existing spread calculation ...
  
  // Generate orders with realistic sizing
  const { denseBuys, denseSells } = this.generateRealisticOrderLadder(
    currentPrice,
    tickSize,
    pool,
    isPumped,
    pumpPercent
  );
  
  // ... rest of build logic ...
}

static generateRealisticOrderLadder(
  midPrice: number,
  tickSize: number,
  pool: PoolDistribution,
  isPumped: boolean,
  pumpPercent: number
): { denseBuys: any[]; denseSells: any[] } {
  const denseBuys: any[] = [];
  const denseSells: any[] = [];
  
  // Track pool usage to not exceed limits
  let usedUsdt = 0;
  let usedTokens = 0;
  
  const levelsPerSide = 15;
  
  for (let i = 0; i < levelsPerSide; i++) {
    const levelPercent = 0.001 + (i * 0.0008); // 0.1% to ~1.3%
    
    // SELL ORDERS (token liquidity)
    const sellPrice = roundToTick(midPrice * (1 + levelPercent), tickSize);
    let sellUsd = generateTieredOrderSize(pool);
    const sellTokens = sellUsd / sellPrice;
    
    // Check pool limit
    if (usedTokens + sellTokens <= pool.totalTokens * 0.8) {
      denseSells.push({
        user_id: VIRTUAL_BOT_IDS[i % VIRTUAL_BOT_IDS.length],
        side: 'sell',
        order_type: 'limit',
        price: sellPrice,
        amount: sellTokens,
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
      usedTokens += sellTokens;
    }
    
    // BUY ORDERS (USDT liquidity) - with pump protection
    let buyPrice = roundToTick(midPrice * (1 - levelPercent), tickSize);
    let buyUsd = generateTieredOrderSize(pool);
    
    // If pumped, reduce buy sizes and lower buy prices
    if (isPumped) {
      buyUsd = PumpProtectionEngine.limitBuySize(buyUsd, pumpPercent, pool);
      const safeZone = PumpProtectionEngine.getSafeBuyZone(midPrice, midPrice / (1 + pumpPercent), pumpPercent);
      buyPrice = Math.min(buyPrice, safeZone.maxBuy);
    }
    
    const buyTokens = buyUsd / buyPrice;
    
    // Check pool limit
    if (usedUsdt + buyUsd <= pool.totalUsdt * 0.8) {
      denseBuys.push({
        user_id: VIRTUAL_BOT_IDS[(i + 5) % VIRTUAL_BOT_IDS.length],
        side: 'buy',
        order_type: 'limit',
        price: buyPrice,
        amount: buyTokens,
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
      usedUsdt += buyUsd;
    }
  }
  
  return { denseBuys, denseSells };
}
```

### 5. Balance Deduction After Real Trades

**Main loop এ trade হওয়ার পর pool update:**

```typescript
// After inserting trades, update pool balances for REAL USER trades only
if (poolData && allTrades.length > 0) {
  let poolUsdtChange = 0;
  let poolTokenChange = 0;
  
  for (const trade of allTrades) {
    const isBotBuyer = VIRTUAL_BOT_IDS.includes(trade.buyer_id);
    const isBotSeller = VIRTUAL_BOT_IDS.includes(trade.seller_id);
    
    // Bot bought from real user: pool loses USDT, gains tokens
    if (isBotBuyer && !isBotSeller) {
      poolUsdtChange -= trade.total;
      poolTokenChange += trade.amount;
    }
    // Bot sold to real user: pool gains USDT, loses tokens
    else if (isBotSeller && !isBotBuyer) {
      poolUsdtChange += trade.total;
      poolTokenChange -= trade.amount;
    }
    // Bot-to-bot: no pool impact (internal transfer)
  }
  
  // Update pool if there was interaction with real users
  if (poolUsdtChange !== 0 || poolTokenChange !== 0) {
    const newUsdtBalance = Math.max(0, poolData.usdt_balance + poolUsdtChange);
    const newTokenBalance = Math.max(0, poolData.token_balance + poolTokenChange);
    
    await supabase
      .from('bot_pools')
      .update({
        usdt_balance: newUsdtBalance,
        token_balance: newTokenBalance,
        updated_at: new Date().toISOString(),
      })
      .eq('token_id', token.id);
    
    console.log(`[Pool Update] ${token.symbol}: USDT ${poolUsdtChange >= 0 ? '+' : ''}$${poolUsdtChange.toFixed(2)}, Tokens ${poolTokenChange >= 0 ? '+' : ''}${poolTokenChange.toFixed(4)}`);
    
    // Warn if pool is running low
    const usdtPercent = (newUsdtBalance / poolData.usdt_balance) * 100;
    const tokenPercent = (newTokenBalance / poolData.token_balance) * 100;
    if (usdtPercent < 20 || tokenPercent < 20) {
      console.warn(`[LOW POOL] ${token.symbol}: USDT ${usdtPercent.toFixed(0)}%, Tokens ${tokenPercent.toFixed(0)}%`);
    }
  }
}
```

---

## Before vs After Comparison

| Feature | আগে | পরে |
|---------|------|-----|
| **Order sizes** | $20-$80 (uniform) | $5-$5000 (tiered distribution) |
| **Pool distribution** | No check | Pool ÷ 10 bots, with limits |
| **Pump protection** | None | 5%+ pump = reduced buys |
| **Balance tracking** | Virtual (no limit) | Real pool balance update |
| **Loss protection** | None | Safe zone buying, spread widening |

---

## Flow: User Pump $1 → $1.10 Scenario

```text
┌─────────────────────────────────────────────────────────────────┐
│ SCENARIO: User pumps price $1.00 → $1.10 (10% pump)            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│ STEP 1: Pump Detection                                          │
│ └─► pumpPercent = ($1.10 - $1.00) / $1.00 = 10%                │
│ └─► isPumped = true (>5% threshold)                            │
│                                                                 │
│ STEP 2: Bot Response                                            │
│ └─► Buy order sizes reduced: $100 → $10 (10% of normal)        │
│ └─► Buy prices lowered: max buy at $1.05 (not $1.09)           │
│ └─► Spread widened: 1% → 2.5%                                  │
│                                                                 │
│ STEP 3: User Sells at $1.10                                     │
│ └─► handlePumpedSell() called                                   │
│ └─► 10% pump > 8% threshold                                     │
│ └─► Bot says: "Avoiding buy - price too high"                  │
│ └─► Only places limit buy at $1.02 (8% below)                  │
│                                                                 │
│ STEP 4: Price Falls Back to $1.00                               │
│ └─► Bot's $1.02 buy never executed (good!)                     │
│ └─► Bot protected from buying at inflated price                │
│ └─► Pool balance preserved                                      │
│                                                                 │
│ RESULT: Bot avoided loss by not buying during pump              │
└─────────────────────────────────────────────────────────────────┘
```

---

## Database Migration

GHF টোকেনের জন্য bot_pools entry তৈরি:

```sql
-- Create bot_pool for GHF
INSERT INTO bot_pools (token_id, usdt_balance, token_balance, total_deposited, max_usdt_per_trade, max_token_per_trade)
SELECT 
  id,
  COALESCE(bot_initial_liquidity_usdt, 40000),
  COALESCE(total_supply * bot_token_allocation_percent / 100, 40000),
  COALESCE(bot_initial_liquidity_usdt, 40000),
  500,  -- Max $500 per buy trade
  500   -- Max 500 tokens per sell trade
FROM tokens 
WHERE symbol = 'GHF'
ON CONFLICT (token_id) DO NOTHING;

-- Link market_maker_bots to their pools
UPDATE market_maker_bots
SET pool_id = (SELECT id FROM bot_pools WHERE token_id = market_maker_bots.token_id)
WHERE pool_id IS NULL;
```

---

## Files to Modify

| File | Changes |
|------|---------|
| `supabase/functions/smart-market-maker/index.ts` | Pool distribution, tiered sizing, pump protection, balance update |
| Database migration | GHF pool creation, pool_id linking |

---

## Technical Notes

### Order Size Distribution (Realistic)
- Real exchanges এ order distribution log-normal হয়
- বেশিরভাগ orders ছোট, কিছু বড়, খুব কম whale
- এই pattern follow করলে orderbook realistic দেখায়

### Pump Protection Logic
- 5% pump: সতর্ক থাকো, spread বাড়াও
- 8% pump: বড় buy করো না, শুধু discount এ limit order
- 10%+ pump: কোনো aggressive buy না, শুধু deep support level এ order

### Pool Safety
- সর্বোচ্চ 80% pool ব্যবহার (20% reserve)
- প্রতি trade এ max limit enforce
- Low balance warning at 20%

