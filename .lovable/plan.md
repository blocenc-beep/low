

# Professional Banking Ecosystem: "Savings Sanctuary" & "Credit Line"

## Overview

তোমার জন্য একটি **Real Bank-style** Banking Ecosystem তৈরি করব যেখানে:
- **Savings Sanctuary**: Trust-blue ও Growth-green থিম, Security Badge, Growth Calculator, Earnings Chart
- **Credit Line**: Dark sleek interface, Credit Score Meter, Collateral (জামানত) Slider, LTV 75%
- **Auto-Liquidation**: Deadline মিস করলে জামানত automatically pool এ চলে যাবে
- **GlobalLiquidityPool**: Internal system (Users দেখবে না)

---

## System Architecture

```text
┌─────────────────────────────────────────────────────────────────┐
│                    GLOBAL LIQUIDITY POOL                        │
│                     (Internal - Hidden)                          │
├─────────────────────────────────────────────────────────────────┤
│  Total Deposits: $8,439.63  |  Total Loans: $6,961.70           │
│  Available: $1,477.93  |  Reserve: 17.5%                        │
└─────────────────────────────────────────────────────────────────┘
              ↓                                    ↓
┌─────────────────────────────┐  ┌────────────────────────────────┐
│   💎 SAVINGS SANCTUARY      │  │   🏦 CREDIT LINE                │
│   (Trust-Blue + Green)       │  │   (Dark Sleek Theme)           │
├─────────────────────────────┤  ├────────────────────────────────┤
│  • Deposit → Pool           │  │  • Lock Collateral (জামানত)    │
│  • 5-8% Dynamic APY         │  │  • Get 75% LTV Loan            │
│  • Growth Calculator        │  │  • Credit Score Meter          │
│  • Earnings Chart           │  │  • Collateral Slider           │
│  • Early Withdraw (-2%)     │  │  • Auto-Liquidation on Default │
└─────────────────────────────┘  └────────────────────────────────┘
```

---

## Collateral (জামানত) System - How It Works

```text
┌────────────────────────────────────────────────────────────────┐
│              COLLATERAL LOAN FLOW                               │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  User locks $1,000 as Collateral (Jamanot)                     │
│              ↓                                                  │
│  LTV Ratio: 75%                                                 │
│              ↓                                                  │
│  Available Loan: $750 (75% of $1,000)                          │
│              ↓                                                  │
│  Loan + 12% Interest = Total Repayment                         │
│              ↓                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ SCENARIO 1: User pays back before deadline                │  │
│  │ → Collateral unlocked, returned to user                   │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ SCENARIO 2: User misses deadline (DEFAULT)                │  │
│  │ → Collateral LIQUIDATED                                   │  │
│  │ → $1,000 goes to GlobalLiquidityPool                      │  │
│  │ → User loses collateral                                   │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
```

---

## Database Changes

### New Columns for `loans` table:

| Column | Type | Description |
|--------|------|-------------|
| `collateral_amount` | numeric | Locked জামানত amount |
| `collateral_status` | text | 'locked' / 'released' / 'liquidated' |
| `amount_repaid` | numeric | How much user has repaid |

### New Table: `collateral_locks`

| Column | Type | Description |
|--------|------|-------------|
| id | uuid | Primary key |
| user_id | uuid | Who locked it |
| loan_id | uuid | Associated loan |
| amount | numeric | Collateral amount |
| status | text | 'locked' / 'released' / 'liquidated' |
| locked_at | timestamptz | When locked |
| release_date | timestamptz | When can be released |

---

## UI Design: Savings Sanctuary

