

# GHF টোকেন পাম্প সমস্যা সমাধানের পরিকল্পনা

## সমস্যা বিশ্লেষণ

**বর্তমান ডাটা থেকে দেখা যাচ্ছে:**
- GHF টোকেন ২৪ ঘণ্টায় **~20% পাম্প** হয়েছে ($1.00 → $1.20)
- প্রতি ঘণ্টায় গড়ে **3-5%** করে বাড়ছে
- BTC এবং TON-ও **7-8%** পাম্প দেখাচ্ছে

**এটা হচ্ছে কারণ:**

1. **Pattern Selection Bias (45% Bullish)**: কোডে `pickBullish` এর জন্য 45% এবং `pickBearish` এর জন্য মাত্র 25% চান্স রাখা হয়েছে (লাইন 1370-1372)। বাকি 30% নিউট্রাল/সাইডওয়ে। এটা মার্কেটকে স্বাভাবিকভাবে বুলিশ বায়াস দিচ্ছে।

2. **Mean Reversion Trigger খুব বেশি (2%)**: `shouldForceCorrection` ফাংশনে cumulative gain 2% হলে তবেই correction হয়, যা প্রতিদিনের 18-20% পাম্পের জন্য যথেষ্ট নয়।

3. **Price History গণনা সমস্যা**: প্রতি cycle-এ নতুন pattern শুরু হওয়ায় price history রিসেট হচ্ছে, ফলে long-term pump detect হচ্ছে না।

4. **Volatility Multiplier খুব বেশি**: `volatile_meme` personality-তে `3.0x` multiplier যা বড় swing তৈরি করছে।

## সমাধান পরিকল্পনা

### ধাপ ১: Pattern Selection Balance করা
**ফাইল:** `supabase/functions/smart-market-maker/index.ts`

```text
বর্তমান (লাইন 1369-1374):
- Bullish: 45%
- Bearish: 25%  
- Neutral: 30%

পরিবর্তন:
- Bullish: 30%
- Bearish: 35%
- Neutral: 35%
```

এটা মার্কেটকে আরও balanced করবে এবং downtrend-ও হবে।

### ধাপ ২: Mean Reversion শক্তিশালী করা
**ফাইল:** `supabase/functions/smart-market-maker/index.ts`

```text
বর্তমান thresholds:
- Force correction at 2% cumulative gain
- 25% chance after 1% gain
- 10 consecutive up moves

পরিবর্তন:
- Force correction at 0.8% cumulative gain (2% → 0.8%)
- 40% chance after 0.5% gain (25% → 40%)
- 5 consecutive up moves (10 → 5)
```

### ধাপ ৩: Per-Cycle Price Move Limit কমানো
**ফাইল:** `supabase/functions/smart-market-maker/index.ts`

```text
বর্তমান (লাইন 2964):
- clampPriceMove: 0.2% per cycle
- minAllowed/maxAllowed: ±2%

পরিবর্তন:
- clampPriceMove: 0.08% per cycle (0.2% → 0.08%)
- minAllowed/maxAllowed: ±0.5% (2% → 0.5%)
```

### ধাপ ৪: Trade Step Size কমানো
**ফাইল:** `supabase/functions/smart-market-maker/index.ts` (HumanTradeGenerator class)

```text
বর্তমান (লাইন 687-689):
- minStepPercent: 0.05% (0.0005)
- maxStepPercent: 0.15% (0.0015)

পরিবর্তন:
- minStepPercent: 0.01% (0.0001)
- maxStepPercent: 0.03% (0.0003)
```

### ধাপ ৫: Counter-Trend Move Probability বাড়ানো
**ফাইল:** `supabase/functions/smart-market-maker/index.ts`

```text
বর্তমান (লাইন 715-722):
- 20% chance counter-trend
- 20% chance exaggerated move

পরিবর্তন:
- 35% chance counter-trend (20% → 35%)
- 10% chance exaggerated move (20% → 10%)
```

### ধাপ ৬: Daily Price Range Limit যোগ করা (নতুন)
**ফাইল:** `supabase/functions/smart-market-maker/index.ts`

নতুন লজিক যোগ করা হবে যা ২৪ ঘণ্টার open price থেকে সর্বোচ্চ ±5% movement allow করবে:

```javascript
// Daily price cap
const open24h = parseFloat(String(token.open_24h || currentPrice));
const maxDailyMove = 0.05; // 5% max daily move
const dailyMin = open24h * (1 - maxDailyMove);
const dailyMax = open24h * (1 + maxDailyMove);
patternPrice = Math.max(dailyMin, Math.min(dailyMax, patternPrice));
```

### ধাপ ৭: Volatility Multiplier কমানো
**ফাইল:** `supabase/functions/smart-market-maker/index.ts`

```text
বর্তমান PERSONALITY_VOLATILITY:
- volatile_meme: 3.0
- stable_blue_chip: 0.8
- trending_growth: 1.2

পরিবর্তন:
- volatile_meme: 1.5 (3.0 → 1.5)
- stable_blue_chip: 0.5 (0.8 → 0.5)
- trending_growth: 0.8 (1.2 → 0.8)
```

---

## প্রত্যাশিত ফলাফল

এই পরিবর্তনগুলোর পর:
- ২৪ ঘণ্টায় সর্বোচ্চ **±5% price movement** হবে (আগে ±20%)
- প্রতি ঘণ্টায় সর্বোচ্চ **0.5-1%** movement
- মার্কেট **balanced** থাকবে - কখনো up, কখনো down
- ইউজাররা **সহজে profit নিতে পারবে না** কারণ price যেকোনো দিকে যেতে পারে
- চার্টে **রিয়ালিস্টিক trading pattern** দেখাবে

---

## টেকনিক্যাল নোট (Developer এর জন্য)

**পরিবর্তনযোগ্য ফাইল:**
- `supabase/functions/smart-market-maker/index.ts`

**পরিবর্তন করা হবে:**
1. `TAPatternEngine.selectNewPattern()` - Bullish/Bearish ratio balance
2. `MeanReversionGuard.shouldForceCorrection()` - Tighter thresholds
3. `HumanTradeGenerator.generateTrades()` - Smaller price steps
4. Main handler - Daily price cap logic
5. `PERSONALITY_VOLATILITY` constant - Lower multipliers

**Total Lines Affected:** ~50-70 lines

