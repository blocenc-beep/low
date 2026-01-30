

# Client-Side 24h Stats Calculation Engine

## সারসংক্ষেপ

তোমার idea অসাধারণ! বর্তমানে `price_change_24h`, `high_24h`, `low_24h` সার্ভার থেকে আসছে, কিন্তু আমরা এটা **client-side** এ calculate করতে পারি **chart candles** data ব্যবহার করে। এতে:
- Extra server queries = 0
- Real-time accuracy = 100%
- Database field updates এর উপর নির্ভরতা = শূন্য

---

## Current vs Proposed Flow

```text
CURRENT (Server-Dependent):
┌─────────────────────────────────────────────────────┐
│ Server calculates:                                  │
│   • price_change_24h (in tokens table)              │
│   • high_24h / low_24h (via trading-engine)         │
│                                                     │
│ Client subscribes → tokens table → gets values      │
│ (Extra DB columns, extra update pressure)           │
└─────────────────────────────────────────────────────┘

PROPOSED (Client-Side Calculation):
┌─────────────────────────────────────────────────────┐
│ TradingChart loads candles (already happening)      │
│         │                                           │
│         ▼                                           │
│ Client calculates from candles:                     │
│   • 24h High = MAX(high_price) of last 24h candles  │
│   • 24h Low = MIN(low_price) of last 24h candles    │
│   • 24h Change = (current - 24h_ago) / 24h_ago     │
│         │                                           │
│         ▼                                           │
│ Broadcast via Custom Event → All components listen  │
│ (Zero extra server calls!)                          │
└─────────────────────────────────────────────────────┘
```

---

## Technical Implementation

### 1. New Client-Side Stats Calculator Hook

**File:** `src/hooks/useClientStats.ts`

```typescript
interface ClientStats24h {
  high: number;
  low: number;
  change: number;        // Percentage
  openPrice: number;     // 24h ago price
  volume: number;        // 24h volume
}

export const useClientStats = (tokenId: string) => {
  const [stats, setStats] = useState<ClientStats24h>({
    high: 0, low: 0, change: 0, openPrice: 0, volume: 0
  });
  
  // Listen for candle data from TradingChart
  useEffect(() => {
    const handler = (e: CustomEvent) => {
      if (e.detail.tokenId !== tokenId) return;
      
      const { candles, currentPrice } = e.detail;
      const stats = calculate24hStats(candles, currentPrice);
      setStats(stats);
    };
    
    window.addEventListener('candles-loaded', handler);
    return () => window.removeEventListener('candles-loaded', handler);
  }, [tokenId]);
  
  return stats;
};

// Calculate 24h stats from 1m candles (1440 candles = 24h)
function calculate24hStats(candles: Candle[], currentPrice: number): ClientStats24h {
  const now = Date.now();
  const h24Ago = now - 24 * 60 * 60 * 1000;
  
  // Filter candles within last 24h
  const recent = candles.filter(c => 
    new Date(c.timestamp).getTime() >= h24Ago
  );
  
  if (recent.length === 0) {
    return { high: currentPrice, low: currentPrice, change: 0, openPrice: currentPrice, volume: 0 };
  }
  
  const high = Math.max(...recent.map(c => c.high_price));
  const low = Math.min(...recent.map(c => c.low_price));
  const openPrice = recent[0].open_price;
  const volume = recent.reduce((sum, c) => sum + c.volume, 0);
  const change = openPrice > 0 ? ((currentPrice - openPrice) / openPrice) * 100 : 0;
  
  return { high, low, change, openPrice, volume };
}
```

### 2. TradingChart - Emit Candle Data Event

**File:** `src/components/trading/TradingChart.tsx`

```typescript
// After candles are loaded, broadcast to other components
useEffect(() => {
  if (candles.length > 0 && token?.id) {
    window.dispatchEvent(new CustomEvent('candles-loaded', {
      detail: {
        tokenId: token.id,
        candles,
        currentPrice,
        timeframe
      }
    }));
  }
}, [candles, currentPrice, token?.id]);
```

### 3. Update Trade.tsx to Use Client Stats

**File:** `src/pages/Trade.tsx`

```typescript
// Replace server-based stats24h with client-calculated stats
const clientStats = useClientStats(selectedToken?.id);

// In header display:
<span className="text-success tabular-nums">
  {clientStats.change >= 0 ? "+" : ""}{clientStats.change.toFixed(2)}%
</span>
<span>H:{formatPrice(clientStats.high)}</span>
<span>L:{formatPrice(clientStats.low)}</span>
```

### 4. Update HomePage.tsx for Tokens List

**File:** `src/components/trading/HomePage.tsx`

```typescript
// For homepage token cards, we can:
// Option A: Keep using tokens table price_change_24h (minimal load)
// Option B: Calculate when user views token detail

// Recommendation: Keep server-side for listing page (one query)
// Switch to client-side only for selected token detail view
```

---

## Data Flow Diagram

```text
┌──────────────────────────────────────────────────────────────┐
│                    TradingChart Component                    │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  loadCandles() → candles state                          │ │
│  │       │                                                  │ │
│  │       ▼                                                  │ │
│  │  useEffect: Emit 'candles-loaded' CustomEvent           │ │
│  └────────────────────────┬────────────────────────────────┘ │
└───────────────────────────┼──────────────────────────────────┘
                            │
            ┌───────────────┼───────────────┐
            ▼               ▼               ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│  Trade.tsx    │   │  TokenInfo    │   │  OrderBook    │
│  Header       │   │  Component    │   │  Component    │
├───────────────┤   ├───────────────┤   ├───────────────┤
│ useClientStats│   │ useClientStats│   │ (Optional)    │
│ hook listens  │   │ hook listens  │   │               │
│      │        │   │      │        │   │               │
│      ▼        │   │      ▼        │   │               │
│ Display:      │   │ Display:      │   │               │
│ • 24h Change  │   │ • Volume      │   │               │
│ • High/Low    │   │ • Stats       │   │               │
└───────────────┘   └───────────────┘   └───────────────┘
```

---

## Benefits

| Metric | Before (Server) | After (Client) |
|--------|-----------------|----------------|
| Extra DB queries for stats | 1-2 per second | 0 |
| Server CPU for calculation | High | Zero |
| Real-time accuracy | Delayed (DB update lag) | Instant |
| Network bandwidth | Continuous | One-time (candles) |
| Code complexity | Spread across backend | Centralized in hook |

---

## Files to Create/Modify

| File | Changes |
|------|---------|
| `src/hooks/useClientStats.ts` | **NEW** - Client-side stats calculator hook |
| `src/components/trading/TradingChart.tsx` | Add CustomEvent dispatch after candles load |
| `src/pages/Trade.tsx` | Use `useClientStats` instead of token.price_change_24h |
| `src/components/trading/HomePage.tsx` | Keep server-based for list (efficient), use client for detail |

---

## Implementation Steps

1. Create `useClientStats.ts` hook with 24h calculation logic
2. Add CustomEvent dispatch in TradingChart after candles load
3. Update Trade.tsx header to use client-calculated stats
4. Update HomePage to optionally use client stats for selected token
5. Remove unnecessary real-time subscriptions for price_change fields

