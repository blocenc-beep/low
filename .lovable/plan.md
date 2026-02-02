
# TxID + Amount Matcher - Enhanced Security

## সমস্যা যেটা আপনি ধরেছেন

```text
❌ শুধু TxID Match (Unsafe):
   Scammer submits: TxID "ABC123" + ৳10,000 claim
   Bank SMS has:    TxID "ABC123" + ৳100 actual
   Result: Scammer gets ৳10,000 credited! 💀

✅ TxID + Amount Match (Secure):
   User submits:    TxID "ABC123" + ৳5,000 claim
   Bank SMS has:    TxID "ABC123" + ৳5,000 actual
   Result: Match! ✓ Auto-approve
```

---

## নতুন Input Format

Admin যখন Bank SMS থেকে data paste করবে:

```
┌─────────────────────────────────────────────────────────────────┐
│  📋 Paste Transaction Data (TxID, Amount per line)               │
├─────────────────────────────────────────────────────────────────┤
│  Format: TxID,Amount (comma বা space separated)                  │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ TXN12345ABC, 5000                                         │  │
│  │ TXN67890XYZ, 10000                                        │  │
│  │ TXN11111QWE, 2500                                         │  │
│  │ 9HK4F2MPLS, 15000                                         │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  [🔍 Scan & Match]                                               │
└─────────────────────────────────────────────────────────────────┘
```

---

## Matching Logic (3-Way Verification)

```typescript
interface BankTransaction {
  txId: string;
  amount: number;
}

interface MatchResult {
  status: 'matched' | 'txid_only' | 'amount_mismatch' | 'not_found';
  depositRequest?: DepositRequest;
  bankAmount?: number;
  userClaimedAmount?: number;
  difference?: number;
}

const matchTransactions = (
  bankData: BankTransaction[], 
  pendingDeposits: DepositRequest[]
): MatchResult[] => {
  
  return pendingDeposits.map(deposit => {
    const bankMatch = bankData.find(
      b => b.txId.toLowerCase() === deposit.transaction_id?.toLowerCase()
    );
    
    if (!bankMatch) {
      return { status: 'not_found', depositRequest: deposit };
    }
    
    // Amount tolerance: ±1% for small fee variations
    const tolerance = bankMatch.amount * 0.01;
    const amountDiff = Math.abs(bankMatch.amount - deposit.amount);
    
    if (amountDiff <= tolerance) {
      return { 
        status: 'matched', 
        depositRequest: deposit,
        bankAmount: bankMatch.amount,
        userClaimedAmount: deposit.amount
      };
    }
    
    // TxID matched but amount different = SUSPICIOUS
    return { 
      status: 'amount_mismatch', 
      depositRequest: deposit,
      bankAmount: bankMatch.amount,
      userClaimedAmount: deposit.amount,
      difference: deposit.amount - bankMatch.amount
    };
  });
};
```

---

## UI Results Preview

```text
┌─────────────────────────────────────────────────────────────────┐
│  📊 Match Results                                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ✅ MATCHED (Auto-Approve Ready) - 2 items                      │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ TXN12345ABC │ john@email.com │ ৳5,000 = ৳5,000  │ ✓     │  │
│  │ TXN67890XYZ │ jane@email.com │ ৳10,000 = ৳10,000│ ✓     │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ⚠️ AMOUNT MISMATCH (Manual Review Required) - 1 item           │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ TXN11111QWE │ scammer@x.com │                             │  │
│  │   Bank: ৳100  vs  Claimed: ৳10,000                       │  │
│  │   ⚠️ DIFFERENCE: +৳9,900 (Possible Fraud!)               │  │
│  │   [Approve Actual ৳100] [Reject] [Review]                │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ❌ NOT FOUND (TxID doesn't exist in pending) - 1 item          │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ 9HK4F2MPLS, ৳15,000 - No matching pending deposit        │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  [✓ Confirm 2 Matched Deposits]                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Admin Actions for Mismatches

যখন Amount mismatch হবে, admin এর কাছে ৩টা option থাকবে:

| Action | Description |
|--------|-------------|
| **Approve Actual** | Bank এ যতটুকু এসেছে (৳100) সেটাই credit করো |
| **Reject** | Deposit request reject করো, user কে notify করো |
| **Manual Review** | Flag করে রাখো, পরে investigate করো |

---

## Auto-Fraud Detection Flags

```typescript
// Automatic flags for suspicious activity
const fraudIndicators = {
  // Amount mismatch > 50% = High risk
  highRisk: (bankAmount, claimedAmount) => 
    claimedAmount > bankAmount * 1.5,
  
  // Same TxID used multiple times
  duplicateTxId: async (txId) => {
    const { count } = await supabase
      .from('deposit_requests')
      .select('id', { count: 'exact' })
      .eq('transaction_id', txId);
    return count > 1;
  },
  
  // User has previous fraud flags
  repeatOffender: async (userId) => {
    const { count } = await supabase
      .from('user_restrictions')
      .select('id', { count: 'exact' })
      .eq('user_id', userId)
      .eq('restriction_type', 'fraud_attempt');
    return count > 0;
  }
};
```

---

## Database: Audit Trail for Fraud Attempts

```sql
-- When amount mismatch detected, log it
INSERT INTO admin_audit_logs (
  admin_id,
  action_type,
  target_table,
  target_id,
  old_value,
  new_value
) VALUES (
  auth.uid(),
  'fraud_detection',
  'deposit_requests',
  deposit_id,
  jsonb_build_object('claimed_amount', 10000),
  jsonb_build_object('actual_amount', 100, 'difference', 9900)
);
```

---

## Summary: Security Layers

| Layer | Protection |
|-------|------------|
| **1. TxID Match** | Transaction exists in bank |
| **2. Amount Match** | Amount matches (±1% tolerance) |
| **3. Duplicate Check** | Same TxID not used twice |
| **4. Fraud Flagging** | Auto-flag suspicious patterns |
| **5. Audit Trail** | All attempts logged permanently |

---

## Implementation Changes

আগের plan এর `TxIdMatcherTab.tsx` এ এই enhanced logic add করা হবে:

1. Input parser যা `TxID, Amount` format parse করবে
2. 3-way matching algorithm
3. Results grouped by status (Matched / Mismatch / Not Found)
4. Fraud indicator warnings
5. Flexible admin actions for each case

এটা implement করলে কোন scammer শুধু TxID দিয়ে বড় amount claim করতে পারবে না!
