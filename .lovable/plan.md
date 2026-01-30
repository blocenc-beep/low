
# Order Matchmaking Bug Fix

## সমস্যা চিহ্নিত

Logs থেকে দেখা যাচ্ছে:
```
[Engine] Cumulative impact limit reached (0.00%)
[Engine] FGD: No matches found
```

### মূল Bug:
`ProgressiveMatchingEngine` এ **cumulative impact calculation** ভুলভাবে কাজ করছে। যখন `currentPrice = 0` বা calculation শুরু হয়, তখন `potentialNewImpact` সবসময় `MAX_CUMULATIVE_IMPACT` এর বেশি হয়ে যাচ্ছে এবং matching block হচ্ছে।

### ডাটাবেস থেকে প্রমাণ:

| Token | Highest Buy | Lowest Sell | Status |
|-------|-------------|-------------|--------|
| BTC | $84,186 | $83,941 | **SHOULD MATCH!** |
| FGD | $14.32 | $14.30 | **SHOULD MATCH!** |

এই orders গুলো overlap করছে (buy price > sell price), তাই match হওয়া উচিত!

---

## Root Cause Analysis

`trading-engine/index.ts` এ Line 122-129:

```typescript
// Check cumulative impact
const potentialNewImpact = this.currentPrice > 0
  ? Math.abs(sellOrder.price - this.currentPrice) / this.currentPrice
  : 0;

if (this.priceMovement + potentialNewImpact > CONFIG.MAX_CUMULATIVE_IMPACT) {
  console.log(`[Engine] Cumulative impact limit reached...`);
  break; // ❌ এখানে matching stop হচ্ছে!
}
```

### সমস্যা ১: Impact Calculation এ ভুল
- যখন `sellOrder.price` আর `currentPrice` এর মধ্যে difference 1% এর বেশি, তখন সব order reject হচ্ছে
- কিন্তু যদি `buyOrder.price >= sellOrder.price` হয়, তাহলে এটা **valid match** - price impact irrelevant

### সমস্যা ২: Wrong Reference Price
- `currentPrice` হলো token এর last traded price
- কিন্তু matching এ check করা উচিত **buyer willing to pay >= seller asking price**
- Impact check শুধু market order এ relevant, limit order match এ না

### সমস্যা ৩: First Match Problem
- `this.priceMovement = 0` থেকে শুরু হয়
- প্রথম match এ যদি `potentialNewImpact > 0.01` (1%), তাহলে কোনো match হয় না
- এটাই "Cumulative impact limit reached (0.00%)" message এর কারণ

---

## সমাধান

### 1. Fix Matching Logic - Price Check Should Be Primary

```typescript
// CORRECT: If buyer pays >= seller asks, it's a valid match
// Price impact limits should only apply to HOW MUCH can fill, not WHETHER to match
if (buyOrder.price >= sellOrder.price) {
  // This is a valid match - proceed
  const matchAmount = Math.min(buyRemaining, sellRemaining);
  // ...
}
```

### 2. Impact Check Should Limit Quantity, Not Block Match

```typescript
// Impact check should reduce match size, not block completely
if (impactTooHigh) {
  // Reduce match amount, don't skip entirely
  matchAmount = Math.min(matchAmount, calculateMaxSafeAmount());
}
```

### 3. Remove Cumulative Impact for Limit Order Matching

Limit orders এর জন্য:
- User already agreed to buy at X price
- User already agreed to sell at Y price
- If X >= Y, it's a valid trade regardless of "market impact"

Impact limits শুধু **market orders** এ applicable হওয়া উচিত।

---

## Implementation Changes

### File: `supabase/functions/trading-engine/index.ts`

#### Change 1: Fix findMatches() Method (Line 82-172)

