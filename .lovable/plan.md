
# Real Banking System Implementation Plan

## Overview
এই প্ল্যানে Wallet পেজের **Deposit**, **Withdraw**, **Transfer**, এবং **Convert** বাটনগুলোকে সম্পূর্ণ real এবং database-connected করা হবে। প্রতিটি feature secure এবং production-ready হবে।

---

## 1. Deposit System (Real Crypto Deposit)

### Current Status
- বর্তমানে fake deposit - সরাসরি balance update হয়ে যায়
- কোন transaction verification নেই

### Implementation
**New Deposit Flow:**
1. User deposit amount এবং network (TRC20/ERC20/BEP20) সিলেক্ট করবে
2. Platform এর fixed wallet address দেখাবে (admin configurable)
3. User transaction ID submit করবে
4. Request `deposit_requests` table এ pending status এ save হবে
5. Admin manually approve করলে balance update হবে

**Key Security Features:**
- Transaction ID unique constraint - একই TxID দ্বিতীয়বার use করা যাবে না
- Status tracking: pending -> approved/rejected
- Minimum deposit amount validation

**Database Table Already Exists:**
```
deposit_requests table:
- user_id, amount, network, wallet_address
- transaction_id (unique), status, admin_notes
- created_at, confirmed_at
```

---

## 2. Withdraw System (Real Crypto Withdraw)

### Current Status
- বর্তমানে instant withdraw - কোন verification নেই
- Balance সরাসরি কমে যায়

### Implementation
**New Withdraw Flow:**
1. User amount, wallet address এবং network সিলেক্ট করবে
2. Balance check এবং minimum amount validation
3. Withdrawal fee calculation (fixed $2 or 1% যেটা বেশি)
4. Request `withdraw_requests` table এ pending status এ save হবে
5. Balance immediately locked (deducted to prevent double-spend)
6. Admin approve করলে crypto send হবে, reject করলে refund হবে

**Key Security Features:**
- Balance lock mechanism - withdraw request করলেই balance কমে যাবে
- Rate limiting - per user per day limit
- Minimum withdraw: $10
- Withdrawal fee: $2 fixed OR 1% (whichever is higher)

**Database Table Already Exists:**
```
withdraw_requests table:
- user_id, amount, fee, net_amount
- wallet_address, network, status
- admin_notes, created_at, processed_at
```

---

## 3. Transfer System (User to User)

### Current Status
- Transfer কাজ করে কিন্তু কোন fee নেই
- Transaction history নেই

### Implementation
**New Transfer Flow:**
1. User recipient email দিবে
2. Amount input করবে
3. Fee calculation দেখাবে:
   - **Fixed Fee: $5** (সব transfer এ)
   - অথবা **1% fee** (যদি amount $500 এর বেশি হয়)
4. Confirmation দেখাবে with breakdown
5. Transfer execute হলে `transfers` table এ save হবে

**Key Security Features:**
- Atomic transaction - sender deduct + recipient credit একসাথে হবে
- Fee revenue tracking
- Transfer history for both parties

**Database Table Already Exists:**
```
transfers table:
- sender_id, recipient_id
- amount, fee, net_amount, fee_type
- status, created_at
```

---

## 4. Convert System (Instant Market Conversion)

### Current Status
- Convert কাজ করে কিন্তু no trade record
- Direct holdings manipulation

### Implementation
**Enhanced Convert Flow:**
1. USD to Token: Current market price এ instant buy
2. Token to USD: Current market price এ instant sell
3. 0.5% conversion fee (spread)
4. Trade record create হবে `trades` table এ
5. Token price impact calculation (for large amounts)

**Key Features:**
- Real market price use করে
- Fee visible in preview
- Trade history trackable

---

## Technical Implementation

### New Files to Create:
1. `src/components/trading/DepositPage.tsx` - Full page deposit flow
2. `src/components/trading/WithdrawPage.tsx` - Full page withdraw flow

### Files to Modify:
1. `src/components/trading/DepositModal.tsx` - Complete rewrite
2. `src/components/trading/WithdrawModal.tsx` - Complete rewrite
3. `src/components/trading/TransferModal.tsx` - Add fee system
4. `src/components/trading/ConvertModal.tsx` - Add trade records

### Database Changes Required:
**Add unique constraint for transaction_id:**
```sql
-- Prevent duplicate transaction IDs
ALTER TABLE deposit_requests 
ADD CONSTRAINT unique_transaction_id UNIQUE (transaction_id);
```

---

## UI/UX Design

### Deposit Page Features:
- Network selector (TRC20, ERC20, BEP20)
- QR code for wallet address
- Copy button for address
- Transaction ID input field
- Status tracker (pending/approved)
- Request history list

### Withdraw Page Features:
- Amount input with MAX button
- Fee breakdown display
- Network selector
- Wallet address input
- Confirmation modal
- Request history with status

### Transfer Modal Features:
- Recipient search with validation
- Fee preview before confirm
- Total amount breakdown
- Recent transfers history

### Convert Modal Features:
- Live rate display
- Fee percentage shown
- Preview output amount
- Swap direction toggle

---

## Security Considerations

1. **Deposit Security:**
   - Transaction ID unique check before saving
   - Admin-only approval system
   - No auto-credit to balance

2. **Withdraw Security:**
   - Balance lock on request (immediate deduction)
   - If rejected, balance refund via admin action
   - Prevents double-withdraw glitch

3. **Transfer Security:**
   - Atomic transactions
   - Balance validation before transfer
   - Fee ensures no spam transfers

4. **Convert Security:**
   - Real-time price fetch
   - Slippage protection for large amounts
   - Trade recording for audit
