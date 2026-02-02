
# Buy/Sell Trade Markers on Chart

চার্টে ইউজারের নিজের Buy/Sell ট্রেড মার্কার দেখানো হবে - ঠিক Binance এর মতো 'B' এবং 'S' লেবেল সহ।

---

## ফিচার ওভারভিউ

- **Buy Marker**: সবুজ 'B' লেবেল ক্যান্ডেলের নিচে (belowBar)
- **Sell Marker**: লাল 'S' লেবেল ক্যান্ডেলের উপরে (aboveBar)
- **Client-side Storage**: IndexedDB তে সেভ থাকবে, reload করলেও থাকবে
- **No Server Cost**: সার্ভারে কোনো extra call হবে না

---

## Technical Approach

### 1. IndexedDB Schema Extension

`src/lib/indexedDB.ts` ফাইলে নতুন store যোগ:

```text
tradeMarkers: {
  key: string (userId_tokenId)
  value: {
    user_id: string
    token_id: string
    markers: TradeMarker[]
    updated_at: number
  }
}

interface TradeMarker {
  id: number           // trade id
  time: number         // timestamp in seconds
  type: 'buy' | 'sell'
  price: number
  amount: number
}
```

### 2. Trade Marker Hook

নতুন hook তৈরি: `src/hooks/useTradeMarkers.ts`

```text
ফাংশনালিটি:
├── loadMarkers(tokenId, userId) → IndexedDB থেকে মার্কার লোড
├── saveMarker(marker) → নতুন ট্রেড হলে মার্কার সেভ
├── syncFromDB() → প্রথমবার ইউজারের ট্রেড DB থেকে নিয়ে আসা
└── getMarkersForChart() → lightweight-charts format এ মার্কার রিটার্ন
```

**Data Flow:**

```text
1. User logs in
   ↓
2. Check IndexedDB for cached markers
   ↓
3. If empty → Fetch user trades from Supabase (one-time)
   ↓
4. Convert trades to markers & save to IndexedDB
   ↓
5. Listen for new trades (realtime)
   ↓
6. Add new markers to IndexedDB + Chart
```

### 3. LightweightChart.tsx Updates

lightweight-charts v5 এ `createSeriesMarkers` API ব্যবহার করে মার্কার দেখানো:

```text
import { createSeriesMarkers } from 'lightweight-charts';

// Marker format
const markers = [
  {
    time: 1704067200,        // Unix timestamp
    position: 'belowBar',    // Buy marker নিচে
    color: '#00C853',        // সবুজ
    shape: 'circle',
    text: 'B',
    size: 1.5
  },
  {
    time: 1704153600,
    position: 'aboveBar',    // Sell marker উপরে
    color: '#FF1744',        // লাল
    shape: 'circle',
    text: 'S',
    size: 1.5
  }
];

createSeriesMarkers(seriesRef.current, markers);
```

### 4. Realtime Trade Listener

ইউজার যখন নতুন ট্রেড করে, সাথে সাথে মার্কার যোগ হবে:

```text
// TradePanel.tsx এ trade success এর পরে
window.dispatchEvent(new CustomEvent('user-trade-completed', {
  detail: { 
    tokenId, 
    type: side, // 'buy' or 'sell'
    price, 
    amount,
    timestamp: Date.now() / 1000
  }
}));

// LightweightChart.tsx এ listener
window.addEventListener('user-trade-completed', (e) => {
  addNewMarker(e.detail);
});
```

---

## Files to Create/Modify

| File | Action | Description |
|------|--------|-------------|
| `src/lib/indexedDB.ts` | Modify | Add `tradeMarkers` store and helper functions |
| `src/hooks/useTradeMarkers.ts` | Create | Hook for managing trade markers |
| `src/components/trading/LightweightChart.tsx` | Modify | Integrate markers with chart |
| `src/components/trading/TradePanel.tsx` | Modify | Emit event on trade completion |
| `src/types/trading.ts` | Modify | Add TradeMarker interface |

---

## IndexedDB Helper Functions

```text
// নতুন functions যোগ হবে:

saveTradeMarkers(userId: string, tokenId: string, markers: TradeMarker[])
getTradeMarkers(userId: string, tokenId: string): TradeMarker[]
addTradeMarker(userId: string, tokenId: string, marker: TradeMarker)
clearTradeMarkers(userId: string, tokenId: string)
```

---

## Marker Styling (Binance Style)

```text
Buy Marker:
├── Position: belowBar (ক্যান্ডেলের নিচে)
├── Color: #00C853 (সবুজ)
├── Shape: circle
├── Text: 'B'
└── Size: 1.5

Sell Marker:
├── Position: aboveBar (ক্যান্ডেলের উপরে)
├── Color: #FF1744 (লাল)
├── Shape: circle
├── Text: 'S'
└── Size: 1.5
```

---

## Performance Considerations

1. **Initial Load**: শুধু প্রথমবার DB call হবে, তারপর IndexedDB থেকে
2. **Marker Limit**: সর্বোচ্চ 100টি মার্কার দেখাবে (performance এর জন্য)
3. **Timeframe Filtering**: শুধু visible candles এর মার্কারগুলোই রেন্ডার হবে
4. **No Duplicate Fetch**: একবার sync হলে আবার fetch করবে না

---

## User Experience

```text
প্রথমবার লোড:
1. User visits chart
2. If logged in → Load markers from IndexedDB
3. If IndexedDB empty → Fetch from DB (loading spinner)
4. Show markers on chart

পরবর্তী visits:
1. Instant load from IndexedDB
2. No loading spinner
3. New trades automatically added

After reload:
1. Markers persist (IndexedDB এ সেভ আছে)
2. No server call needed
```

---

## Optional Future Enhancements

- Toggle button to show/hide markers
- Filter by date range
- Different marker styles for limit vs market orders
- Profit/Loss color coding based on trade outcome