```typescript
// Progressive matching - simplified and correct
findMatches(): MatchResult[] {
  const matches: MatchResult[] = [];
  
  // Sort sell orders by price (lowest first) - best prices first
  const sortedSells = [...this.sellOrders].sort((a, b) => a.price - b.price);
  
  for (const buyOrder of this.buyOrders) {
    const buyRemaining = this.getRemainingAmount(buyOrder);
    if (buyRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
    
    let remainingToBuy = buyRemaining;
    
    for (const sellOrder of sortedSells) {
      if (remainingToBuy < CONFIG.MIN_MATCH_AMOUNT) break;
      
      // PRIMARY CHECK: Buyer willing to pay >= Seller asking
      // This is the ONLY condition needed for a valid limit order match
      if (buyOrder.price < sellOrder.price) continue;
      
      // No self-trading for real users
      if (this.isSelfTrade(buyOrder.user_id, sellOrder.user_id)) continue;
      
      const sellRemaining = this.getRemainingAmount(sellOrder);
      if (sellRemaining < CONFIG.MIN_MATCH_AMOUNT) continue;
      
      // EXECUTE MATCH - no impact blocking for limit orders
      const matchAmount = Math.min(remainingToBuy, sellRemaining);
      const matchPrice = sellOrder.price; // Best execution: fill at seller's price
      
      matches.push({
        trade: {
          buyer_id: buyOrder.user_id,
          seller_id: sellOrder.user_id,
          price: matchPrice,
          amount: matchAmount,
          total: matchPrice * matchAmount,
        },
        buyOrderId: buyOrder.id,
        sellOrderId: sellOrder.id,
        buyerIsBot: VIRTUAL_BOT_IDS.has(buyOrder.user_id),
        sellerIsBot: VIRTUAL_BOT_IDS.has(sellOrder.user_id),
      });
      
      // Update tracking
      this.fillState.set(buyOrder.id, (this.fillState.get(buyOrder.id) || 0) + matchAmount);
      this.fillState.set(sellOrder.id, (this.fillState.get(sellOrder.id) || 0) + matchAmount);
      remainingToBuy -= matchAmount;
      this.lastMatchPrice = matchPrice;
      
      // Track price movement for stats only (not for blocking)
      if (this.currentPrice > 0) {
        this.priceMovement = Math.abs(matchPrice - this.currentPrice) / this.currentPrice;
      }
    }
  }
  
  return matches;
}
```

#### Change 2: Simplify CONFIG - Remove Over-restrictive Limits

```typescript
const CONFIG = {
  // Keep safety limits but not for blocking matches
  MIN_PRICE: 0.00000001,
  MIN_MATCH_AMOUNT: 0.00000001,
  
  // Performance tuning
  BATCH_SIZE: 25,
  MAX_ORDERS_PER_SIDE: 100,
  
  // Parallel execution
  PARALLEL_TOKEN_LIMIT: 3,
  
  // Remove these or make them warnings-only:
  // MAX_SINGLE_ORDER_IMPACT - not needed for limit orders
  // MAX_CUMULATIVE_IMPACT - not needed for limit orders
  // PRICE_STEP_LIMIT - not needed for limit orders
};
```

---

## Additional Fix: Order Status Query

OrderBook component এ `status` filter check করা দরকার:

```typescript
// Current: .in("status", ["open", "partial"])
// Add 'partial' status orders are being fetched correctly
```

---

## Expected Results After Fix

| Before | After |
|--------|-------|
| "Cumulative impact limit reached (0.00%)" | Orders matched correctly |
| Overlapping orders not matching | `buyPrice >= sellPrice` = match |
| Engine blocking valid trades | Engine executes all valid matches |
| BTC/FGD orders stuck | Orders fill as expected |

---

## Summary

### মূল সমস্যা:
Trading engine এ **cumulative price impact** check অপ্রয়োজনীয়ভাবে limit order matching block করছে।

### সমাধান:
- Limit orders এর জন্য শুধু `buyPrice >= sellPrice` check করো
- Price impact limits শুধু market orders এ apply করো
- Cumulative impact tracking রাখো শুধু logging/stats এর জন্য, blocking এর জন্য না

### Files to Modify:
| File | Change |
|------|--------|
| `supabase/functions/trading-engine/index.ts` | Fix matching logic, remove blocking impact checks |