```text
┌──────────────────────────────────────────────────────────────┐
│  [←]  Savings Sanctuary            💎 Secured Funds          │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ╔════════════════════════════════════════════════════════╗  │
│  ║  🛡️ SECURITY BADGE                                     ║  │
│  ║  ┌──────────────────────────────────────────────────┐  ║  │
│  ║  │  🔒 Your Funds Are Protected                     │  ║  │
│  ║  │  100% Principal Guaranteed                       │  ║  │
│  ║  └──────────────────────────────────────────────────┘  ║  │
│  ╚════════════════════════════════════════════════════════╝  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  YOUR SAVINGS BALANCE                                  │  │
│  │        $5,000.00                                       │  │
│  │  Total Earned: +$245.50 ↑                              │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  📊 GROWTH CALCULATOR                                  │  │
│  │  ─────────────────────────────────────────────────────  │  │
│  │  Deposit: [$________1000________] [MAX]               │  │
│  │                                                        │  │
│  │  Duration:  ○ 7 Days (5%)                              │  │
│  │             ● 30 Days (6%)                             │  │
│  │             ○ 90 Days (8%)                             │  │
│  │                                                        │  │
│  │  ┌──────────────────────────────────────────────────┐ │  │
│  │  │  💰 Projected Earnings                           │ │  │
│  │  │                                                  │ │  │
│  │  │  Principal:     $1,000.00                        │ │  │
│  │  │  Interest:      +$49.32                          │ │  │
│  │  │  ──────────────────────────                      │ │  │
│  │  │  Final Amount:  $1,049.32                        │ │  │
│  │  │  Maturity:      Mar 1, 2026                      │ │  │
│  │  └──────────────────────────────────────────────────┘ │  │
│  │                                                        │  │
│  │  [         💚 DEPOSIT & EARN         ]                 │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  📈 EARNINGS CHART                                     │  │
│  │  ┌──────────────────────────────────────────────────┐ │  │
│  │  │     ╭───────────────────────╮                    │ │  │
│  │  │  ╭──╯                        ╲                   │ │  │
│  │  │ ╱                             ╲                  │ │  │
│  │  │╱                               ╲___              │ │  │
│  │  │  Jan    Feb    Mar    Apr    May                 │ │  │
│  │  └──────────────────────────────────────────────────┘ │  │
│  │  Total Earnings: $245.50  |  APY: 5.8% avg            │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  💼 ACTIVE DEPOSITS (2)                                │  │
│  ├────────────────────────────────────────────────────────┤  │
│  │  $3,000 @ 6%  │  Ends: Apr 30  │  +$45.00             │  │
│  │  [Withdraw Early -2%]                                  │  │
│  ├────────────────────────────────────────────────────────┤  │
│  │  $2,000 @ 8%  │  Ends: Jun 15  │  +$80.00             │  │
│  │  [Withdraw Early -2%]                                  │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## UI Design: Credit Line

```text
┌──────────────────────────────────────────────────────────────┐
│  [←]  Credit Line                   🏦 Instant Liquidity     │
├──────────────────────────────────────────────────────────────┤
│  (Dark Sleek Background - #0a0a0f)                           │
│                                                              │
│  ╔════════════════════════════════════════════════════════╗  │
│  ║  🎯 YOUR CREDIT SCORE                                   ║  │
│  ║  ┌──────────────────────────────────────────────────┐  ║  │
│  ║  │              ╭─────────╮                         │  ║  │
│  ║  │         ╭────╯   750   ╰────╮                    │  ║  │
│  ║  │    ╭────╯     EXCELLENT     ╰────╮               │  ║  │
│  ║  │  ══╧════════════════════════════╧══              │  ║  │
│  ║  │  300        500        700        850            │  ║  │
│  ║  │  Poor       Fair       Good       Excellent      │  ║  │
│  ║  └──────────────────────────────────────────────────┘  ║  │
│  ║  Lower rates • Higher limits • Faster approval        ║  │
│  ╚════════════════════════════════════════════════════════╝  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  🔐 COLLATERAL (জামানত) LOCK                           │  │
│  │  ─────────────────────────────────────────────────────  │  │
│  │  Your Available Balance: $12,500                       │  │
│  │                                                        │  │
│  │  Lock Amount:                                          │  │
│  │  ├─────────────────────●─────────────────────────┤     │  │
│  │  $0                  $5,000                  $12,500   │  │
│  │                                                        │  │
│  │  ┌──────────────────────────────────────────────────┐ │  │
│  │  │  Collateral Locked:     $5,000.00                │ │  │
│  │  │  LTV Ratio:             75%                      │ │  │
│  │  │  ──────────────────────────────────              │ │  │
│  │  │  Available Loan:        $3,750.00                │ │  │
│  │  └──────────────────────────────────────────────────┘ │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  💳 BORROW AMOUNT                                      │  │
│  │  ─────────────────────────────────────────────────────  │  │
│  │  [$________3000________] [MAX $3,750]                  │  │
│  │                                                        │  │
│  │  Repayment Period:                                     │  │
│  │  [7 Days]  [30 Days ✓]  [90 Days]                      │  │
│  │                                                        │  │
│  │  ┌──────────────────────────────────────────────────┐ │  │
│  │  │  📋 LOAN SUMMARY                                 │ │  │
│  │  │                                                  │ │  │
│  │  │  Loan Amount:        $3,000.00                   │ │  │
│  │  │  Interest (12% APR): +$29.59                     │ │  │
│  │  │  ──────────────────────────────                  │ │  │
│  │  │  Total Repayment:    $3,029.59                   │ │  │
│  │  │  Due Date:           Mar 1, 2026                 │ │  │
│  │  │                                                  │ │  │
│  │  │  ⚠️ Collateral will be LIQUIDATED if not paid   │ │  │
│  │  └──────────────────────────────────────────────────┘ │  │
│  │                                                        │  │
│  │  [         🔵 BORROW NOW         ]                     │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  ⚡ ACTIVE LOANS (1)                                   │  │
│  ├────────────────────────────────────────────────────────┤  │
│  │  $2,000 @ 12%  │  Due: Mar 15                          │  │
│  │  Collateral: $2,667 🔒                                 │  │
│  │  Total Repay: $2,050                                   │  │
│  │  [Repay Full]  [Repay Partial]                         │  │
│  ├────────────────────────────────────────────────────────┤  │
│  │  ⏱️ Time Left: 14 days 5 hours                         │  │
│  │  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░ 55%                 │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## Key Features Implementation

### 1. Dynamic APY (5-8%)

| Pool Health | Savings APY | Reason |
|-------------|-------------|--------|
| > 40% liquidity | 5% | Normal rate |
| 20-40% liquidity | 6% | Encourage deposits |
| 10-20% liquidity | 7% | Urgent need |
| < 10% liquidity | 8% | Critical |

### 2. Credit Score System

| Factor | Weight | Description |
|--------|--------|-------------|
| Repayment History | 35% | On-time payments |
| Savings Balance | 25% | Total saved |
| Trading Volume | 20% | Activity level |
| Account Age | 10% | Time on platform |
| Loan Utilization | 10% | % of credit used |

### 3. Collateral Slider

- Interactive slider to select collateral amount
- Real-time LTV calculation (75%)
- Visual feedback showing available loan amount

### 4. Auto-Liquidation

Edge function that runs every hour:
1. Check all loans past repayment_date
2. If status = 'active' and past due
3. Liquidate collateral → add to pool
4. Update loan status → 'defaulted'
5. Update collateral status → 'liquidated'

---

## Database Migration

```sql
-- Add collateral columns to loans table
ALTER TABLE loans ADD COLUMN IF NOT EXISTS collateral_amount numeric DEFAULT 0;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS collateral_status text DEFAULT 'none';
ALTER TABLE loans ADD COLUMN IF NOT EXISTS amount_repaid numeric DEFAULT 0;

-- Create collateral locks table
CREATE TABLE IF NOT EXISTS collateral_locks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  loan_id uuid REFERENCES loans(id),
  amount numeric NOT NULL,
  status text DEFAULT 'locked', -- locked, released, liquidated
  locked_at timestamptz DEFAULT now(),
  release_date timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE collateral_locks ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view own collateral" ON collateral_locks 
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can lock collateral" ON collateral_locks 
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "System can update collateral" ON collateral_locks 
  FOR UPDATE USING (true);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE collateral_locks;
```

---

## Component Structure

```text
BankingDashboard/
├── Header (Back button, Title, Wallet balance)
├── TabNavigation (Smooth transition between tabs)
│
├── SavingsSanctuary/
│   ├── SecurityBadge (Shield icon, guarantee text)
│   ├── BalanceCard (Current savings, total earned)
│   ├── GrowthCalculator (Amount input, duration, projections)
│   ├── EarningsChart (Visual line chart of earnings)
│   └── ActiveDeposits (List with early withdraw option)
│
└── CreditLine/
    ├── CreditScoreMeter (Animated gauge 300-850)
    ├── CollateralLocker (Slider for collateral amount)
    ├── LoanCalculator (LTV display, loan amount input)
    ├── LoanSummary (Interest, total, due date, warning)
    └── ActiveLoans (With repay buttons, countdown timer)
```

---

## Visual Design System

### Savings Sanctuary Colors:
- Primary: `#3B82F6` (Trust Blue)
- Accent: `#10B981` (Growth Green)
- Background: `from-blue-500/10 via-emerald-500/5 to-transparent`
- Cards: Glassmorphic with `backdrop-blur-xl`

### Credit Line Colors:
- Background: `#0a0a0f` (Dark Sleek)
- Primary: `#6366F1` (Indigo)
- Accent: `#F59E0B` (Warning Amber)
- Cards: Dark glass with subtle blue glow

### Icons (Lucide-react):
- Savings: `Shield`, `PiggyBank`, `TrendingUp`, `Lock`
- Credit: `Building2`, `CreditCard`, `Gauge`, `AlertTriangle`

---

## Files to Create/Modify

| File | Action | Description |
|------|--------|-------------|
| `src/components/trading/BankingDashboard.tsx` | **Rewrite** | Complete new design |
| `src/components/banking/SavingsSanctuary.tsx` | **Create** | Savings tab component |
| `src/components/banking/CreditLine.tsx` | **Create** | Loan tab component |
| `src/components/banking/CreditScoreMeter.tsx` | **Create** | Animated gauge |
| `src/components/banking/GrowthCalculator.tsx` | **Create** | Savings calculator |
| `src/components/banking/CollateralSlider.tsx` | **Create** | LTV slider |
| `supabase/functions/auto-liquidation/index.ts` | **Create** | Cron job for defaults |
| Database Migration | **Run** | Add collateral tables |

---

## What's New (তোমার জন্য Summary)

| Feature | Status | Description |
|---------|--------|-------------|
| ✅ Collateral (জামানত) System | New | Lock dollars to get loan |
| ✅ 75% LTV Ratio | New | Get 75% of locked amount |
| ✅ Auto-Liquidation | New | Default = lose collateral |
| ✅ Dynamic APY (5-8%) | New | Based on pool health |
| ✅ Credit Score Meter | New | Visual gauge 300-850 |
| ✅ Collateral Slider | New | Interactive LTV calculator |
| ✅ Growth Calculator | New | Projected earnings display |
| ✅ Earnings Chart | New | Visual earnings over time |
| ✅ Security Badge | New | Trust indicator |
| ✅ Smooth Tab Transitions | New | CSS animations (no framer-motion needed) |
| ✅ Pool Hidden from Users | Improved | Internal only |
| ✅ Loan Repayment | Improved | Full + Partial options |
| ✅ Early Withdrawal | Improved | 2% penalty |

---

## Animation Notes

যেহেতু Framer Motion install করা নেই, আমরা **CSS animations** ব্যবহার করব:
- Tab transitions: `transition-all duration-300`
- Meter animations: CSS `@keyframes`
- Slider: Radix UI Slider with custom styling
- Cards: `hover:scale-[1.02]` effects

এতে performance ভালো থাকবে এবং bundle size বাড়বে না।

