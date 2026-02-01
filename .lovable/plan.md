
# Trading Algorithm Fix Plan: Professional Candle Patterns + Exchange Protection

## Problem Analysis

### Issue 1: Oversized Price Movements (3.78 → 3.70/3.60)
- **Root Cause**: Multiple functions updating price simultaneously:
  - `smart-market-maker` updates price via pattern engine
  - `ai-traders` updates price via market orders AND order matching
  - Both can make independent large moves that compound

### Issue 2: No Professional Chart Patterns
- Current system has pattern logic but parameters too small
- Patterns complete too fast (30-100 ticks)
- No realistic candle body/wick ratios
- Random up/down without trend continuation

### Issue 3: Exchange/Owner Loss Risk
- Bots execute trades without inventory protection
- No PnL tracking for virtual bot positions
- Market orders can create large slippage

---

## Solution Overview

### Part A: Ultra-Tight Price Movement Controls
```text
Current Flow (BROKEN):
┌─────────────────┐    ┌──────────────┐    ┌────────────┐
│ smart-market-   │───▶│ trading-     │───▶│ ai-traders │
│ maker (±0.01%)  │    │ engine       │    │ (±0.5%!)   │
└─────────────────┘    └──────────────┘    └────────────┘
                       Cumulative: Up to ±0.6% per tick!

Proposed Flow (FIXED):
┌─────────────────┐    ┌──────────────┐    ┌────────────┐
│ smart-market-   │───▶│ trading-     │───▶│ ai-traders │
│ maker (±0.005%) │    │ engine       │    │ (±0.005%)  │
└─────────────────┘    │ (no change)  │    │ CLAMPED    │
                       └──────────────┘    └────────────┘
                       Cumulative: Max ±0.015% per tick
```

### Part B: Professional TA Pattern System
Implement realistic chart formations with proper timing:

| Pattern | Duration | Max Move | Candle Style |
|---------|----------|----------|--------------|
| Consolidation | 60-120 ticks | ±0.1% | Small body, small wick |
| Trend Up | 100-200 ticks | +0.5% | Green body dominant |
| Trend Down | 100-200 ticks | -0.5% | Red body dominant |
| Double Bottom | 150-250 ticks | +0.3% | W-shape formation |
| Channel | 80-150 ticks | ±0.2% | Oscillating pattern |

### Part C: Exchange Protection (PnL Guard)
Add virtual inventory tracking to prevent exchange losses:
- Track net position per token
- When inventory > threshold: bias toward selling
- When inventory < threshold: bias toward buying
- Block trades that would cause exchange loss

---

## Technical Implementation

### File 1: `supabase/functions/smart-market-maker/index.ts`

**Changes:**
1. Reduce `MAX_STEP_PERCENT` from `0.00005` to `0.00002` (0.002%)
2. Increase pattern duration: `100 + Math.floor(Math.random() * 200)` instead of `30 + 70`
3. Add "momentum continuation" logic - 70% chance next candle follows trend
4. Reduce pattern target moves by 50%
5. Add candle body/wick ratio generator for realistic candle shapes

**Key Code Change (MeanReversionGuard.clampPriceMove):**
```typescript
static clampPriceMove(
  currentPrice: number,
  targetPrice: number,
  maxMovePercent: number = 0.00002 // 0.002% max (was 0.01%)
): number {
  const maxMove = currentPrice * maxMovePercent;
  const actualMove = targetPrice - currentPrice;
  
  if (Math.abs(actualMove) > maxMove) {
    return currentPrice + (actualMove > 0 ? maxMove : -maxMove);
  }
  return targetPrice;
}
```

**Key Code Change (TAPatternEngine):**
```typescript
static selectNewPattern(currentPrice: number, trend: number): PatternState {
  // Longer patterns for professional look
  const duration = 100 + Math.floor(Math.random() * 200); // Was 30-100
  
  // Smaller, more realistic moves
  const targetMove = this.getPatternTargetMove(pattern) * 0.5; // 50% smaller
  // ...
}

// Add momentum continuation
static shouldContinueTrend(priceHistory: number[]): boolean {
  if (priceHistory.length < 3) return Math.random() > 0.5;
  
  const last3 = priceHistory.slice(-3);
  const isUpTrend = last3[2] > last3[1] && last3[1] > last3[0];
  const isDownTrend = last3[2] < last3[1] && last3[1] < last3[0];
  
  // 70% chance to continue trend, 30% to reverse
  if (isUpTrend || isDownTrend) return Math.random() < 0.7;
  return Math.random() > 0.5;
}
```

