
# Adaptive Tight Spread Market Maker Enhancement

## ✅ IMPLEMENTED

বর্তমান `smart-market-maker/index.ts` এ আপডেট করা হয়েছে:
- Avellaneda-Stoikov spread calculation (0.02% min to 2% max)
- 30 levels per side order book
- Safety switch at 2% spread

## Proposed Improvements

### 1. Price Synchronization (500ms Polling)

```typescript
const PRICE_SYNC_CONFIG = {
  POLLING_INTERVAL_MS: 500,        // Fetch market price every 500ms
  MAX_DEVIATION_PERCENT: 0.005,    // 0.5% max deviation from market
  STALE_PRICE_MS: 2000,            // Price older than 2s = stale
};
```

**Implementation:**
- Edge function triggered every 500ms via cron or realtime
- Store `last_synced_price` and `synced_at` timestamp per token
- Skip trading if price data is stale (>2 seconds old)

---

### 2. Ultra-Tight Spread Formula

```text
Current Spread: 0.02% - 2% (Avellaneda-Stoikov)
New Spread:     0.1% fixed (0.05% each side)

BUY ORDER:   Market_Price × (1 - 0.001) = 0.1% below
SELL ORDER:  Market_Price × (1 + 0.001) = 0.1% above

Example: Market = $10.45
  → Buy  @ $10.4395
  → Sell @ $10.4605
```

**Formula update in code:**
```typescript
const TIGHT_SPREAD_CONFIG = {
  HALF_SPREAD_PERCENT: 0.001,      // 0.1% each side
  TOTAL_SPREAD_PERCENT: 0.002,     // 0.2% total spread
};

const bidPrice = midPrice * (1 - TIGHT_SPREAD_CONFIG.HALF_SPREAD_PERCENT);
const askPrice = midPrice * (1 + TIGHT_SPREAD_CONFIG.HALF_SPREAD_PERCENT);
```

---

### 3. Automatic Order Cleanup (Price Drift Guard)

```text
Trigger: Price moves > 0.2% from existing order prices
Action:  Cancel ALL stale orders → Replace with new tight orders

Example:
  - Last order placed @ $10.45
  - Current price = $10.48 (+0.29% move)
  - 0.29% > 0.2% threshold → CANCEL & REPLACE
```

**Implementation:**
```typescript
const ORDER_CLEANUP_CONFIG = {
  PRICE_DRIFT_THRESHOLD: 0.002,    // 0.2% drift triggers cleanup
  CLEANUP_BATCH_SIZE: 100,         // Cancel up to 100 orders at once
};

async function cleanupStaleOrders(tokenId: string, currentPrice: number) {
  const driftThreshold = currentPrice * ORDER_CLEANUP_CONFIG.PRICE_DRIFT_THRESHOLD;
  
  // Cancel orders where |order_price - current_price| > threshold
  await supabase.from('orders')
    .delete()
    .eq('token_id', tokenId)
    .in('user_id', VIRTUAL_BOT_IDS)
    .or(`price.lt.${currentPrice - driftThreshold},price.gt.${currentPrice + driftThreshold}`);
}
```

---

### 4. Deviation Guard (Hard Cap)

```text
Maximum Allowed Gap: 0.3% from last trade price

If last_trade = $10.45:
  - Block orders above $10.48 (+0.29%)
  - Block orders below $10.42 (-0.29%)
```

**Implementation:**
```typescript
const DEVIATION_GUARD = {
  MAX_GAP_PERCENT: 0.003,          // 0.3% max gap from last trade
};

function isOrderWithinBounds(orderPrice: number, lastTradePrice: number): boolean {
  const maxPrice = lastTradePrice * (1 + DEVIATION_GUARD.MAX_GAP_PERCENT);
  const minPrice = lastTradePrice * (1 - DEVIATION_GUARD.MAX_GAP_PERCENT);
  return orderPrice >= minPrice && orderPrice <= maxPrice;
}
```

---

## Files to Modify

| File | Changes |
|------|---------|
| `supabase/functions/smart-market-maker/index.ts` | Add tight spread config, cleanup logic, deviation guard |
| `supabase/functions/init-trading/index.ts` | Increase call frequency to 500ms if needed |

---

## Configuration Summary

| Parameter | Current | New |
|-----------|---------|-----|
| Spread | 0.02% - 2% (dynamic) | 0.2% fixed |
| Price Sync | 60s | 500ms |
| Order Cleanup Trigger | 50% of spread | 0.2% price drift |
| Max Deviation | 10% (price validation) | 0.3% (hard cap) |

---

## Data Flow

```text
┌─────────────────────────────────────────────────────────────┐
│              EVERY 500ms: PRICE SYNC TICK                   │
└─────────────────────────────┬───────────────────────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ 1. Fetch current market price │
               │ 2. Check if stale (>2s old)   │
               └──────────────┬───────────────┘
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                    ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ STALE PRICE     │  │ PRICE DRIFTED   │  │ PRICE STABLE    │
│ Skip this tick  │  │ >0.2% from orders│ │ <0.2% drift     │
│                 │  │ → CLEANUP & REPLACE│ │ → Do nothing  │
└─────────────────┘  └────────┬────────┘  └─────────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ 3. Place new tight orders:   │
               │    BID = Price × 0.999       │
               │    ASK = Price × 1.001       │
               └──────────────────────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ 4. Deviation Guard Check:    │
               │    Block if gap > 0.3%       │
               └──────────────────────────────┘
```

---

## Benefits

| Feature | Benefit |
|---------|---------|
| 500ms sync | Near real-time price tracking |
| 0.2% spread | Competitive, professional trading |
| Auto cleanup | No stale orders cluttering book |
| 0.3% hard cap | Prevents price gapping/manipulation |

