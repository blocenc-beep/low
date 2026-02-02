
# 🎯 `trending_growth` Default Personality এবং Chart Pattern Enhancement Plan

## সমস্যা বিশ্লেষণ

বর্তমানে নতুন টোকেনগুলোর (যেমন GHF) personality assignment random hash-based:
```
Line 1446-1454: else block এ symbol hash দিয়ে 6টি personality থেকে random select হয়
```
এর ফলে GHF-এর মতো নতুন টোকেন `mean_reverter` পেয়ে যায় যেটা প্রতিটা gain এ aggressive correction করে chart flat করে দেয়।

**আরো সমস্যা:**
- Per-tick movement খুব ছোট (`0.0002 = 0.02%`) — candle দেখা যায় না
- Range clamp খুব tight (`±1.5%`) — pattern complete হওয়ার আগেই block হয়ে যায়
- Mean reversion খুব aggressive (3 consecutive up = force correction)

---

## সমাধান Overview

```text
┌─────────────────────────────────────────────────────────────────┐
│                    পরিবর্তনের Summary                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1️⃣ DEFAULT PERSONALITY: trending_growth (line 1446-1455)     │
│     └─► নতুন/unknown টোকেন = trending_growth (mean_reverter নয়)│
│                                                                 │
│  2️⃣ VISIBLE CHART MOVEMENT (line 2339-2345)                   │
│     └─► Per-tick: 0.02% → 0.08% (4x বাড়বে)                    │
│     └─► Range: ±1.5% → ±3% (pattern complete হবে)              │
│                                                                 │
│  3️⃣ RELAXED MEAN REVERSION (line 1300-1340)                   │
│     └─► Consecutive limit: 3 → 5 moves                          │
│     └─► Gain threshold: 0.5% → 0.8% (pattern জন্য জায়গা)      │
│                                                                 │
│  4️⃣ REAL TRADE RESPECTING (NEW section ~line 2113)            │
│     └─► Real user pump হলে anchor price update হবে             │
│     └─► Bot ঐ নতুন price এ liquidity দেবে, fight করবে না      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## File Changes

### 📁 `supabase/functions/smart-market-maker/index.ts`

#### Change 1: Default Personality = `trending_growth`
**Line 1446-1455** এ else block পরিবর্তন:

```typescript
// আগে: Random hash-based (mean_reverter হয়ে যেতে পারতো)
const personalities: TokenPersonality[] = [
  'volatile_meme', 'stable_blue_chip', 'trending_growth', 
  'range_trader', 'momentum_chaser', 'mean_reverter'
];
basePersonality = personalities[timeHash % personalities.length];

// পরে: Default trending_growth
basePersonality = 'trending_growth';
```

---

#### Change 2: Chart Visibility - Per-Tick Movement বৃদ্ধি
**Line 2339-2340** পরিবর্তন:

```typescript
// আগে: 0.02% per tick (খুব ছোট, candle দেখা যায় না)
patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, 0.0002);

// পরে: 0.08% per tick (4x বড়, visible candles)
patternPrice = MeanReversionGuard.clampPriceMove(anchorPrice, patternPrice, 0.0008);
```

---

#### Change 3: Range Clamp বৃদ্ধি - Pattern Complete করার জায়গা
**Line 2342-2345** পরিবর্তন:

```typescript
// আগে: ±1.5% tight range
const minAllowed = anchorPrice * 0.985;
const maxAllowed = anchorPrice * 1.015;

