
# 🚀 Network Optimization Plan - Data Usage কমানো

## সমস্যার সারাংশ

বর্তমানে app অনেক বেশি network request করছে যা:
- Mobile data খরচ বাড়াচ্ছে
- Battery drain করছে
- Server load বাড়াচ্ছে

## সমাধানের পদ্ধতি

### পার্ট 1: Smart Polling Strategy

**আগে:**
- OrderBook: প্রতি 3 সেকেন্ড
- Chart: প্রতি 10 সেকেন্ড
- Coin Flip: প্রতি 2 সেকেন্ড

**পরে:**
- OrderBook: প্রতি 15 সেকেন্ড (realtime কাজ করলে polling বন্ধ)
- Chart: প্রতি 30 সেকেন্ড (realtime primary)
- Coin Flip: প্রতি 5 সেকেন্ড (শুধু joined থাকলে)

### পার্ট 2: Realtime Channel Consolidation

**আগে:** প্রতিটি table এ আলাদা channel
**পরে:** একটি main channel এ সব listen করা

```text
┌─────────────────────────────────────────────────┐
│           BEFORE: Multiple Channels             │
├─────────────────────────────────────────────────┤
│  Channel 1: orders INSERT                       │
│  Channel 2: orders UPDATE                       │
│  Channel 3: orders DELETE                       │
│  Channel 4: tokens UPDATE                       │
│  Channel 5: trades INSERT                       │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│           AFTER: Single Smart Channel           │
├─────────────────────────────────────────────────┤
│  Channel 1: orders (all events) +               │
│             tokens + trades                     │
│             with debounced handler              │
└─────────────────────────────────────────────────┘
```

### পার্ট 3: Debouncing & Batching

- Multiple realtime events একসাথে আসলে শুধু **একবার** data fetch করা
- 300ms debounce window

### পার্ট 4: Conditional Polling

- Realtime connected থাকলে polling interval বাড়ানো
- Realtime disconnect হলে আবার frequent polling
- Tab hidden থাকলে সব pause করা (ইতিমধ্যে আছে)

### পার্ট 5: Network Status Indicator

- User কে দেখানো কত request হচ্ছে
- "Live" badge যখন realtime connected

---

## Technical Details

### ফাইল পরিবর্তন:

1. **`src/components/trading/OrderBook.tsx`**
   - Polling interval 3s → 15s করা
   - All events একটি channel এ combine করা
   - Debounced loadOrders() function

2. **`src/components/trading/LightweightChart.tsx`**
   - Polling interval 10s → 30s করা
   - Realtime connected থাকলে polling skip

3. **`src/components/trading/EarnPage.tsx`**
   - Coin flip polling 2s → 5s করা
   - একটি unified channel ব্যবহার করা
   - Lottery/Prediction polling বন্ধ (শুধু realtime)

4. **নতুন utility: `src/lib/debounce.ts`**
   - Reusable debounce function

---

## প্রত্যাশিত ফলাফল

| Metric | আগে | পরে | উন্নতি |
|--------|-----|-----|--------|
| Requests/minute | ~56 | ~12 | **79% কম** |
| WebSocket channels | 10+ | 4-5 | **50% কম** |
| Data usage/hour | ~50MB | ~10MB | **80% কম** |

---

## সাবধানতা

- Realtime এখনও instant update দেবে (কোন delay নেই)
- শুধু fallback polling কমানো হবে
- User experience একই থাকবে

