
# Lottery Ticket Optimization: একটি Row Per User Per Round

## সমস্যা চিহ্নিত

### বর্তমান সমস্যা:

| সমস্যা | বর্তমান অবস্থা | প্রভাব |
|--------|---------------|--------|
| **Row Explosion** | 1000 ticket = 1000 rows | Database bloated |
| **Realtime Overhead** | প্রতি ticket এ INSERT event | Server load বেশি |
| **Query Performance** | সব tickets fetch করে client-side aggregate | Slow & wasteful |
| **Scalability** | 10K users × 100 tickets = 1M rows/round | Not sustainable |

### ডাটাবেস থেকে প্রমাণ:
```
lottery_tickets table: 101 rows for 101 tickets (same user)
SELECT COUNT(*) → 101 (should be 1 row!)
```

---

## সমাধান: Aggregated Ticket Entries

### নতুন Database Schema

বর্তমান `lottery_tickets` table পরিবর্তন করে নতুন `lottery_entries` table তৈরি করব:

```text
lottery_entries (নতুন)
┌────────────────────────────────────────────────────────┐
│ id: uuid (PK)                                          │
│ round_id: uuid (FK → lottery_rounds)                   │
│ user_id: uuid (FK → profiles)                          │
│ ticket_count: integer (1 থেকে শুরু, increment হবে)     │
│ total_paid: numeric (মোট খরচ)                          │
│ created_at: timestamp                                  │
│ updated_at: timestamp                                  │
│ UNIQUE(round_id, user_id) ← একই user+round = একটি row │
└────────────────────────────────────────────────────────┘
```

### Data Flow (নতুন):

```text
User buys 5 tickets (first time):
  → INSERT lottery_entries (ticket_count: 5)

User buys 50 more tickets:
  → UPDATE lottery_entries SET ticket_count = ticket_count + 50
  → Result: 1 row with ticket_count: 55

User buys 100 more:
  → UPDATE lottery_entries SET ticket_count = ticket_count + 100
  → Result: 1 row with ticket_count: 155 ✓
```

---

## Implementation Plan

### Phase 1: Database Migration

```sql
-- নতুন aggregated table তৈরি
CREATE TABLE public.lottery_entries (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  round_id uuid REFERENCES public.lottery_rounds(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  ticket_count integer NOT NULL DEFAULT 1,
  total_paid numeric NOT NULL DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  UNIQUE(round_id, user_id)
);

-- RLS policies
ALTER TABLE public.lottery_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all entries" 
  ON public.lottery_entries FOR SELECT USING (true);

CREATE POLICY "Users can insert their own entries" 
  ON public.lottery_entries FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own entries" 
  ON public.lottery_entries FOR UPDATE 
  USING (auth.uid() = user_id);

-- Realtime enable
ALTER PUBLICATION supabase_realtime ADD TABLE public.lottery_entries;

-- Index for fast lookups
CREATE INDEX idx_lottery_entries_round ON public.lottery_entries(round_id);
CREATE INDEX idx_lottery_entries_user ON public.lottery_entries(user_id);
```

### Phase 2: Frontend Changes (EarnPage.tsx)

#### 2.1 - Update handleBuyTickets function:

```typescript
// বর্তমান (Line 1195-1203) - 1000 tickets = 1000 INSERTs ❌
const ticketsToInsert = Array.from({length: ticketAmount}, (_, i) => ({...}));
await supabase.from('lottery_tickets').insert(ticketsToInsert);

// নতুন - UPSERT with ON CONFLICT ✓
await supabase
  .from('lottery_entries')
  .upsert({
    round_id: currentRound.id,
    user_id: session.user.id,
    ticket_count: ticketAmount,
    total_paid: totalCost,
  }, {
    onConflict: 'round_id,user_id',
    // Increment existing values
  })
  .select();

// অথবা direct SQL call with increment:
await supabase.rpc('buy_lottery_tickets', {
  p_round_id: currentRound.id,
  p_user_id: session.user.id,
  p_ticket_count: ticketAmount,
  p_amount_paid: totalCost
});
```

#### 2.2 - Create RPC function for atomic upsert:

```sql
CREATE OR REPLACE FUNCTION buy_lottery_tickets(
  p_round_id uuid,
  p_user_id uuid,
  p_ticket_count integer,
  p_amount_paid numeric
) RETURNS json AS $$
DECLARE
  v_result json;
BEGIN
  -- Upsert entry (insert or increment)
  INSERT INTO lottery_entries (round_id, user_id, ticket_count, total_paid, updated_at)
  VALUES (p_round_id, p_user_id, p_ticket_count, p_amount_paid, now())
  ON CONFLICT (round_id, user_id) DO UPDATE
  SET 
    ticket_count = lottery_entries.ticket_count + p_ticket_count,
    total_paid = lottery_entries.total_paid + p_amount_paid,
    updated_at = now()
  RETURNING json_build_object(
    'ticket_count', ticket_count,
    'total_paid', total_paid
  ) INTO v_result;
  
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

#### 2.3 - Update loadLotteryData function:

```typescript
// বর্তমান (Line 320-337) - সব tickets fetch করে aggregate ❌
const { data: ticketData } = await supabase
  .from('lottery_tickets')
  .select('user_id, ticket_number')
  .eq('round_id', round.id);

