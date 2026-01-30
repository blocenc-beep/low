
# Savings and Bank/Loan Synchronization System

## Overview
This plan implements a complete banking logic that synchronizes the Savings and Bank/Loan modules through a central liquidity pool, with proper interest rate management and profit tracking.

## Current State Analysis
Based on my review, the system already has:
- A `savings_pool` table with `total_deposits`, `total_loans`, `saving_interest_rate` (5%), and `loan_interest_rate` (10%)
- Separate `SavingsPage.tsx` and `BankPage.tsx` components
- Real-time subscriptions for pool updates
- Basic deposit/loan functionality

However, there are gaps that need to be addressed to fully implement the requirements.

---

## Implementation Plan

### 1. Update Interest Rates (Database)
Update the `savings_pool` table to set the correct interest rates:
- Savings Interest: 5% (already set)
- Loan Interest: 12% (currently 10%, needs update)

### 2. Implement 80% Reserve Logic
Modify the Bank/Loan system to enforce that only 80% of total deposits are available for loans:

**Current Logic (BankPage.tsx line 120):**
```
maxBorrowAmount = userTotalDeposits * 0.5
```

**New Logic:**
```
loanCapacity = totalPoolDeposits * 0.80
availableForLoans = loanCapacity - totalPoolLoans
```

This ensures 20% reserve is always maintained in the pool.

### 3. Update BankPage.tsx
- Calculate `bankBalance` as `totalDeposits - totalLoans`
- Calculate `availableLiquidity` as `(totalDeposits * 0.80) - totalLoans`
- Disable "Borrow" button when `availableLiquidity <= 0`
- Show real-time pool utilization with reserve indicator
- Display clear messaging when pool is at capacity

### 4. Synchronization Features
Both pages already subscribe to `savings_pool` changes, so when:
- User deposits in Savings: `total_deposits` increases, Bank page sees more available funds
- User takes a loan: `total_loans` increases, available liquidity decreases
- User repays loan: `total_loans` decreases, liquidity is restored

### 5. Admin Profit Dashboard
Create a new `AdminProfitDashboard.tsx` component showing:
- Total Savings Pool
- Total Active Loans
- Savings Interest Rate (5%) - what platform pays users
- Loan Interest Rate (12%) - what users pay platform
- Platform Spread/Margin (7%)
- Estimated Monthly Profit calculation

### 6. UI Indicators
Add visual cues showing the connection between modules:
- In Bank page: Show "Funded by Savings Pool" indicator
- Pool health status (green/yellow/red based on utilization)
- Reserve requirement display (20% minimum)

---

## Technical Details

### Database Changes
```sql
UPDATE savings_pool 
SET loan_interest_rate = 0.12 
WHERE id = 'd2d336d7-46d1-479b-8839-eda23354d978';
```

### Key Calculations

**Available Loan Capacity:**
```typescript
const loanCapacity = totalPoolDeposits * 0.80; // 80% available
const availableForLoans = Math.max(0, loanCapacity - totalPoolLoans);
```

**Profit Spread:**
```typescript
const savingsRate = 0.05; // 5% paid to savers
const loanRate = 0.12;    // 12% charged on loans
const spread = loanRate - savingsRate; // 7% profit margin
```

**Estimated Platform Profit:**
```typescript
const interestEarned = totalLoans * loanRate;
const interestPaid = totalDeposits * savingsRate;
const netProfit = interestEarned - interestPaid;
```

### Files to Modify
1. `src/components/trading/BankPage.tsx` - Update loan capacity logic, add reserve indicator
2. `src/components/trading/SavingsPage.tsx` - Add "funds the loan pool" indicator
3. Create `src/components/trading/AdminProfitDashboard.tsx` - New admin view

### Real-time Synchronization Flow
```text
User deposits $1000 in Savings
        |
        v
savings_pool.total_deposits += 1000
        |
        v
postgres_changes event fires
        |
        v
BankPage receives update via subscription
        |
        v
Available loan capacity increases by $800 (80% of deposit)
```

---

## Summary
- 5% Savings APY (users earn)
- 12% Loan APR (users pay)
- 7% Platform Spread (profit)
- 80% of deposits available for loans (20% reserve)
- Real-time sync between Savings and Bank pages
- Admin dashboard for profit tracking