### File 2: `supabase/functions/ai-traders/index.ts`

**Changes:**
1. Add global price movement limiter (max 0.002% per trade)
2. Add exchange PnL protection (track net virtual position)
3. Reduce market order slippage from 0.2% to 0.01%
4. Add trend-following logic (follow smart-market-maker direction)
5. Prevent trades that move price too far from anchor

**Key Code Addition (Price Limiter):**
```typescript
// NEW: Global price clamp per tick
const PRICE_LIMITS = {
  MAX_SINGLE_TRADE_IMPACT: 0.00002, // 0.002% max per trade
  MAX_CYCLE_IMPACT: 0.0001,          // 0.01% max per AI trader cycle
};

// Track cycle movement
let cycleStartPrice = currentPrice;
let cyclePriceMovement = 0;

function clampTradePrice(proposedPrice: number, anchorPrice: number): number {
  const maxMove = anchorPrice * PRICE_LIMITS.MAX_SINGLE_TRADE_IMPACT;
  const actualMove = proposedPrice - anchorPrice;
  
  if (Math.abs(actualMove) > maxMove) {
    return anchorPrice + (actualMove > 0 ? maxMove : -maxMove);
  }
  return proposedPrice;
}
```

**Key Code Addition (Exchange Protection):**
```typescript
// NEW: Exchange PnL Protection
interface ExchangeInventory {
  netPosition: number;  // Positive = exchange owns tokens, Negative = users own
  totalBuyValue: number;
  totalSellValue: number;
}

function shouldBlockTrade(
  side: 'buy' | 'sell',
  amount: number,
  price: number,
  inventory: ExchangeInventory
): boolean {
  const MAX_INVENTORY_VALUE = 10000; // $10k max exposure
  
  if (side === 'buy') {
    // Exchange buying = exchange acquiring tokens
    const newPosition = inventory.netPosition + (amount * price);
    return newPosition > MAX_INVENTORY_VALUE;
  } else {
    // Exchange selling = users acquiring tokens
    const newPosition = inventory.netPosition - (amount * price);
    return newPosition < -MAX_INVENTORY_VALUE;
  }
}
```

### File 3: `supabase/functions/trading-engine/index.ts`

**Changes:**
1. Add stricter price band around last trade (max 0.01% deviation)
2. Prioritize smaller orders to prevent large moves
3. Add cumulative impact tracking per cycle

**Key Code Change (ProgressiveMatchingEngine):**
```typescript
// TIGHTER LIMITS
const CONFIG = {
  MAX_SINGLE_ORDER_IMPACT: 0.0001,  // 0.01% (was 0.05%)
  MAX_CUMULATIVE_IMPACT: 0.0005,    // 0.05% (was 0.2%)
  PRICE_STEP_LIMIT: 0.00005,        // 0.005% (was 0.02%)
  // ...
};

// Add hard clamp in findMatches():
findMatches(): MatchResult[] {
  // ... existing logic ...
  
  // NEW: Hard clamp match price
  const MAX_DEVIATION = 0.0001; // 0.01%
  const maxPrice = this.currentPrice * (1 + MAX_DEVIATION);
  const minPrice = this.currentPrice * (1 - MAX_DEVIATION);
  
  if (matchPrice > maxPrice || matchPrice < minPrice) {
    continue; // Skip this match
  }
  // ...
}
```

---

## Expected Results

### Before (Current):
```text
Price: $3.7857
Tick 1: $3.7823 (-0.09%)
Tick 2: $3.7412 (-1.08%)  ← BIG JUMP!
Tick 3: $3.6989 (-1.13%)  ← ANOTHER JUMP!
Candles: Random up/down, no pattern
```

### After (Fixed):
```text
Price: $3.7857
Tick 1: $3.7854 (-0.008%)
Tick 2: $3.7851 (-0.008%)
Tick 3: $3.7849 (-0.005%)
Tick 4: $3.7852 (+0.008%)  ← Trend reversal
Candles: Smooth progression with recognizable patterns
```

---

## Implementation Order

1. **smart-market-maker** - Tighten clamps + pattern timing
2. **ai-traders** - Add price limits + exchange protection
3. **trading-engine** - Stricter band matching
4. **Test** - Deploy and verify smooth candles

---

## Risk Mitigation

- All changes backward compatible (no DB schema changes)
- Each function has independent safeguards
- If one function fails, others still enforce limits
- Exchange protection prevents financial losses
