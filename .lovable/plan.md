
# Withdraw Page Button Fix

## সমস্যা
সব তথ্য দেওয়ার পর Withdraw button নিচে চলে যাচ্ছে কারণ button টা scrollable content এর মধ্যে আছে।

## সমাধান
Button কে scroll area থেকে বের করে নিচে fixed position এ রাখবো যাতে সবসময় দেখা যায়।

## পরিবর্তন

### WithdrawPage.tsx
1. **Layout পরিবর্তন:**
   - ScrollArea এর height কমিয়ে bottom এ button এর জন্য জায়গা রাখবো
   - Button কে ScrollArea থেকে বের করে নিচে fixed footer হিসেবে রাখবো

2. **নতুন Layout Structure:**
```text
┌─────────────────────────┐
│       Header            │
├─────────────────────────┤
│                         │
│   Scrollable Content    │
│   - Balance Card        │
│   - Network Select      │
│   - Amount Input        │
│   - Wallet Address      │
│   - Fee Breakdown       │
│   - Security Notice     │
│   - Recent Requests     │
│                         │
├─────────────────────────┤
│   Fixed Withdraw Button │
│   (always visible)      │
└─────────────────────────┘
```

3. **কোড পরিবর্তন:**
   - ScrollArea কে `flex-1 pb-20` দিয়ে bottom padding দেবো
   - Button কে `<div className="fixed bottom-0 left-0 right-0 p-4 bg-background border-t">` দিয়ে wrap করবো
   - Recent Requests সেকশন ScrollArea তে থাকবে
