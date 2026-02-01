

# Add CubeLoader on Token Change

## Problem

When switching tokens, the chart shows "fake candles" (candles from the previous token) briefly while loading the new token's data. The 3-cube loading animation only appears during timeframe changes because `setCandles([])` is called there, but not when the token changes.

## Current Behavior

**Timeframe Change (works correctly):**
1. `handleTimeframeChange` is called
2. `setCandles([])` clears old data
3. CubeLoader appears because `candles.length === 0 && isLoading`
4. New candles load and replace the empty state

**Token Change (problem):**
1. New `token.id` triggers the `useEffect` (line 319-360)
2. Old candles remain in state while fetching new ones
3. User sees old token's candles on the new token chart briefly
4. No loader appears because `candles.length > 0`

## Solution

Add logic to detect token changes and clear candles immediately, similar to how timeframe changes work. This will trigger the CubeLoader overlay during token transitions.

---

## Implementation

### Modify TradingChart.tsx

**Step 1: Add a ref to track the previous token ID**

Add near line 135:
```typescript
const prevTokenIdRef = useRef<string | null>(null);
```

**Step 2: Update the candle loading effect to detect token change**

Modify the effect at lines 318-360 to clear candles when token changes:

```typescript
// Load candles - with realtime signal from trades
useEffect(() => {
  if (!token?.id) {
    setCandles([]);
    return;
  }
  
  // DETECT TOKEN CHANGE: Clear old candles to show loader and prevent stale display
  if (prevTokenIdRef.current !== null && prevTokenIdRef.current !== token.id) {
    // Token changed - clear old candles immediately to show CubeLoader
    setCandles([]);
    scrollOffsetRef.current = 0;
    setZoom(1);
    setPatterns([]);
    setCandleOffset(0);
  }
  prevTokenIdRef.current = token.id;
  
  timeframeRef.current = timeframe;
  setCandleOffset(0);
  
  // ... rest of the effect remains the same
```

This change:
1. Detects when `token.id` changes from one value to another
2. Clears the candles array immediately with `setCandles([])`
3. Resets scroll, zoom, and patterns (same as timeframe change)
4. Triggers the CubeLoader overlay (`candles.length === 0 && isLoading`)

---

## Files to Modify

| File | Change |
|------|--------|
| `src/components/trading/TradingChart.tsx` | Add `prevTokenIdRef` and clear candles on token change |

---

## Expected Result

- When switching tokens, the 3-cube loader animation will appear
- Old token's candles won't be visible during the transition
- Same smooth loading experience as timeframe changes
- No "fake candles" from the previous token

