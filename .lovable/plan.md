

# Advanced Token-Lending & Savings Dashboard Plan

## Overview

এই plan এ আমরা একটি advanced Token-Backed Lending System তৈরি করবো যেখানে users তাদের exchange tokens (যেকোনো token holdings) কে collateral হিসেবে ব্যবহার করে loan নিতে পারবে। System টিতে থাকবে:

- **Token Collateral**: যেকোনো token lock করে loan নেওয়া
- **65% LTV for Tokens**: Token এর জন্য lower LTV (vs 75% for balance)
- **Higher APR for Token Loans**: Token backed loans এ বেশি interest (18% vs 12%)
- **Dynamic Liquidation**: Token price drop হলে automatic liquidation
- **Health Factor Monitoring**: Real-time collateral health tracking
- **Dynamic Savings APY**: Borrower interest থেকে saver profit

---

## System Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                    TOKEN-BACKED LENDING SYSTEM                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  BORROWER SIDE                        SAVER SIDE                │
│  ────────────                         ──────────                │
│                                                                  │
│  ┌──────────────┐                    ┌──────────────┐           │
│  │ User Tokens  │                    │ User Balance │           │
│  │ (Holdings)   │                    │              │           │
│  └──────┬───────┘                    └──────┬───────┘           │
│         │                                   │                    │
│         ▼                                   ▼                    │
│  ┌──────────────┐                    ┌──────────────┐           │
│  │ Lock Tokens  │                    │   Deposit    │           │
│  │ as Collateral│                    │   to Pool    │           │
│  │ (65% LTV)    │                    │              │           │
│  └──────┬───────┘                    └──────┬───────┘           │
│         │                                   │                    │
│         ▼                                   ▼                    │
│  ┌──────────────┐                    ┌──────────────┐           │
│  │ Get USDT     │ ◄──────────────────│ Savings Pool │           │
│  │ Loan Amount  │                    │ (APY Source) │           │
│  └──────┬───────┘                    └──────┬───────┘           │
│         │                                   │                    │
│         │    Borrower Pays 18% APR          │                    │
│         │         │                         │                    │
│         │         ▼                         │                    │
│         │  ┌──────────────┐                 │                    │
│         │  │  Interest    │                 │                    │
│         │  │  Split Pool  │                 │                    │
│         │  │              │                 │                    │
│         │  │ Saver: 10%   │ ────────────────┘                    │
│         │  │ Admin: 5%    │                                      │
│         │  │ Pool: 3%     │                                      │
│         │  └──────────────┘                                      │
│         │                                                        │
│         ▼                                                        │
│  ┌──────────────┐      ┌──────────────┐                         │
│  │ Health Factor│      │  LIQUIDATION │                         │
│  │ Monitoring   │ ────►│  Engine      │                         │
│  │ (Real-time)  │      │  (If < 1.0)  │                         │
│  └──────────────┘      └──────────────┘                         │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Database Changes

### 1. New Table: `token_collateral_locks`

Token-backed loans এর জন্য আলাদা collateral tracking table:

| Column | Type | Description |
|--------|------|-------------|
| id | uuid | Primary key |
| user_id | uuid | User reference |
| loan_id | uuid | Loan reference |
| token_id | uuid | Which token locked |
| token_amount | numeric | How many tokens locked |
| locked_price | numeric | Price when locked |
| current_value | numeric | Current USD value |
| status | text | locked/liquidated/released |
| created_at | timestamp | Lock timestamp |

### 2. Modify `loans` Table

Add new columns for token-backed loans:

| New Column | Type | Description |
|------------|------|-------------|
| collateral_type | text | 'balance' or 'token' |
| collateral_token_id | uuid | If token, which token |
| collateral_token_amount | numeric | Amount of tokens |
| collateral_locked_price | numeric | Token price at lock time |
| health_factor | numeric | Current health (1.0 = safe) |
| liquidation_price | numeric | Price at which liquidation triggers |

### 3. Modify `savings_pool` Table

Add interest distribution tracking:

| New Column | Type | Description |
|------------|------|-------------|
| total_interest_earned | numeric | All interest from borrowers |
| saver_share_percent | numeric | % going to savers (default 10) |
| admin_share_percent | numeric | % for admin (default 5) |

---

## Technical Implementation

### Step 1: Database Migration

Create the new table and modify existing ones with proper constraints and defaults.

### Step 2: Update BankingDashboard.tsx

Add token holdings fetching and collateral type selection logic:
- Fetch user's token holdings with current prices
- Calculate token-based credit limit (65% LTV)
- Add collateral type selector (Balance vs Token)
- Add token selector when "Token" collateral is chosen

### Step 3: Update CreditCenter.tsx Component

#### New UI Elements:
- **Collateral Type Toggle**: Balance (75% LTV) vs Token (65% LTV)
- **Token Selector**: Dropdown with user's holdings
- **Health Factor Display**: Visual gauge showing loan safety
- **Liquidation Price Alert**: Warning when close to liquidation
- **Interest Accrued Counter**: Real-time interest calculation