// নতুন - Direct aggregated data ✓
const { data: entries } = await supabase
  .from('lottery_entries')
  .select('user_id, ticket_count')
  .eq('round_id', round.id);

if (entries) {
  const holders: TicketHolder[] = entries
    .map(e => ({ user_id: e.user_id, ticket_count: e.ticket_count }))
    .sort((a, b) => b.ticket_count - a.ticket_count);
  
  setTicketHolders(holders);
  setTotalTickets(entries.reduce((sum, e) => sum + e.ticket_count, 0));
  
  const userEntry = entries.find(e => e.user_id === session?.user?.id);
  setUserTickets(userEntry?.ticket_count || 0);
}
```

### Phase 3: Update lottery-draw Edge Function

```typescript
// বর্তমান (lottery-draw/index.ts Line 310-325)
const { data: tickets } = await supabaseClient
  .from('lottery_tickets')
  .select('user_id, id')
  .eq('round_id', activeRound.id);

// নতুন - Direct from aggregated entries
const { data: entries } = await supabaseClient
  .from('lottery_entries')
  .select('user_id, ticket_count')
  .eq('round_id', activeRound.id);

// Build userTicketCounts from entries directly
const userTicketCounts: Record<string, { count: number; tickets: string[] }> = {};
entries?.forEach(entry => {
  userTicketCounts[entry.user_id] = { 
    count: entry.ticket_count, 
    tickets: [] // Not needed anymore
  };
});

// Cleanup - delete entries instead of tickets
await supabaseClient
  .from('lottery_entries')
  .delete()
  .eq('round_id', activeRound.id);
```

### Phase 4: Realtime Optimization

```typescript
// বর্তমান (Line 446-455)
.on('postgres_changes', { event: '*', schema: 'public', table: 'lottery_tickets' }, debouncedLotteryLoad)

// নতুন - lottery_entries table
.on('postgres_changes', { 
  event: '*', 
  schema: 'public', 
  table: 'lottery_entries' 
}, (payload) => {
  // Direct update from payload - no refetch needed!
  if (payload.new?.round_id === currentRound?.id) {
    // Update local state directly
    setTicketHolders(prev => {
      const updated = [...prev];
      const idx = updated.findIndex(h => h.user_id === payload.new.user_id);
      if (idx >= 0) {
        updated[idx].ticket_count = payload.new.ticket_count;
      } else {
        updated.push({ 
          user_id: payload.new.user_id, 
          ticket_count: payload.new.ticket_count 
        });
      }
      return updated.sort((a, b) => b.ticket_count - a.ticket_count);
    });
    
    // Recalculate totals from local state
    setTotalTickets(prev => {
      const diff = payload.new.ticket_count - (payload.old?.ticket_count || 0);
      return prev + diff;
    });
  }
})
```

---

## Migration Strategy

### Step 1: Create New Table + Function (Database Migration)
### Step 2: Update Frontend Code (EarnPage.tsx)
### Step 3: Update Edge Function (lottery-draw/index.ts)
### Step 4: Data Migration (Optional - if keeping old data)

```sql
-- Migrate existing lottery_tickets to lottery_entries
INSERT INTO lottery_entries (round_id, user_id, ticket_count, total_paid)
SELECT 
  round_id, 
  user_id, 
  COUNT(*) as ticket_count,
  COUNT(*) * 2 as total_paid -- assuming $2 per ticket
FROM lottery_tickets
GROUP BY round_id, user_id
ON CONFLICT (round_id, user_id) DO NOTHING;
```

### Step 5: Drop Old Table (After verification)

```sql
DROP TABLE IF EXISTS lottery_tickets;
```

---

## Expected Results

| Metric | আগে | পরে |
|--------|-----|------|
| **Rows per 1000 tickets** | 1000 | 1 |
| **Realtime events** | 1000 INSERTs | 1 INSERT + UPDATEs |
| **Query time** | Fetch all → aggregate | Direct read |
| **Database size** | 100KB+ per round | <1KB per round |
| **Client CPU** | High (aggregation) | Minimal |

---

## Files to Modify

| File | পরিবর্তন |
|------|---------|
| **Database** | Create `lottery_entries` table, RPC function, RLS policies |
| `src/components/trading/EarnPage.tsx` | Update `handleBuyTickets`, `loadLotteryData`, realtime subscription |
| `supabase/functions/lottery-draw/index.ts` | Read from `lottery_entries`, cleanup entries |

---

## Technical Summary

### মূল সমস্যা:
প্রতিটি ticket এর জন্য আলাদা row create হচ্ছে যার ফলে:
- 1000 tickets = 1000 database rows
- 1000 realtime INSERT events
- Client-side aggregation প্রয়োজন

### সমাধান:
- নতুন `lottery_entries` table যেখানে `(round_id, user_id)` UNIQUE
- UPSERT pattern: প্রথমবার INSERT, পরে UPDATE with increment
- Realtime payload থেকে direct state update
- Zero client-side aggregation