// পরে: ±3% expanded range
const minAllowed = anchorPrice * 0.97;
const maxAllowed = anchorPrice * 1.03;
```

---

#### Change 4: Mean Reversion Relaxation
**Line 1305-1306** পরিবর্তন:

```typescript
// আগে: 0.5% gain বা 3 consecutive up = force correction
if (newGains > 0.005 || newConsecUp > 3) {

// পরে: 0.8% gain বা 5 consecutive up = force correction
if (newGains > 0.008 || newConsecUp > 5) {
```

**Line 1321** পরিবর্তন:
```typescript
// আগে: 0.3% এ 40% chance correction
if (newGains > 0.003 && Math.random() < 0.4) {

// পরে: 0.5% এ 30% chance correction
if (newGains > 0.005 && Math.random() < 0.3) {
```

---

#### Change 5: Real Trade Respecting System (নতুন)
**Line 2113-2138** এর পরে নতুন section যোগ:

```typescript
// ============== REAL USER TRADE DETECTION ==============
// Detect real trades (non-bot) in last 5 minutes and respect their price
const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
const { data: realTrades } = await supabase
  .from('trades')
  .select('price, amount, total, buyer_id, seller_id')
  .eq('token_id', token.id)
  .gte('created_at', fiveMinAgo)
  .not('buyer_id', 'in', `(${VIRTUAL_BOT_IDS.join(',')})`)
  .not('seller_id', 'in', `(${VIRTUAL_BOT_IDS.join(',')})`);

if (realTrades && realTrades.length >= 3) {
  // Calculate VWAP (Volume Weighted Average Price)
  const totalVolume = realTrades.reduce((sum, t) => sum + parseFloat(String(t.total)), 0);
  const vwap = realTrades.reduce((sum, t) => 
    sum + parseFloat(String(t.price)) * parseFloat(String(t.total)), 0
  ) / totalVolume;
  
  // Only respect if minimum volume threshold met ($10)
  if (totalVolume >= 10) {
    const priceDiff = Math.abs(vwap - anchorPrice) / anchorPrice;
    
    // If real trades moved price more than 2%, update anchor
    if (priceDiff > 0.02) {
      console.log(`[Real Trade] ${token.symbol}: Detected real VWAP $${vwap.toFixed(4)} vs anchor $${anchorPrice.toFixed(4)}`);
      anchorPrice = vwap;  // Shift anchor to real trade level
      
      // Also update daily open if it's a pump (to avoid fighting)
      if (vwap > marketState.dailyOpenPrice) {
        marketState.dailyOpenPrice = vwap;
        console.log(`[Real Trade] ${token.symbol}: Daily open updated to $${vwap.toFixed(4)}`);
      }
    }
  }
}
```

---

### 📁 `supabase/functions/approve-token-request/index.ts`

#### Change 6: নতুন টোকেন তৈরির সময় Default Config সেট
**Line 83-104** এ `algorithm_config` এ default personality যোগ:

```typescript
// আগে: শুধু request থেকে config নেওয়া হতো
algorithm_config: request.algorithm_config,

// পরে: Default trending_growth সহ merge করা হবে
algorithm_config: {
  ...(request.algorithm_config || {}),
  default_personality: 'trending_growth',
  volatility_factor: 1.2,  // trending_growth এর জন্য
  algorithm_version: 'v2-growth',
  market_state: {
    sentiment: 0.1,  // Slight bullish start
    trend: 0.1,
    volatility: 0.02,
  }
},
```

---

## Before vs After Comparison

| Feature | আগে | পরে |
|---------|------|-----|
| **নতুন টোকেন Personality** | Random (mean_reverter হতে পারে) | `trending_growth` (fixed) |
| **Per-tick movement** | 0.02% (flat chart) | 0.08% (visible candles) |
| **Price range** | ±1.5% (tight) | ±3% (pattern room) |
| **Mean reversion trigger** | 3 consecutive up / 0.5% gain | 5 consecutive up / 0.8% gain |
| **Real pump response** | Bot fights back | Bot respects & provides liquidity |

---

## Trending Growth Personality Features

`trending_growth` personality এ যা থাকবে:
- **Pattern Pool:** bull_flag, cup_and_handle, ascending_triangle, stair_step_up, breakout_up, impulse_wave, rounding_bottom, corrective_wave, bear_flag, stair_step_down
- **Volatility:** 1.2x (BTC/ETH এর চেয়ে বেশি, meme coin এর চেয়ে কম)
- **Pattern Duration:** 60-150 ticks (মাঝারি — pattern দেখার জন্য যথেষ্ট)
- **Trend Continuation:** 75% probability (uptrend চালু থাকলে চলতে থাকবে)

---

## Technical Details

### Real Trade Respecting Logic Flow
```text
1. Last 5 min এর non-bot trades fetch
2. ≥3 trades এবং ≥$10 volume থাকলে:
   ├─► VWAP calculate
   ├─► যদি VWAP anchor থেকে 2%+ দূরে:
   │    ├─► Anchor = VWAP (shift করে দাও)
   │    └─► Daily open ও update (pump respect)
   └─► Bot এই নতুন price এ orderbook build করবে
```

### Safety Guards (যা বদলাবে না)
- Daily cap ±3% (unchanged)
- Anti-prediction engine (unchanged)
- Trap hour system (unchanged)
- Lorenz chaos (unchanged)

---

## Files to Modify

| File | Changes |
|------|---------|
| `supabase/functions/smart-market-maker/index.ts` | 5 sections update |
| `supabase/functions/approve-token-request/index.ts` | Default config যোগ |
