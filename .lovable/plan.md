

# Lottery Glitch Fixes - Complete Solution

## সমস্যা বিশ্লেষণ (Problem Analysis)

### 1. Duplicate Rounds সমস্যা (Critical)
Database-এ দেখা যাচ্ছে:
- Round #32 তিনটি row আছে (2টি finished, 1টি active)
- Round #31 দুইটি row আছে (দুটোই finished)
- সব rounds একই `end_time` এ তৈরি হয়েছে - race condition!

```text
Round 32: id=0022f3cb finished  pot=202  end=19:56:45.887
Round 32: id=fe0af52a active    pot=202  end=19:56:45.476  ← এটা show হচ্ছে
Round 32: id=8a678ea3 finished  pot=202  end=19:56:45.622
```

### 2. Pot Amount Carry-Over Bug
নতুন round-এ old pot ($202) carry হচ্ছে কারণ:
- Backend-এ "no tickets sold" path pot carry করে (correct for rollover)
- But multiple concurrent calls create multiple rounds with same pot

### 3. Frontend State Sync Issue
Realtime update-এ `loadLotteryData()` call করলেও:
- 300ms debounce delay আছে
- `currentRound` reference stale হয়ে যায়
- Round change হলে ticket counts reset হয় না immediately

---

## সমাধান (Solution)

### Fix 1: Backend - Atomic Round Creation with Locking

**File: `supabase/functions/lottery-draw/index.ts`**

```typescript
// Before creating new round, use SELECT FOR UPDATE or similar locking
// to prevent race conditions

// Step 0.5: Check if we JUST created a round (within 5 seconds) to prevent race
const fiveSecondsAgo = new Date(Date.now() - 5000).toISOString();
const { data: recentRound } = await supabaseClient
  .from('lottery_rounds')
  .select('id, round_number')
  .eq('status', 'active')
  .gte('end_time', new Date().toISOString())
  .gte('created_at', fiveSecondsAgo)
  .limit(1)
  .maybeSingle();

if (recentRound) {
  console.log('Round already created recently, skipping');
  return new Response(JSON.stringify({
    success: true,
    message: 'Round already exists',
    round: recentRound.round_number
  }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
```

Also add unique constraint check before INSERT:

```typescript
// When creating new round, use UPSERT or conditional insert
const { error: insertError } = await supabaseClient
  .from('lottery_rounds')
  .insert({
    round_number: activeRound.round_number + 1,
    pot_amount: 0,
    // ...other fields
  })
  .select()
  .single();

// If duplicate round_number error, just return existing
if (insertError?.code === '23505') { // unique_violation
  console.log('Round already created by another process');
  await supabaseClient.from('lottery_rounds')
    .update({ status: 'active' })
    .eq('round_number', activeRound.round_number + 1)
    .eq('status', 'finished');
}
```

### Fix 2: Backend - Better Stale Round Cleanup

```typescript
// Enhanced cleanup at the start of lottery-draw
const cleanup = async () => {
  // 1. Close ALL duplicate rounds, keep only ONE active
  const { data: allActive } = await supabaseClient
    .from('lottery_rounds')
    .select('id, round_number, created_at')
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (allActive && allActive.length > 1) {
    console.log(`Found ${allActive.length} active rounds, keeping newest only`);
    // Keep only the first (newest) one
    const toFinish = allActive.slice(1).map(r => r.id);
    await supabaseClient
      .from('lottery_rounds')
      .update({ status: 'finished' })
      .in('id', toFinish);
  }

  // 2. Close any round that ended > 10 minutes ago
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  await supabaseClient
    .from('lottery_rounds')
    .update({ status: 'finished' })
    .eq('status', 'active')
    .lt('end_time', tenMinutesAgo);
};
```

### Fix 3: Frontend - Force State Reset on Round Change

**File: `src/components/trading/EarnPage.tsx`**

```typescript
// In loadLotteryData callback
const loadLotteryData = useCallback(async () => {
  const { data: round } = await supabase
    .from('lottery_rounds')
    .select('*')
    .eq('status', 'active')
    .order('round_number', { ascending: false })
    .limit(1)
    .maybeSingle();
  
  if (round) {
    // CRITICAL: Compare round IDs, not just update
    setCurrentRound(prevRound => {
      // If round ID changed, reset ALL ticket state immediately
      if (prevRound?.id !== round.id) {
        console.log('[Lottery] New round detected, resetting state');
        setTotalTickets(0);
        setUserTickets(0);
        setTicketHolders([]);
      }
      return round as LotteryRound;
    });
    
    // ... rest of loading logic
  }
}, []);
```

### Fix 4: Frontend - Immediate Refetch After Round Change

```typescript
// In realtime subscription handler
.on('postgres_changes', { event: '*', schema: 'public', table: 'lottery_rounds' }, (payload) => {
  // If it's an INSERT (new round) or UPDATE (status change), refetch IMMEDIATELY
  if (payload.eventType === 'INSERT' || 
      (payload.eventType === 'UPDATE' && payload.new?.status === 'active')) {
    // Skip debounce for round changes - they're critical
    loadLotteryData();
  } else {
    debouncedLotteryLoad();
  }
  if (userId) checkUnclaimedPrize(userId);
})
```

### Fix 5: Database - Add Unique Constraint (Optional but Recommended)

```sql
-- Prevent duplicate round numbers for active rounds
CREATE UNIQUE INDEX IF NOT EXISTS lottery_rounds_active_round_unique 
ON lottery_rounds (round_number) 
WHERE status = 'active';
```

---

## UI Changes Summary

| Issue | Current Behavior | After Fix |
|-------|-----------------|-----------|
| New round starts | Old pot still shows ($202) | Pot resets to $0 immediately |
| Ticket counts | Stale data from old round | Reset to 0 on round change |
| Multiple active rounds | Can exist in DB | Only 1 allowed, others auto-closed |
| Round creation | Race condition creates duplicates | Atomic with duplicate check |

---

## Technical Implementation

### Files to Modify:

1. **`supabase/functions/lottery-draw/index.ts`**
   - Add race condition prevention
   - Better stale round cleanup
   - Atomic round creation

2. **`src/components/trading/EarnPage.tsx`**
   - Force state reset when round ID changes
   - Skip debounce for round change events
   - Compare round IDs instead of just updating

### Database Cleanup Query (One-time):

```sql
-- Clean up existing duplicate rounds
WITH ranked_rounds AS (
  SELECT id, round_number, status, 
         ROW_NUMBER() OVER (PARTITION BY round_number ORDER BY created_at DESC) as rn
  FROM lottery_rounds
  WHERE status = 'active'
)
UPDATE lottery_rounds 
SET status = 'finished'
WHERE id IN (SELECT id FROM ranked_rounds WHERE rn > 1);
```

