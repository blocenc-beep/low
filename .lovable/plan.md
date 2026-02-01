
# Orderbook Network/Server Cost Optimization Plan

## বর্তমান সমস্যা

**Current Architecture:**
```text
┌─────────────┐     Realtime Subscription      ┌─────────────┐
│   User 1    │ ◄──────────────────────────────│             │
├─────────────┤                                │  Supabase   │
│   User 2    │ ◄──────────────────────────────│  Realtime   │
├─────────────┤                                │   Server    │
│   User 3    │ ◄──────────────────────────────│             │
├─────────────┤                                └─────────────┘
│   ...N      │ ◄─────── Every order change ──────────────────
└─────────────┘         broadcasts to ALL users
```

**Cost Issues:**
- প্রতিটি user আলাদা WebSocket connection রাখছে
- প্রতিটি order INSERT/UPDATE সব connected users এর কাছে broadcast হচ্ছে
- 100 users × 50 order changes/min = 5000 messages/min = **300,000 messages/hour**

---

## Proposed Solution: Polling + Batch Updates

**New Architecture:**
```text
┌─────────────┐                               ┌─────────────┐
│   User 1    │ ────── Poll every 3s ─────────│             │
├─────────────┤                               │   Backend   │
│   User 2    │ ────── Poll every 3s ─────────│   (Cache)   │
├─────────────┤                               │             │
│   User 3    │ ────── Poll every 3s ─────────└─────────────┘
└─────────────┘                                     │
                                                    │ Single DB query
                                                    ▼
                                              ┌─────────────┐
                                              │  Supabase   │
                                              │   Database  │
                                              └─────────────┘
```

**Cost Reduction:**
- 100 users × 20 polls/min = 2000 requests/min
- Cached responses reduce DB load by 80%
- **~90% network cost reduction**

---

## Implementation Steps

### Step 1: Create Orderbook Snapshot Edge Function
নতুন edge function তৈরি করবো যা orderbook data cache করে serve করবে।

```typescript
// supabase/functions/orderbook-snapshot/index.ts
- Token ID দিয়ে call করলে grouped orderbook return করবে
- In-memory cache (5 second TTL) ব্যবহার করবে
- একই token এর জন্য multiple requests এ same cached response দেবে
```

**Response Format:**
```json
{
  "buyOrders": [{ "price": 0.05, "amount": 1000, "total": 50 }],
  "sellOrders": [{ "price": 0.06, "amount": 500, "total": 30 }],
  "lastPrice": 0.055,
  "buyPercent": 62,
  "sellPercent": 38,
  "timestamp": 1706745600000
}
```

### Step 2: Update OrderBook Component
Realtime subscription সরিয়ে polling based approach এ যাবো।

**Changes:**
```typescript
// OrderBook.tsx
- Supabase realtime subscription বাদ দেবো
- 3 second interval এ edge function call করবো
- User এর own orders track করার জন্য শুধু user-specific subscription রাখতে পারি
- Tab hidden থাকলে polling বন্ধ করবো (visibility API)
```

### Step 3: Smart Polling with Backoff
- Active trading হলে: 2-3 second polling
- Idle token হলে: 10-15 second polling
- Tab hidden হলে: polling বন্ধ

---

## Technical Details

### Edge Function Structure
```text
supabase/functions/orderbook-snapshot/
└── index.ts
    ├── GET /orderbook-snapshot?tokenId=xxx
    ├── In-memory cache Map
    ├── Cache TTL: 5 seconds
    └── Returns pre-grouped orderbook data
```

### OrderBook Component Changes
```text
src/components/trading/OrderBook.tsx
├── Remove: supabase.channel() subscription
├── Add: useEffect with setInterval polling
├── Add: Visibility API integration
├── Keep: User order tracking (local state)
└── Keep: Price animation logic
```

---

## Cost Comparison

| Metric | Before (Realtime) | After (Polling) | Savings |
|--------|-------------------|-----------------|---------|
| Connections/user | 1 WebSocket | HTTP only | -100% WebSocket |
| Messages/hour (100 users) | ~300,000 | ~60,000 | **80%** |
| DB Queries/min | ~50 (per change) | ~20 (cached) | **60%** |
| Server CPU | High (broadcast) | Low (cached) | **~70%** |

---

## Files to Create/Modify

1. **Create:** `supabase/functions/orderbook-snapshot/index.ts`
   - Orderbook snapshot API with caching

2. **Modify:** `src/components/trading/OrderBook.tsx`
   - Replace realtime with polling
   - Add visibility-based pause

3. **Modify:** `supabase/config.toml`
   - Add new function config

---

## User Experience Impact

- **Latency:** 0ms → ~3 second max delay (acceptable for orderbook)
- **Smoothness:** Same (throttled updates already 150ms batched)
- **Data freshness:** Near real-time (3 second window)
- **Battery/CPU:** Better (fewer updates, no WebSocket)