#### New Props:
```typescript
interface CreditCenterProps {
  // ... existing props
  userHoldings: HoldingWithToken[];
  onBorrowWithToken: (tokenId: string, amount: number) => void;
  tokenLoanAPR: number; // 18%
}
```

### Step 4: Update SavingsVault.tsx Component

#### New UI Elements:
- **Total Pool Earnings**: Interest from all borrowers
- **Your Share**: Projected annual profit
- **Real-time Counter**: Animated earnings accumulator
- **Yield Breakdown**: Show where APY comes from

#### New Props:
```typescript
interface SavingsVaultProps {
  // ... existing props
  poolInterestEarned: number;
  saverSharePercent: number;
}
```

### Step 5: Create Token Liquidation Engine

New edge function `token-liquidation/index.ts`:
- Runs periodically (every minute via cron)
- Checks all active token-backed loans
- Fetches current token prices
- Calculates health factor for each loan
- Triggers liquidation if health < 1.0
- Seizes tokens and adds to savings pool

### Step 6: Health Factor Calculation Logic

```
Health Factor = (Collateral Value × LTV) / (Loan Amount + Accrued Interest)

If Health Factor < 1.0 → Liquidation triggered
If Health Factor < 1.2 → Warning state
If Health Factor > 1.5 → Safe state
```

---

## Loan Parameters Comparison

| Parameter | Balance Collateral | Token Collateral |
|-----------|-------------------|------------------|
| LTV Ratio | 75% | 65% |
| APR | 12% | 18% |
| Liquidation Risk | None (stable USD) | Yes (price volatility) |
| Health Factor | Always safe | Dynamic |
| Interest to Savers | 8% | 10% |
| Admin Fee | 4% | 5% |

---

## Interest Distribution Model

When borrower pays 18% APR on token loan:
- **Savers receive**: 10% APY (distributed proportionally)
- **Admin keeps**: 5% (platform fee)
- **Pool reserve**: 3% (liquidity buffer)

Formula for saver profit:
```
Your Daily Profit = (Your Deposit / Total Pool) × (Daily Interest Collected × 0.55)
```

---

## Files to Create/Modify

### Create:
1. `supabase/functions/token-liquidation/index.ts` - Liquidation engine

### Modify:
1. `supabase/config.toml` - Add new function
2. `src/components/trading/BankingDashboard.tsx` - Token holdings & new handlers
3. `src/components/banking/CreditCenter.tsx` - Token collateral UI & health factor
4. `src/components/banking/SavingsVault.tsx` - Dynamic APY & earnings display

### Database Migration:
1. Create `token_collateral_locks` table
2. Alter `loans` table with new columns
3. Alter `savings_pool` table with interest tracking

---

## UI/UX Specifications

### CreditCenter - New Collateral Section

```
┌─────────────────────────────────────────────────────────────────┐
│  Collateral Type                                                │
│  ┌─────────────────┐  ┌─────────────────┐                      │
│  │  💵 Balance     │  │  🪙 Token       │                      │
│  │  75% LTV        │  │  65% LTV        │  ← Selected          │
│  │  12% APR        │  │  18% APR        │                      │
│  └─────────────────┘  └─────────────────┘                      │
│                                                                 │
│  Select Token to Lock                                           │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  🔻 CUBE   │  Balance: 1,500  │  Value: $75.00          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ⚡ Health Factor                                               │
│  ████████████████░░░░  1.54 (Safe)                             │
│                                                                 │
│  ⚠️ Liquidation Price: $0.032 (-36% from current)              │
│                                                                 │
│  📊 Interest Accruing                                           │
│  $0.0024 / hour  →  $0.58 so far                               │
└─────────────────────────────────────────────────────────────────┘
```

### SavingsVault - Earnings Display

```
┌─────────────────────────────────────────────────────────────────┐
│  💰 Your Earnings                                               │
│                                                                 │
│  Total Earned: $12.47                     ← Real-time counter  │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━                        │
│                                                                 │
│  Projected Annual:  $156.24                                     │
│  Current APY:       8.2% (Dynamic)                              │
│                                                                 │
│  📈 Pool Stats                                                  │
│  ├── Total Deposits: $45,230                                   │
│  ├── Active Loans: $28,450                                     │
│  ├── Interest Collected: $3,420                                │
│  └── Your Share: 4.2%                                          │
└─────────────────────────────────────────────────────────────────┘
```

---

## Summary

এই implementation এ:

1. **Token Collateral System**: Users যেকোনো token lock করে loan নিতে পারবে
2. **Lower LTV (65%)**: Token volatility এর জন্য safer ratio
3. **Higher APR (18%)**: Token risk এর জন্য premium charge
4. **Health Factor**: Real-time loan safety monitoring
5. **Auto-Liquidation**: Price drop এ automatic token seizure
6. **Dynamic APY**: Savers earn from borrower interest
7. **Professional UI**: Dark-themed fintech dashboard with real-time counters

