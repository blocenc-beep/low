
# Trading Algorithm Stability Fix: Realistic Market Behavior

## সমস্যা চিহ্নিত হয়েছে

### বর্তমান সমস্যাগুলো:

| সমস্যা | বর্তমান মান | প্রভাব |
|--------|-------------|--------|
| **Pattern Target Move** | 3-16% per pattern | এক cycle এ অনেক বড় move |
| **Volatility Cap** | 10% (0.1) | অত্যধিক swing তৈরি করে |
| **Single Order Impact** | 2% | একটি order অনেক বেশি move করতে পারে |
| **Cumulative Impact** | 5% per cycle | এক tick এ 5% move সম্ভব |
| **Bot Order Size** | $50-$5000 | Thin liquidity তে বড় impact |
| **Price Step Limit** | 0.5% | অনেক বেশি, gap তৈরি করে |

### প্রমাণ (ডাটাবেস থেকে):
- FGD token: 1 ঘণ্টায় **19% volatility** (high-low gap)
- 24h change: **+35%** (অবাস্তব rapid pump)
- BTC: 24h change **-7.8%** (open_24h $90,265 → current $83,133)

---

## সমাধান: Ultra-Tight Market Controls

### Phase 1: Pattern Movement Reduction

**`smart-market-maker/index.ts` - TAPatternEngine:**

| Pattern | বর্তমান | নতুন (75% হ্রাস) |
|---------|---------|------------------|
| ascending_triangle | 3-8% | 0.5-2% |
| breakout_up | 6-16% | 1-3% |
| double_bottom | 5-13% | 1-3% |
| channel | ±3% | ±0.5% |
| consolidation | ±2% | ±0.3% |

**পরিবর্তন:**
```typescript
// বর্তমান (line 821)
case 'ascending_triangle': return (0.03 + Math.random() * 0.05) * randomizer;

// নতুন - 75% হ্রাস
case 'ascending_triangle': return (0.005 + Math.random() * 0.015) * randomizer;
```

### Phase 2: Volatility Clamping

**`smart-market-maker/index.ts` - Line 1070:**

```typescript
// বর্তমান
marketState.volatility = clamp(0.01 + Math.abs(priceChange) * 2, 0.005, 0.1);

// নতুন - Max 1.5% volatility
marketState.volatility = clamp(0.005 + Math.abs(priceChange) * 0.5, 0.002, 0.015);
```

### Phase 3: Price Impact Limits (Trading Engine)

**`trading-engine/index.ts` - CONFIG:**

| Parameter | বর্তমান | নতুন |
|-----------|---------|------|
| MAX_SINGLE_ORDER_IMPACT | 2% | 0.3% |
| MAX_CUMULATIVE_IMPACT | 5% | 1% |
| PRICE_STEP_LIMIT | 0.5% | 0.1% |

```typescript
const CONFIG = {
  MAX_SINGLE_ORDER_IMPACT: 0.003,   // 0.3% (was 2%)
  MAX_CUMULATIVE_IMPACT: 0.01,      // 1% (was 5%)
  PRICE_STEP_LIMIT: 0.001,          // 0.1% (was 0.5%)
  // ... rest unchanged
};
```

### Phase 4: Bot Order Size Reduction

**`smart-market-maker/index.ts` - SPREAD_CONFIG:**

| Parameter | বর্তমান | নতুন |
|-----------|---------|------|
| BASE_ORDER_USD | $200 | $50 |
| MIN_ORDER_USD | $50 | $10 |
| MAX_ORDER_USD | $2000 | $200 |
| WHALE_ORDER_USD | $5000 | $500 |

```typescript
const SPREAD_CONFIG = {
  // ...existing spread params...
  
  // নতুন - ছোট order size
  BASE_ORDER_USD: 50,
  MIN_ORDER_USD: 10,
  MAX_ORDER_USD: 200,
  WHALE_ORDER_USD: 500,
  // ...
};
```

### Phase 5: Bot Personality Rebalancing

**`smart-market-maker/index.ts` - BOT_PERSONALITIES:**

| Bot | বর্তমান Range | নতুন Range |
|-----|---------------|------------|
| Whale | $500-$5000 | $100-$500 |
| Day Trader | $100-$800 | $20-$150 |
| Scalper | $50-$300 | $10-$50 |
| FOMO Buyer | $80-$600 | $20-$100 |

### Phase 6: Mean Reversion Guard

নতুন mechanism যোগ করব যেখানে:
- যদি price 5% এর বেশি move করে কয়েক ঘণ্টায়, তাহলে **mean reversion pressure** শুরু হবে
- Bots automatically counter-trade করবে oversized moves এ

```typescript
// নতুন function - smart-market-maker এ যোগ হবে
static calculateMeanReversionPressure(
  currentPrice: number,
  recentAvgPrice: number
): { buyPressure: number; sellPressure: number } {
  const deviation = (currentPrice - recentAvgPrice) / recentAvgPrice;
  
  // যদি price 3% এর বেশি উপরে, sell pressure বাড়াও
  if (deviation > 0.03) {
    return { buyPressure: 0.3, sellPressure: 1.5 };
  }
  // যদি price 3% এর বেশি নিচে, buy pressure বাড়াও
  if (deviation < -0.03) {
    return { buyPressure: 1.5, sellPressure: 0.3 };
  }
  
  return { buyPressure: 1, sellPressure: 1 };
}
```

### Phase 7: Liquidity-Based Price Movement

নতুন logic যোগ করব:
- Order book depth অনুযায়ী price movement সীমিত হবে
- Thin liquidity = slower/smaller moves
- Deep liquidity = normal moves allowed

---

## Expected Results

| Metric | বর্তমান | প্রত্যাশিত |
|--------|---------|-----------|
| 1h Volatility | 15-20% | 2-4% |
| 24h Price Change | ±35% | ±5-10% |
| Per-tick Movement | 0.5-1% | 0.05-0.15% |
| Large Pumps/Dumps | সাধারণ | বিরল |

---

## Files to Modify

| File | পরিবর্তন |
|------|---------|
| `supabase/functions/smart-market-maker/index.ts` | Pattern moves, volatility caps, bot sizes, mean reversion |
| `supabase/functions/trading-engine/index.ts` | Price impact limits |
| `supabase/functions/ai-traders/index.ts` | Position sizing reduction |

---

## Technical Summary

মূল সমস্যা হলো algorithm গুলো **অতিরিক্ত aggressive**:
1. Pattern engine 3-16% moves দেয় - real market এ এটা কয়েক দিন/সপ্তাহ লাগে
2. Volatility cap 10% যা অস্বাভাবিক swings create করে
3. Bot order sizes $50-$5000 যা thin liquidity তে massive impact করে
4. Price step 0.5% যা gaps তৈরি করে

সমাধান হলো সব parameter 5-10x কমানো এবং mean reversion mechanism যোগ করা যাতে oversized moves automatically correct হয়।
