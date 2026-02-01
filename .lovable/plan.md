

# Unpredictable & Stable Chart Pattern Algorithm

## সমস্যা বিশ্লেষণ

বর্তমান সিস্টেমে দুইটা সমস্যা আছে:

1. **Pattern Swing অত্যন্ত ছোট** - 0.005% - 0.02% swing চার্টে দেখাই যায় না
2. **Price Clamp অতিরিক্ত Tight** - 0.002% limit pattern তৈরি হতে দিচ্ছে না
3. **Predictable Algorithm** - বর্তমান momentum-based system সহজে বোঝা যায়

## সমাধান: Multi-Layer Unpredictability System

### 1. Chaos Engine - Random Seed Based

প্রতিটি tick এ multiple random factors combine করা হবে যাতে কেউ predict করতে না পারে:

```
Final Price = Pattern Price × Chaos Factor × Momentum Factor × Volume Factor
```

**Chaos Factors:**
- Time-based seed (millisecond precision)
- Previous 5 candles এর hash
- Order book depth ratio
- Random walk component

### 2. Pattern Visible করতে - মাঝারি Swing

Pattern moves কে এমন level এ রাখা যাতে:
- চার্টে visible হয় (0.03% - 0.15%)
- কিন্তু wild swing না হয় (loss control)
- Max move per tick: 0.01% (was 0.002%)

```text
Pattern Swing Ranges:
=====================
double_bottom: 0.03% - 0.05%  (আগে 0.01%)
impulse_wave: 0.05% - 0.08%   (আগে 0.02%)
channel: 0.02% - 0.04%        (আগে 0.005%)
```

### 3. Anti-Prediction Layer

কেউ যাতে algorithm বুঝতে না পারে:

```text
Randomization Layers:
=====================
Layer 1: Pattern selection (weighted random)
Layer 2: Duration randomization (±30%)
Layer 3: Phase noise injection
Layer 4: Sudden micro-reversals (5% chance)
Layer 5: Volume-based drift
```

### 4. Realistic Candle Wicks

Proper upper/lower shadow generation:

```text
Candle Structure:
=================
Upper Wick: 0.01% - 0.05% (random)
Body: Pattern-determined
Lower Wick: 0.01% - 0.05% (random)
```

---

## Implementation Details

### পরিবর্তিত ফাইলসমূহ

| File | Changes |
|------|---------|
| `supabase/functions/smart-market-maker/index.ts` | Chaos Engine, Pattern scaling, Anti-prediction |
| `supabase/functions/candle-generator/index.ts` | Realistic wicks, Volume tracking |

---

### Part 1: Chaos Engine (smart-market-maker)

নতুন `ChaosEngine` class যোগ করা হবে:

```typescript
class ChaosEngine {
  // Multiple random sources combined
  static generateChaosFactor(
    timestamp: number,
    priceHistory: number[],
    orderbookDepth: number
  ): number {
    // Time-based seed (changes every tick)
    const timeSeed = Math.sin(timestamp * 0.001) * 0.5 + 0.5;
    
    // Price history hash
    const historyHash = priceHistory.slice(-5).reduce(
      (a, p, i) => a + p * Math.sin(i + 1), 0
    );
    const historySeed = (Math.sin(historyHash) * 0.5 + 0.5);
    
    // Orderbook seed
    const bookSeed = Math.sin(orderbookDepth * 0.01) * 0.5 + 0.5;
    
    // Random walk component
    const randomWalk = Math.random() * 2 - 1;
    
    // Combine with weights
    return (timeSeed * 0.2 + historySeed * 0.3 + bookSeed * 0.2 + randomWalk * 0.3);
  }
  
  // Anti-prediction: sudden reversals
  static shouldReverse(): boolean {
    return Math.random() < 0.05; // 5% chance
  }
  
  // Anti-prediction: skip pattern temporarily
  static shouldSkipPattern(): boolean {
    return Math.random() < 0.08; // 8% chance
  }
}
```

---

### Part 2: Pattern Scaling (smart-market-maker)

`getPatternTargetMove()` এ swing size বাড়ানো:

```typescript
// Triangle patterns
case 'ascending_triangle': 
  return (0.0003 + Math.random() * 0.0002) * base; // 0.03-0.05%

// Double/Triple patterns  
case 'double_bottom': 
  return (0.0004 + Math.random() * 0.0003) * base; // 0.04-0.07%

// Wave patterns
case 'impulse_wave': 
  return (Math.random() > 0.5 ? 1 : -1) * (0.0005 + Math.random() * 0.0003) * base;

// Range patterns
case 'channel': 
  return (Math.random() - 0.5) * 0.0003 * base;
```

---

### Part 3: Price Clamp Relaxation (smart-market-maker)

```typescript
// আগে: 0.002% (patterns invisible)
clampPriceMove(anchorPrice, patternPrice, 0.00002)

// পরে: 0.01% (patterns visible but controlled)
clampPriceMove(anchorPrice, patternPrice, 0.0001)
```

---

### Part 4: Candle Wick Generation (candle-generator)

Proper high/low shadow তৈরি:

```typescript
// Generate realistic wicks
const wickPercent = 0.0001 + Math.random() * 0.0004; // 0.01% - 0.05%
const candleDirection = newPrice >= openPrice ? 1 : -1;

// Upper wick (stronger on bearish candles)
const upperWickMult = candleDirection === -1 ? 1.5 : 1;
const upperWick = Math.max(newPrice, openPrice) * (1 + wickPercent * upperWickMult * Math.random());

// Lower wick (stronger on bullish candles)
const lowerWickMult = candleDirection === 1 ? 1.5 : 1;
const lowerWick = Math.min(newPrice, openPrice) * (1 - wickPercent * lowerWickMult * Math.random());

const highPrice = Math.max(existingHigh, upperWick, newPrice, openPrice);
const lowPrice = Math.min(existingLow, lowerWick, newPrice, openPrice);
```

---

### Part 5: Volume Tracking (candle-generator)

Real trades থেকে volume:

```typescript
// Fetch actual trades in this candle period
const { data: trades } = await supabase
  .from('trades')
  .select('amount, price')
  .eq('token_id', token.id)
  .gte('created_at', roundedTimestamp.toISOString());

const realVolume = trades?.reduce(
  (sum, t) => sum + (parseFloat(String(t.amount)) * parseFloat(String(t.price))),
  0
) || 0;
```

---

## Safety & Stability

| Protection | Value | Purpose |
|------------|-------|---------|
| Max move per tick | 0.01% | Visible patterns without wild swings |
| Pattern swing | 0.03% - 0.15% | Visible candle patterns |
| Mean reversion threshold | 3% | Auto-correction |
| Exchange exposure limit | $10,000 | PnL guard |
| Anti-prediction layers | 5 | Algorithm unpredictability |

---

## প্রত্যাশিত ফলাফল

- ✅ Visible candlestick patterns (W, M, Head & Shoulders)
- ✅ Unpredictable price movements (no one can predict)
- ✅ Proper wicks (upper/lower shadows)
- ✅ Real volume data
- ✅ Loss protection intact
- ✅ System never breaks (stable)

---

## Algorithm Unpredictability Summary

```text
Why No One Can Predict:
=======================
1. Time seed changes every millisecond
2. Price history hash constantly evolves
3. Order book depth ratio fluctuates
4. Random walk adds noise
5. 5% sudden reversal chance
6. 8% pattern skip chance
7. ±30% duration randomization
8. Multiple personality types per token
```

