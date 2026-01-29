

# Real-time Data Sync & Performance Optimization Plan

## Problem Summary

The exchange experience is broken on both PC and mobile:
1. **OrderBook not updating** - Orders not showing correctly after optimizations
2. **Data out of sync** - PC and mobile show different data
3. **Stale user data** - Balance and holdings don't update after trades for up to 2 minutes
4. **Chart feels dead** - Candles only poll every 1-3 minutes

## Solution: Hybrid Realtime Architecture

Use realtime subscriptions as **lightweight signals** (tiny data) that trigger optimized refetches. This gives instant UX with minimal data transfer (~5-15KB/min during active trading, ~2KB/min idle).

---

## Phase 1: Fix OrderBook (Critical)

### Current Issue
The OrderBook has a realtime subscription but:
- Race conditions between token changes and fetches
- Debounce timer conflicts with immediate initial load
- Data not persisting correctly after fetch

### Fix
1. **Simplify the realtime flow**:
   - Remove complex debounce logic
   - Use a single `fetchOrders` call on mount and on realtime signal
   - Add a 300ms throttle (not debounce) to prevent rapid re-fetches
   - Clear orders when token changes BEFORE setting new token ID

2. **Stable data fetch pattern**:
```text
┌────────────────────────────────────────────────┐
│  Token Changes                                 │
│    ↓                                           │
│  Clear orders → Set tokenId → Fetch orders    │
│                                                │
│  Realtime Signal (orders table changes)        │
│    ↓                                           │
│  Throttled refetch (300ms min gap)            │
│                                                │
│  Fallback poll every 60s if hidden tab         │
└────────────────────────────────────────────────┘
```

---

## Phase 2: Unified Data Sync Layer

### Current Problem
- User data (balance, holdings) only polls every 2 minutes
- After trades, users see stale data
- PC and mobile components fetch data independently

### Solution: Event-Driven Cache Invalidation

1. **Create a shared data context** that:
   - Holds user balance, holdings, and selected token
   - Exposes `refreshUserData()` function
   - Subscribes to realtime signals for the user's data

2. **After every trade** (in TradePanel and MobileTradePanel):
   - Dispatch a `trade-completed` event
   - Context listens and refreshes user data immediately

3. **Realtime subscriptions**:
```text
┌─────────────────────────────────────────────────────┐
│  profiles table (user's row only)                   │
│    → balance changes → refresh balance display      │
│                                                     │
│  holdings table (user's rows only)                  │
│    → holdings changes → refresh holdings display    │
│                                                     │
│  tokens table (selected token only)                 │
│    → price changes → update chart + orderbook       │
└─────────────────────────────────────────────────────┘
```

**Data Transfer**: Each realtime payload is ~200-500 bytes. With typical trading activity, this adds ~2-5KB/min.

---

## Phase 3: TradingChart Improvements

### Current Issue
- Candles only poll every 60-180 seconds
- No realtime trigger when new trades happen
- Chart feels disconnected from orderbook

### Solution

1. **Price updates from token prop** (already implemented) - keep this
2. **Add realtime signal for candles**:
   - Subscribe to `trades` table for selected token
   - When a trade happens, schedule a candle refresh after 2 seconds (allows server to generate new candle)
   - Only refresh if chart is visible

3. **Smarter polling**:
```text
Timeframe    Poll Interval    Realtime Trigger
1m           30s              Yes (2s delay)
5m           60s              Yes (5s delay)
15m+         120s             Yes (10s delay)
```

---

## Phase 4: Trade Execution Callback

### Current Problem
After placing a trade:
- User sees old balance
- Holdings don't update
- OrderBook doesn't immediately reflect the new order

### Solution

1. **In TradePanel and MobileTradePanel**, after successful trade:
```text
await executeTradeLogic();
toast.success("Trade completed!");

// Immediate refresh
window.dispatchEvent(new CustomEvent("trade-completed", { 
  detail: { userId, tokenId } 
}));
```

2. **Trade.tsx listens**:
```text
useEffect(() => {
  const handler = (e) => {
    loadUserData(e.detail.userId);
  };
  window.addEventListener("trade-completed", handler);
  return () => window.removeEventListener("trade-completed", handler);
}, []);
```

This ensures instant UI update after trades without waiting for realtime or polling.

---

## Technical Implementation Details

### Files to Modify

| File | Changes |
|------|---------|
| `src/components/trading/OrderBook.tsx` | Simplify realtime logic, add throttle, fix race conditions |
| `src/pages/Trade.tsx` | Add trade-completed listener, improve user data refresh |
| `src/components/trading/TradingChart.tsx` | Add trades realtime signal for candle refresh |
| `src/components/trading/TradePanel.tsx` | Dispatch trade-completed event after trades |
| `src/components/trading/MobileTradePanel.tsx` | Dispatch trade-completed event after trades |
| `src/components/trading/TokenInfo.tsx` | Use shared token data, reduce redundant fetches |

### Data Usage Estimate

| Activity | Data/min |
|----------|----------|
| Idle (no trading) | ~1-2 KB |
| Active viewing (switching tokens) | ~5-10 KB |
| Active trading | ~10-15 KB |
| Background tab | ~0 KB (paused) |

### Performance Optimizations

1. **Throttle vs Debounce**: Use throttle (execute first, ignore rest) instead of debounce (wait and execute last) for better responsiveness
2. **Visibility API**: Pause all subscriptions and polling when tab is hidden
3. **Component-level loading states**: Prevent flash of empty content during data refresh
4. **Optimistic UI**: Update UI immediately after trade, before server confirmation

---

## Rollout Order

1. **Fix OrderBook first** - Most critical, users can't see orders
2. **Add trade-completed event** - Instant feedback after trades
3. **Improve realtime subscriptions** - Better signals for all components
4. **Chart improvements** - Better candle refresh timing

---

## Expected Outcome

- OrderBook shows orders correctly on PC and mobile
- Balance updates instantly after trades
- Chart reflects new trades within 2-5 seconds
- Data usage stays under 15 KB/min during active trading
- Zero data transfer when tab is in background

