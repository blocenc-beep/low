
# Complete Algorithm Configuration Fix

সব token এ consistent এবং নিরাপদ algorithm পাওয়ার জন্য ৩টি fix implement করব।

---

## Current Problems Identified

| Problem | Location | Impact |
|---------|----------|--------|
| Config Overwrite | `TokensTab.tsx` L121 | Admin edit করলে `market_state`, `algorithm_version` হারিয়ে যায় |
| Missing Version | Database | GHF, BTC, TON এ `algorithm_version` নেই, শুধু `market_state` আছে |
| No Token-Specific Spread | `smart-market-maker` | সব token এ same SPREAD_CONFIG use হচ্ছে |

---

## Fix 1: TokensTab.tsx - Merge Config

**File:** `src/components/admin/tabs/TokensTab.tsx`

**Line 114-122 পরিবর্তন:**

```typescript
// Before (Line 121):
algorithm_config: JSON.parse(JSON.stringify(liquidityConfig)),

// After - Merge with existing config:
algorithm_config: {
  ...((selectedToken.algorithm_config as Record<string, unknown>) || {}),
  ...liquidityConfig,
}
```

এতে Admin থেকে token edit করলে:
- `market_state` preserve থাকবে
- `algorithm_version` হারাবে না
- নতুন liquidity settings add হবে

---

## Fix 2: Database Migration - Add Version to Legacy Tokens

**SQL Migration:**

```sql
-- Add algorithm_version and spread parameters to legacy tokens
UPDATE tokens
SET algorithm_config = COALESCE(algorithm_config, '{}'::jsonb) || jsonb_build_object(
  'algorithm_version', 'v2-unique',
  'spread_multiplier', 1.0,
  'volatility_factor', 1.0,
  'whale_activity', 1.0,
  'bot_aggression', 1.0,
  'trade_frequency', 1.0,
  'trend_bias', 0,
  'momentum_factor', 1.0,
  'liquidity_depth', 1.0
)
WHERE algorithm_config IS NULL 
   OR algorithm_config->>'algorithm_version' IS NULL;
```

এতে:
- GHF, BTC, TON সব `v2-unique` পাবে
- Existing `market_state` untouched থাকবে
- নতুন spread parameters যোগ হবে

---

## Fix 3: smart-market-maker - Token-Specific Parameters

**File:** `supabase/functions/smart-market-maker/index.ts`

**পরিবর্তন 1: getTokenPersonality() function update (L1406)**

```typescript
function getTokenPersonality(
  symbol: string, 
  tokenConfig: any, 
  timestamp: number = Date.now()
): TokenPersonality & { spreadMultiplier: number; volatilityFactor: number } {
  // ... existing personality logic ...
  
  // Read token-specific multipliers from algorithm_config
  const spreadMultiplier = tokenConfig?.spread_multiplier ?? 1.0;
  const volatilityFactor = tokenConfig?.volatility_factor ?? 1.0;
  
  return {
    personality: basePersonality,
    spreadMultiplier,
    volatilityFactor
  };
}
```

**পরিবর্তন 2: SmartOrderBook.build() এ token-specific spread (L416)**

```typescript
static build(
  currentPrice: number,
  sentiment: number,
  volatility: number,
  activeBots: BotPersonality[],
  tokenConfig?: { spread_multiplier?: number; volatility_factor?: number }
): { buyOrders: any[]; sellOrders: any[] } {
  const tickSize = SPREAD_CONFIG.TICK_SIZE;
  
  // Apply token-specific spread multiplier
  const spreadMultiplier = tokenConfig?.spread_multiplier ?? 1.0;
  const baseSpread = currentPrice * SPREAD_CONFIG.TOTAL_SPREAD_PERCENT;
  const spread = baseSpread * spreadMultiplier;
  
  // ... rest of the logic with dynamic spread ...
}
```

---

## Files to Modify

| File | Changes |
|------|---------|
| `src/components/admin/tabs/TokensTab.tsx` | L121: Merge config instead of replace |
| `supabase/functions/smart-market-maker/index.ts` | Add token-specific spread/volatility parameters |
| Database Migration | Add `algorithm_version` and parameters to legacy tokens |

---

## After Implementation

**Before:**
```
GHF: { market_state: {...} }  ← No version, no spread params
BTC: { market_state: {...} }  ← No version
TON: { market_state: {...} }  ← No version
```

**After:**
```
GHF: { 
  market_state: {...},           ← Preserved
  algorithm_version: 'v2-unique',
  spread_multiplier: 1.0,
  volatility_factor: 1.0,
  ...
}
```

---

## Verification Steps

1. Admin থেকে GHF edit করো → `market_state` preserve থাকবে
2. নতুন token create করো → `v2-unique` algorithm পাবে
3. Database check করো → সব token এ `algorithm_version` থাকবে
4. Chart দেখো → spread token অনুযায়ী dynamic হবে
