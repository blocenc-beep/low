
# Timeframe Switching - Loading Optimization

## সমস্যা বিশ্লেষণ

### Current Issues:
1. **Black Background**: টাইমফ্রেম পরিবর্তনে `bg-background/80 backdrop-blur-sm` একটা dark overlay দেখাচ্ছে যা unpleasant
2. **Slow Transition**: 100ms debounce + candles clear = visible loading delay

### Current Code (Line 1037-1042):
```typescript
{isLoading && candles.length === 0 && (
  <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">
    <CubeLoader size={50} />
  </div>
)}
```

---

## Solution Plan

### Part 1: Remove Black Background

**File: `src/components/trading/TradingChart.tsx`**

লোডার overlay থেকে dark background সরিয়ে শুধু cube loader রাখা হবে:

```typescript
// Before:
<div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">

// After:
<div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
```

**Advantages:**
- কোনো black screen থাকবে না
- Chart এর উপরেই loader দেখাবে
- Smooth transition

---

### Part 2: Faster Loading - Debounce কমানো

**File: `src/components/trading/TradingChart.tsx`**

`handleTimeframeChange` function এ debounce time 100ms থেকে 30ms এ কমানো:

```typescript
// Before:
timeframeChangeTimeout.current = setTimeout(() => {
  // ...
}, 100);

// After:
timeframeChangeTimeout.current = setTimeout(() => {
  // ...
}, 30);
```

---

### Part 3: Keep Old Candles Until New Load (Smoother UX)

**File: `src/components/trading/TradingChart.tsx`**

Candles clear করার বদলে নতুন data আসার পরেই replace করা:

```typescript
// Before (handleTimeframeChange):
setCandles([]);  // এটা immediately screen blank করে দেয়

// After:
// setCandles([]); সরিয়ে দিতে হবে
// নতুন candles load হলে তখনই replace হবে loadCandles() function এ
```

**Why This Works:**
- Old chart visible থাকবে যতক্ষণ না নতুন data আসে
- কোনো blank screen দেখাবে না
- Faster perceived loading

---

### Part 4: Optimize Loader Visibility

শুধুমাত্র initial load বা token change এ loader দেখাবে, timeframe change এ নয়:

```typescript
// Add new state to track if it's initial load
const [isInitialLoad, setIsInitialLoad] = useState(true);

// Loader condition change:
{isLoading && isInitialLoad && (
  <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
    <CubeLoader size={50} />
  </div>
)}
```

---

## Technical Summary

| File | Change |
|------|--------|
| `TradingChart.tsx` | Remove `bg-background/80 backdrop-blur-sm` from loader overlay |
| `TradingChart.tsx` | Reduce debounce from 100ms to 30ms |
| `TradingChart.tsx` | Don't clear candles on timeframe change (keep visible) |
| `TradingChart.tsx` | Add `isInitialLoad` state for smarter loader display |

---

## Expected Result

1. ✅ Black screen completely removed
2. ✅ Timeframe switching হবে instant (30ms debounce)
3. ✅ Old chart visible থাকবে নতুন data আসা পর্যন্ত
4. ✅ Loader শুধু first time load এ দেখাবে
5. ✅ Seamless, professional experience
