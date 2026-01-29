

# Trade Optimization Plan: Skip Bot-to-Bot Trade Logging

## Summary

**হ্যাঁ, এটা করা সম্পূর্ণ ঠিক হবে!** এটি একটি excellent optimization যা database load ~43% কমিয়ে দেবে chart accuracy বা user experience এ কোনো impact ছাড়াই।

---

## Current Impact Analysis

| Metric | Value |
|--------|-------|
| **Total Trades** | 34,633 |
| **Bot-to-Bot Trades** | 14,892 (43%) |
| **User-Involved Trades** | 19,741 (57%) |
| **Database Savings** | ~43% reduction |

---

## Why This is Safe

### Chart Remains Accurate
The `candle-generator` function reads from `tokens.current_price`, NOT from the trades table. So charts will continue working perfectly.

### Price Updates Continue
The token price update happens AFTER matching, independent of trade logging:
```text
matches[] -> update tokens.current_price -> candle-generator syncs -> chart displays
                 ^-- This continues regardless of trade logging
```

### User Audit Trail Preserved
Only bot-to-bot trades are skipped. Any trade involving a real user (buy or sell) will still be recorded.

---

## What Changes

### trading-engine/index.ts

**Current Code (Line 217-226):**
```typescript
// Insert trade - ALWAYS inserts
const { error: tradeError } = await supabase.from('trades').insert({
  token_id: token.id,
  ...match.trade,
});
```

**New Code:**
```typescript
const buyerIsBot = VIRTUAL_BOT_IDS.has(match.trade.buyer_id || '');
const sellerIsBot = VIRTUAL_BOT_IDS.has(match.trade.seller_id || '');

// Only log trades involving at least one real user
if (!buyerIsBot || !sellerIsBot) {
  const { error: tradeError } = await supabase.from('trades').insert({
    token_id: token.id,
    ...match.trade,
  });
  
  if (tradeError) {
    console.error('[Trade Engine v2] Trade error:', tradeError);
  }
}
```

---

## No Changes Needed

| Component | Reason |
|-----------|--------|
| `candle-generator` | Reads from `tokens.current_price` |
| `smart-market-maker` | Anti-exploit engine already filters bot trades |
| Frontend charts | Subscribed to candles, not trades |
| Order book | Reads from orders table |
| User holdings | Already only updates for non-bots |
| User balance | Already only updates for non-bots |

---

## Technical Details

### Bot Detection (Already Implemented)

The bot IDs are already defined in `trading-engine`:
```typescript
const VIRTUAL_BOT_IDS = new Set([
  '00000000-0001-0000-0000-000000000001',
  // ... through ...
  '00000000-0001-0000-0000-000000000010',
]);
```

### Data Flow Diagram

```text
Order Matching
     │
     ▼
┌─────────────────────────────────────┐
│  Is Buyer Bot? Is Seller Bot?       │
└─────────────────────────────────────┘
     │                    │
  Both Bots           At least 1 User
     │                    │
     ▼                    ▼
┌──────────┐      ┌──────────────────┐
│ SKIP     │      │ INSERT to trades │
│ trades   │      │ table            │
│ insert   │      └──────────────────┘
└──────────┘
     │                    │
     └────────┬───────────┘
              ▼
     ┌─────────────────┐
     │ Update orders   │ ← Both still happen
     │ Update tokens   │
     │ Update holdings │ ← Only for real users
     │ Update profiles │ ← Only for real users
     └─────────────────┘
              │
              ▼
     ┌─────────────────┐
     │ candle-generator│ ← Reads from tokens
     │ syncs chart     │
     └─────────────────┘
```

---

## Expected Results

| Before | After |
|--------|-------|
| ~35,000 trades/day | ~20,000 trades/day |
| 100% DB writes | ~57% DB writes |
| Full storage | ~57% storage |
| Chart accuracy: 100% | Chart accuracy: 100% |
| User audit: 100% | User audit: 100% |

---

## Implementation Steps

1. **Modify `trading-engine/index.ts`**: Add conditional check before trade insert
2. **Deploy**: Function auto-deploys with changes
3. **Verify**: Check logs to confirm bot-to-bot trades are being skipped

---

## Risk Assessment

| Risk | Mitigation |
|------|------------|
| Missing trade history | Only bot-to-bot skipped; user trades preserved |
| Chart gaps | Candles update from token price, not trades |
| Price staleness | Token price updates on ALL matches |
| Anti-exploit breaks | Already filters out bot trades in analysis |

