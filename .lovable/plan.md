

# GHF Token Anti-Pump Fix - Implementation Plan

## সমস্যা সনাক্তকরণ

GHF টোকেন বিশ্লেষণ করে দেখা গেছে:
- **দিনের শুরুর প্রাইস**: $1.01 (05:03:56)
- **বর্তমান প্রাইস**: $1.75+ (19:44:xx)  
- **দৈনিক বৃদ্ধি**: +73% 😱 (যেখানে ±5% হওয়ার কথা!)

### মূল সমস্যাগুলো:

1. **Daily Open Price বাগ**: `DailyCapEnforcer` এ daily open সঠিকভাবে persist হচ্ছে না
   - `dailyOpenPrice: 1.73707894` দেখাচ্ছে (ভুল!)
   - আসল daily open ছিল `$1.01`
   - কারণ: প্রতি cycle-এ anchor price থেকে নতুন daily open সেট হচ্ছে যদি date মিলে যায়

2. **MeanReversionGuard Static Map সমস্যা**:
   - `cumulativeGainTracker` static Map Edge Function প্রতি কলে রিসেট হয়
   - Cumulative gain tracking কাজ করছে না

3. **Daily Cap Enforcement Logic বাগ**:
   - Cap enforce হচ্ছে কিন্তু ভুল base price থেকে

---

## সমাধান পরিকল্পনা

### 1. Daily Open Price সঠিকভাবে Persist করা

```typescript
// বর্তমান সমস্যা (line 2079-2086):
const dailyOpenResult = DailyCapEnforcer.getDailyOpenPrice(
  token.id, 
  anchorPrice,  // ❌ এটা ভুল! প্রতিবার নতুন anchor থেকে set হচ্ছে
  marketState.dailyOpenPrice, 
  marketState.dailyOpenDate
);

// সমাধান:
// শুধুমাত্র দিনের প্রথমবার daily open সেট করা উচিত
// বাকি সময় existing open price ব্যবহার করতে হবে
```

**Fix করতে হবে `DailyCapEnforcer.getDailyOpenPrice()` মেথড:**
- যদি `existingOpenPrice > 0` এবং `existingDate === today` থাকে, সেটাই ব্যবহার করতে হবে
- নতুন দিনে প্রথম ট্রেডের প্রাইস থেকে daily open সেট করতে হবে

### 2. Database থেকে True Daily Open ফেচ করা

প্রতিদিনের প্রথম ট্রেড প্রাইস ডাটাবেস থেকে fetch করে daily open হিসেবে ব্যবহার করতে হবে:

```typescript
// দিনের শুরুর ট্রেড প্রাইস ফেচ
const startOfToday = new Date();
startOfToday.setHours(0, 0, 0, 0);

const { data: firstTradeToday } = await supabase
  .from('trades')
  .select('price')
  .eq('token_id', token.id)
  .gte('created_at', startOfToday.toISOString())
  .order('created_at', { ascending: true })
  .limit(1)
  .maybeSingle();

// এটাই হবে true daily open price
const trueDailyOpen = firstTradeToday?.price || currentPrice;
```

### 3. MeanReversionGuard এর Cumulative Tracker Persist করা

Static Map এর পরিবর্তে marketState এ cumulative tracker সংরক্ষণ করতে হবে:

```typescript
interface MarketState {
  // ... existing fields ...
  cumulativeGains?: number;        // নতুন: Cumulative gain tracker
  consecutiveUp?: number;          // নতুন: Consecutive up counter
  consecutiveDown?: number;        // নতুন: Consecutive down counter
}
```

### 4. Daily Cap Enforcement শক্তিশালী করা

```typescript
// প্রতি tick-এ সর্বোচ্চ 0.02% movement
// দৈনিক সর্বোচ্চ ±3% (আরো strict)
static readonly MAX_DAILY_CHANGE = 0.03; // ±3% (was ±5%)
```

---

## ফাইল পরিবর্তন

### `supabase/functions/smart-market-maker/index.ts`

| অবস্থান | পরিবর্তন |
|---------|----------|
| Line 1155-1173 | `DailyCapEnforcer.getDailyOpenPrice()` ফিক্স - existing open preserve করা |
| Line 1200-1316 | `MeanReversionGuard` - static Map সরিয়ে marketState এ persist করা |
| Line 2017-2030 | Database থেকে true daily open ফেচ করা |
| Line 2079-2086 | Daily open logic ফিক্স |
| Line 2189-2195 | Per-tick clamp আরো strict করা (0.02%) |

---

## Technical Changes

### Change 1: DailyCapEnforcer Fix

