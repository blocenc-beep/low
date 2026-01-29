
# 24-Hour High/Low Price Tracking System

## Overview
This implementation adds proper 24-hour High (H) and Low (L) price tracking to the tokens table, with:
1. **Client-side percentage calculation** showing where current price sits between H and L
2. **Real-time H/L updates** when candle prices exceed current bounds
3. **Edge function for 24-hour reset** via scheduled cron job

---

## Current Situation

Right now:
- `stats24h.high` and `stats24h.low` are calculated client-side by querying trades
- This causes multiple database calls on every token selection
- H/L values are not persisted, making them inconsistent across users
- No automatic 24-hour reset mechanism exists for H/L

---

## Implementation Plan

### Phase 1: Database Schema Update

Add two new columns to the `tokens` table:
- `high_24h` (numeric) - 24-hour high price
- `low_24h` (numeric) - 24-hour low price

```sql
ALTER TABLE tokens 
ADD COLUMN high_24h NUMERIC DEFAULT 0,
ADD COLUMN low_24h NUMERIC DEFAULT 0;

-- Initialize with current prices
UPDATE tokens SET high_24h = current_price, low_24h = current_price WHERE high_24h = 0;
```

---

### Phase 2: Client-Side Changes

#### Trade.tsx - Percentage Calculation

Replace the current percentage change with a **position percentage** showing where price is between H and L:

```text
Position % = ((current_price - low_24h) / (high_24h - low_24h)) * 100

Example:
- H = 100, L = 80, Current = 90
- Position = ((90 - 80) / (100 - 80)) * 100 = 50%
- Shows "50%" (midway between low and high)

Edge cases:
- If H == L (no range): Show "0%" or "--"
- If current > H: Show ">100%"
- If current < L: Show "<0%"
```

#### Display Format
```text
Current: +50%  H:97,855.38  L:51,692.80

Where +50% means price is 50% between L and H
- Near L (0-30%): Show in red/danger color
- Middle (30-70%): Show in neutral/yellow color  
- Near H (70-100%): Show in green/success color
```

---

### Phase 3: Real-time H/L Updates

#### Trading Engine Update

When a trade executes, the `atomic_match_order` function already updates `current_price`. We need to also update `high_24h` and `low_24h`:

```sql
-- After price update in atomic_match_order
UPDATE tokens SET 
  current_price = v_fill_price,
  high_24h = GREATEST(high_24h, v_fill_price),  -- Update if new high
  low_24h = LEAST(low_24h, v_fill_price)        -- Update if new low
WHERE id = p_token_id;
```

This ensures H/L update atomically with every trade.

---

### Phase 4: Edge Function - 24-Hour Reset

Update the existing `reset-24h-volume` edge function to also reset H/L:

```typescript
// reset-24h-volume/index.ts additions

for (const token of tokens) {
  const currentPrice = parseFloat(String(token.current_price || 0));
  
  // ... existing volume reset code ...
  
  updates.push({
    id: token.id,
    price_change_24h: priceChange24h,
    volume_24h: 0,
    high_24h: currentPrice,  // Reset to current price
    low_24h: currentPrice,   // Reset to current price
  });
}
```

#### Cron Schedule
The function should be called every 24 hours at midnight UTC. You'll need to set up a cron job:

```sql
-- Run daily at 00:00 UTC
SELECT cron.schedule(
  'reset-24h-stats',
  '0 0 * * *',
  $$
  SELECT net.http_post(
    url:='https://stfifivvilqgthwfecdi.supabase.co/functions/v1/reset-24h-volume',
    headers:='{"Authorization": "Bearer YOUR_ANON_KEY"}'::jsonb,
    body:='{}'::jsonb
  );
  $$
);
```

---

## Technical Details

### Files to Modify

| File | Changes |
|------|---------|
| `src/pages/Trade.tsx` | Update `load24hStats` to use token columns, add position % calculation |
| `src/components/trading/HomePage.tsx` | Display position % from token data |
| `supabase/functions/reset-24h-volume/index.ts` | Add H/L reset to existing function |

### Database Function Update

The `atomic_match_order` function needs to be updated to include H/L tracking. This requires a migration.

---

## Data Flow Diagram

```text
┌─────────────────────────────────────────────────────────────────┐
│  Trade Execution                                                │
│    ↓                                                            │
│  atomic_match_order updates:                                    │
│    - current_price = new price                                  │
│    - high_24h = MAX(high_24h, new_price)                       │
│    - low_24h = MIN(low_24h, new_price)                         │
│    ↓                                                            │
│  Client receives token update via realtime subscription         │
│    ↓                                                            │
│  UI calculates: position% = (price - L) / (H - L) * 100        │
│    ↓                                                            │
│  Display: "+52%" with color based on position                   │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  Daily Reset (00:00 UTC)                                        │
│    ↓                                                            │
│  Cron triggers reset-24h-volume edge function                   │
│    ↓                                                            │
│  For each token:                                                │
│    - high_24h = current_price                                   │
│    - low_24h = current_price                                    │
│    - volume_24h = 0                                             │
│    - Recalculate price_change_24h                               │
└─────────────────────────────────────────────────────────────────┘
```

---

## Expected Outcome

1. **Real-time H/L tracking** - Every trade updates H/L atomically
2. **Position percentage** - Shows where price is in the 24h range
3. **Consistent data** - All users see same H/L from database
4. **Automatic reset** - H/L resets to current price every 24 hours
5. **Lower data usage** - No more client-side queries for H/L calculation

---

## Implementation Order

1. Add `high_24h` and `low_24h` columns to tokens table
2. Update `atomic_match_order` function to track H/L
3. Modify Trade.tsx to use token columns and calculate position %
4. Update `reset-24h-volume` edge function to reset H/L
5. Set up cron job for daily reset
