

# Investment Queue Mining System - FIFO MLM Design

## System Overview

এটি একটি Queue-based Investment System যেখানে:
- User invest করবে (যেকোনো amount বা packages)
- Investment করার পর সে queue তে যোগ হবে
- পরবর্তী investors এর টাকা থেকে তার payout হবে (FIFO - First In, First Out)
- Hash rate visual metric হিসেবে দেখাবে investment size অনুযায়ী

```text
Investment Flow:
================

User A invests $100 → Queue Position #1
        ↓
User B invests $50 → Queue Position #2
        ↓
[New Money Comes In]
        ↓
User C invests $150 → Pool gets $150
        ↓
$100 goes to User A (150% = $150 payout)
$50 goes to User B (partial, awaiting more)
        ↓
User D invests $80 → Pool gets $80
        ↓
$30 completes User B (150% = $75 payout)
$50 starts User C's payout...
```

---

## Investment Plans (Psychological Pricing)

| Package | Amount | Target Return | Visual Hash Rate | Psychology |
|---------|--------|---------------|------------------|------------|
| Micro | $1+ (custom) | 150% | 100 H/s per $ | "Test the system" |
| Starter | $10 | 150% ($15) | 1,000 H/s | "Low risk entry" |
| Basic | $50 | 150% ($75) | 5,000 H/s | "Popular choice" |
| Growth | $100 | 150% ($150) | 12,000 H/s | **MOST POPULAR** |
| Premium | $300 | 160% ($480) | 40,000 H/s | "Faster returns" |
| Elite | $1,000 | 170% ($1,700) | 150,000 H/s | "VIP Priority" |

**Unique Features:**
- Higher investment = Higher multiplier (150% → 170%)
- Queue priority for bigger investors (optional premium feature)
- Real-time queue position tracking
- Estimated time to payout based on investment velocity

---

## Database Schema

### New Table: `investment_queue`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid | Primary key |
| user_id | uuid | Investor |
| amount | numeric | Investment amount |
| target_payout | numeric | Expected return (150-170%) |
| hash_rate | numeric | Visual hash rate |
| queue_position | integer | Position in payout queue |
| amount_paid | numeric | How much paid so far |
| status | text | 'pending', 'partial', 'completed' |
| created_at | timestamp | Investment time |
| completed_at | timestamp | When fully paid |

### New Table: `investment_pool`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid | Single row ID |
| total_invested | numeric | All-time investments |
| total_paid_out | numeric | All-time payouts |
| pool_balance | numeric | Available for payouts |
| active_queue_count | integer | Pending payouts |
| global_hash_rate | numeric | Sum of all hash rates |
| last_payout_at | timestamp | Last payout time |

### New Table: `investment_payouts`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid | Primary key |
| investment_id | uuid | Which investment |
| amount | numeric | Payout amount |
| from_investment_id | uuid | Which new investment funded this |
| created_at | timestamp | Payout time |

---

## UI/UX Design

### Tab Structure: 4 Tabs

**1. Dashboard (My Investments)**
- Active investments with queue position
- Total invested / Total earned
- Payout progress bar
- Withdraw available earnings

**2. Invest Tab**
- Custom amount slider ($1 - $10,000)
- Package cards with psychological elements
- Live ROI calculator
- Queue position preview

**3. Queue Live View**
- Real-time queue visualization
- Recent payouts feed
- Estimated time to payout

**4. Stats**
- Global pool metrics
- Total investors
- Average payout time
- Live hash rate counter

### Dashboard Layout

```text
+------------------------------------------------+
|  [<] Cloud Mining                    [$1,234]  |
+------------------------------------------------+
|  [ Invest ]  [ My Queue ]  [ Live ]  [ Stats ] |
+------------------------------------------------+
|                                                 |
|  ┌─────────────────────────────────────────┐   |
|  │  🎯 YOUR ACTIVE INVESTMENT              │   |
|  │                                          │   |
|  │  Invested: $100      Target: $150       │   |
|  │  ████████████░░░░░░ 67% ($100.50 paid)  │   |
|  │                                          │   |
|  │  Queue Position: #12 of 45              │   |
|  │  Est. Time: ~2 hours                     │   |
|  │                                          │   |
|  │  [Withdraw $100.50]                      │   |
|  └─────────────────────────────────────────┘   |
|                                                 |
|  ┌─────────────────────────────────────────┐   |
|  │  📊 GLOBAL STATS                         │   |
|  │                                          │   |
|  │  Total Pool: $45,000   Paid: $32,000    │   |
|  │  Active Queue: 145     Hash: 2.5M H/s   │   |
|  │                                          │   |
|  │  Last Payout: 3 seconds ago             │   |
|  └─────────────────────────────────────────┘   |
|                                                 |
|  ┌─────────────────────────────────────────┐   |
|  │  💸 RECENT PAYOUTS (Live)               │   |
|  │                                          │   |
|  │  🟢 alex*** received $75.00    2s ago   │   |
|  │  🟢 john*** received $150.00   15s ago  │   |
|  │  🟢 moon*** received $25.00    34s ago  │   |
|  └─────────────────────────────────────────┘   |
+------------------------------------------------+
```