```typescript
class DailyCapEnforcer {
  static readonly MAX_DAILY_CHANGE = 0.03; // ±3% (reduced from ±5%)
  
  static getDailyOpenPrice(
    tokenId: string, 
    currentPrice: number, 
    existingOpenPrice?: number, 
    existingDate?: string
  ): { price: number; date: string; isNewDay: boolean } {
    const today = new Date().toDateString();
    
    // KEY FIX: ONLY use existing open if it's valid and from today
    if (existingOpenPrice && existingOpenPrice > 0 && existingDate === today) {
      // Return existing - do NOT override!
      return { price: existingOpenPrice, date: today, isNewDay: false };
    }
    
    // New day - this is the ONLY time we set a new open price
    console.log(`[Daily Cap] ${tokenId}: NEW DAY - setting open to $${currentPrice.toFixed(4)}`);
    return { price: currentPrice, date: today, isNewDay: true };
  }
}
```

### Change 2: True Daily Open from Database

```typescript
// Main handler এ যোগ করতে হবে (before pattern processing):

// Fetch true daily open from first trade of today
const startOfToday = new Date();
startOfToday.setHours(0, 0, 0, 0);

const { data: firstTradeToday } = await supabase
  .from('trades')
  .select('price')
  .eq('token_id', token.id)
  .gte('created_at', startOfToday.toISOString())
  .order('created_at', { ascending: true })
  .limit(1)
  .maybeSingle();

// Use first trade as true daily open, fallback to saved state
let trueDailyOpen: number;
if (firstTradeToday) {
  trueDailyOpen = parseFloat(String(firstTradeToday.price));
} else if (marketState.dailyOpenPrice && marketState.dailyOpenPrice > 0) {
  trueDailyOpen = marketState.dailyOpenPrice;
} else {
  trueDailyOpen = currentPrice;
}

// Override daily open with true value
marketState.dailyOpenPrice = trueDailyOpen;
marketState.dailyOpenDate = new Date().toDateString();

console.log(`[Daily Cap] ${token.symbol}: True daily open = $${trueDailyOpen.toFixed(4)}`);
```

### Change 3: MeanReversionGuard Persistence

```typescript
// MarketState interface এ যোগ:
interface MarketState {
  // ... existing fields ...
  cumulativeGains?: number;
  consecutiveUp?: number;
  consecutiveDown?: number;
  lastTrackedPrice?: number;
}

// MeanReversionGuard method update:
static shouldForceCorrection(
  tokenId: string, 
  currentPrice: number, 
  previousPrice: number,
  state: MarketState  // Pass state instead of using static Map
): { force: boolean; direction: 'down' | 'up' | null; strength: number; updatedState: Partial<MarketState> } {
  
  const gains = state.cumulativeGains || 0;
  const consecutiveUp = state.consecutiveUp || 0;
  const consecutiveDown = state.consecutiveDown || 0;
  const lastPrice = state.lastTrackedPrice || currentPrice;
  
  const priceChange = (currentPrice - lastPrice) / lastPrice;
  
  let newGains = gains;
  let newConsecUp = consecutiveUp;
  let newConsecDown = consecutiveDown;
  
  if (priceChange > 0.00005) {
    newGains += priceChange;
    newConsecUp++;
    newConsecDown = 0;
  } else if (priceChange < -0.00005) {
    newGains = Math.max(-0.02, newGains + priceChange);
    newConsecUp = 0;
    newConsecDown++;
  }
  
  const updatedState = {
    cumulativeGains: newGains,
    consecutiveUp: newConsecUp,
    consecutiveDown: newConsecDown,
    lastTrackedPrice: currentPrice
  };
  
  // Force correction logic (same as before)
  if (newGains > 0.005 || newConsecUp > 3) {
    console.log(`[Mean Reversion] ${tokenId}: FORCED correction - gains=${(newGains * 100).toFixed(3)}%`);
    return { 
      force: true, 
      direction: 'down', 
      strength: 0.9 + Math.random() * 0.3,
      updatedState: { ...updatedState, cumulativeGains: -0.002, consecutiveUp: 0 }
    };
  }
  
  return { force: false, direction: null, strength: 0, updatedState };
}
```

### Change 4: Ultra-Strict Per-Tick Clamp

```typescript
// Line 2189-2195: আরো strict করা
// Clamp to 0.02% per cycle (was 0.05%)
patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, 0.0002);

// Tighter range: ±1.5% (was ±3%)
const minAllowed = anchorPrice * 0.985;
const maxAllowed = anchorPrice * 1.015;
patternPrice = Math.max(minAllowed, Math.min(maxAllowed, patternPrice));
```

---

## প্রত্যাশিত ফলাফল

এই পরিবর্তনের পরে:

| আগে | পরে |
|-----|-----|
| GHF +73% daily pump | সর্বোচ্চ ±3% daily change |
| Daily open ভুলভাবে রিসেট | True daily open persist |
| Cumulative gain tracking fail | Proper persistence in marketState |
| 0.05% per-tick move | 0.02% per-tick move |
| ±3% tick range | ±1.5% tick range |

**চার্ট আচরণ:**
- ধীর, স্মুথ প্রাইস মুভমেন্ট
- দৈনিক সর্বোচ্চ ±3% চেঞ্জ
- Fake pump আর সম্ভব নয়
- রিয়েলিস্টিক oscillation

