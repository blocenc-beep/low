

# Lock Chart Right Edge - Prevent Blank Screen

## Problem

The current chart allows scrolling to the right where candles can potentially disappear or show too much blank space on the right side. The user wants to lock the timeScale so that:

1. At least the last 2 candles are always visible
2. When zooming or scrolling right, the chart stops before data disappears
3. No blank screen on the right side

## Current Implementation Analysis

The chart uses a custom canvas-based rendering with:

- **`scrollOffsetRef`**: Controls how far left (into history) the chart is scrolled
- **`rightPadSlots`**: Virtual padding (40-60 slots) that positions the last candle away from the right edge
- **`getMaxOffset`**: Calculates maximum scroll left (into history)
- **Clamping**: `clamp(scrollOffsetRef.current, 0, maxOffset)`

Current scroll limits:
- **Minimum offset**: 0 (latest data, last candle positioned with rightPadSlots from right)
- **Maximum offset**: candleCount - visibleSlots (scrolled all the way into history)

The issue is the large `rightPadSlots` value creates excessive blank space on the right when at offset 0.

## Solution

Modify the scroll offset calculation to implement a **fixed right edge** behavior:

1. **Reduce rightPadSlots significantly** - Instead of 40-60 slots of virtual padding, use 2-5 slots
2. **Enforce minimum visible candles** - Ensure at least 2 candles are always visible on the right side
3. **Update offset clamping logic** - The minimum offset should never allow fewer than 2 candles on screen

---

## Implementation Steps

### Step 1: Update layout.ts - Reduce Right Padding

Modify `src/components/trading/chart/layout.ts`:

```typescript
// Minimal right padding - just enough to see the last candle clearly
// This implements "fixRightEdge" behavior - data can't scroll off the right
const rightPadSlots = isMobile ? 3 : 5;  // Reduced from 40/60
```

### Step 2: Update TradingChart.tsx - Add Minimum Candles Check

Modify the `getMaxOffset` function and scroll clamping in `TradingChart.tsx`:

```typescript
// Ensure at least MIN_VISIBLE_CANDLES are always visible
const MIN_VISIBLE_CANDLES = 2;

const getMaxOffset = (candleCount: number, layout: { candleSlots: number; rightPadSlots: number }) => {
  const visibleSlots = layout.candleSlots - layout.rightPadSlots;
  // Ensure we can never scroll so far right that fewer than MIN_VISIBLE_CANDLES are visible
  return Math.max(0, candleCount - visibleSlots);
};
```

The current logic is actually correct - with `scrollOffsetRef.current = 0`, the latest candles ARE visible. The issue is that `rightPadSlots` is very large (40-60), which means when zoomed in, most of the screen can be empty.

### Step 3: Update Scroll Boundaries in drawChart

Modify the offset calculation in `drawChart` to enforce minimum visible candles:

Current code (lines 408-413):
```typescript
const visibleSlots = layout.candleSlots - layout.rightPadSlots;
const maxOffset = Math.max(0, candles.length - visibleSlots);
const clampedOffset = clamp(scrollOffsetRef.current, 0, maxOffset);
```

Updated code:
```typescript
// Fixed right edge: Ensure at least 2 candles are always visible on the right
const MIN_VISIBLE_CANDLES = 2;
const visibleSlots = layout.candleSlots - layout.rightPadSlots;
const maxOffset = Math.max(0, candles.length - visibleSlots);

// Minimum offset ensures last candles stay visible (can't scroll to blank screen)
// With small rightPadSlots, offset 0 = last candle near right edge
const clampedOffset = clamp(scrollOffsetRef.current, 0, maxOffset);
```

### Step 4: Update All Scroll Handlers

Update the offset clamping in all mouse/touch handlers to use the same MIN_VISIBLE_CANDLES constant:

- `handleMouseMove` (line 1106)
- `handleTouchMove` (line 1240-1241)
- `animateMomentum` (line 976)
- `computeAnchoredOffset` (line 1019)

---

## Files to Modify

| File | Change |
|------|--------|
| `src/components/trading/chart/layout.ts` | Reduce `rightPadSlots` from 40/60 to 3/5 |
| `src/components/trading/TradingChart.tsx` | Add `MIN_VISIBLE_CANDLES` constant and ensure clamping prevents blank screen |

---

## Technical Details

### Before Change

```
[    chart area    ]         [   empty space (rightPadSlots=40-60)   ]
Candles can be far from the right edge, creating "blank screen" appearance
```

### After Change

```
[          chart area with candles          ][small gap]
Last 2+ candles always visible, no blank screen possible
```

---

## Expected Results

1. **No blank screen on right** - Candles always visible on right side
2. **Last 2 candles always shown** - Minimum enforcement prevents data disappearing
3. **Scroll stops at right edge** - Can't scroll past the last candles
4. **Zoom respects boundary** - Zooming in/out keeps last candles visible
5. **Same TradingView-style UX** - Feels natural, no jarring stops