### Investment Selection UI

```text
+------------------------------------------------+
|           Choose Investment Amount              |
+------------------------------------------------+
|                                                 |
|  ┌──────────────────────────────────────────┐  |
|  │  Custom Amount                           │  |
|  │                                          │  |
|  │  $[====●====================] $500      │  |
|  │         ↑ Slide to invest                │  |
|  │                                          │  |
|  │  📈 Return: $750 (150%)                  │  |
|  │  ⚡ Hash Rate: 50,000 H/s                │  |
|  │  📍 Est. Queue Position: #46             │  |
|  │                                          │  |
|  │  [     INVEST $500     ]                │  |
|  └──────────────────────────────────────────┘  |
|                                                 |
|  ────── OR CHOOSE A PACKAGE ──────             |
|                                                 |
|  ┌────────┐ ┌────────┐ ┌────────┐             |
|  │ $10    │ │ $50    │ │ $100   │             |
|  │ 150%   │ │ 150%   │ │ 150%   │             |
|  │ 1K H/s │ │ 5K H/s │ │ 12K H/s│             |
|  └────────┘ └────────┘ └────────┘             |
|                                                 |
|  ┌──────────────────────────────────────────┐  |
|  │  ⭐ PREMIUM $300                         │  |
|  │  160% Return = $480                      │  |
|  │  40,000 H/s | Priority Queue             │  |
|  │  [     INVEST     ]                     │  |
|  └──────────────────────────────────────────┘  |
|                                                 |
|  ┌──────────────────────────────────────────┐  |
|  │  👑 ELITE $1,000                  VIP    │  |
|  │  170% Return = $1,700                    │  |
|  │  150,000 H/s | Priority Queue | VIP      │  |
|  │  [     INVEST     ]                     │  |
|  └──────────────────────────────────────────┘  |
+------------------------------------------------+
```

### Psychological Elements

**Scarcity & Urgency:**
- "Only 12 spots ahead of you!"
- "Last 5 payouts completed in under 10 minutes"
- Real-time queue movement animation

**Social Proof:**
- Live payout feed (names anonymized)
- "1,247 investors paid today"
- "Average payout time: 4.2 hours"

**Visual Feedback:**
- Hash rate mining animation
- Progress bar filling in real-time
- Confetti on payout completion
- Queue position countdown

---

## Implementation Steps

### Phase 1: Database Setup
1. Create `investment_queue` table
2. Create `investment_pool` table  
3. Create `investment_payouts` table
4. Add RLS policies for user access
5. Initialize pool with starting values
6. Enable realtime for live updates

### Phase 2: Investment Processing Logic
1. Investment creation function
   - Deduct user balance
   - Calculate target payout (150-170%)
   - Add to queue with position
   - Update pool stats
2. Payout distribution function
   - When new investment comes in
   - Distribute to front of queue (FIFO)
   - Update queue positions
   - Record payout transactions

### Phase 3: Complete UI Rewrite
1. Remove all old mining logic (token mining, upgrades, hash packages)
2. Build new 4-tab layout:
   - **Invest**: Custom slider + packages
   - **My Queue**: Active investments, progress, withdraw
   - **Live**: Real-time queue and payout feed
   - **Stats**: Global metrics
3. Add psychological UI elements
4. Real-time subscriptions for queue/payouts

### Phase 4: Polish & Animations
1. Hash rate mining animation
2. Queue position updates
3. Payout celebration effects
4. Number counters animation
5. Mobile-optimized touch interactions

---

## Technical Notes

**Files to Modify:**
- `src/components/trading/MiningPage.tsx` - Complete rewrite (~800-1000 lines)
- Database migration for new tables

**Files to Delete/Deprecate:**
- `mineable_tokens` table usage (old system)
- `mining_upgrades` table usage (old system)
- `mining_sessions` table (will be replaced)
- Token-based mining logic

**Key Features:**
- FIFO queue ensures fair payout order
- Real-time updates via Supabase subscriptions
- All processing happens client-side (no edge functions needed)
- Pool balance validation prevents over-payouts
- Queue position calculation on investment

**Payout Logic:**
```text
When User X invests $100:
1. Add $100 to pool_balance
2. While pool_balance > 0 AND queue has pending investments:
   a. Get first pending investment in queue
   b. Calculate remaining payout needed
   c. Pay min(pool_balance, remaining)
   d. Update investment.amount_paid
   e. If fully paid, mark 'completed', remove from active queue
   f. Record payout transaction
3. Update global stats
```

---

## Unique Selling Points

1. **Transparent Queue** - Users see exactly where they are in line
2. **Real-time Updates** - Watch money flow live
3. **Guaranteed Returns** - 150-170% when queue completes
4. **No Time Lock** - Withdraw partial earnings anytime
5. **Hash Rate Gamification** - Visual mining experience
6. **Priority Tiers** - Higher investment = better position

