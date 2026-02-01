

# বাটন ও Pre-Market ফিক্স প্ল্যান

## সমস্যা সারাংশ

### ১. যে বাটনগুলো কাজ করছে না:
- **Rewards** (features1 তে) - click handler এ case নেই
- **Invite** (features1 তে) - click handler এ case নেই  
- **Loans** (features2 তে, id="bank") - click handler এ case নেই

### ২. Launch (Pre-Market) সমস্যা:
- বর্তমানে শুধু CreateTokenModal খুলে
- আপনি চান: Token owner নির্দিষ্ট price এ token set করবে, user সেই price এ buy করতে পারবে

---

## সমাধান পরিকল্পনা

### পার্ট ১: বাটন ফিক্স (features1 ও features2)

**ফাইল: `src/components/trading/HomePage.tsx`**

**features1 onClick handler এ যোগ করতে হবে:**
```text
// Rewards handler
} else if (feature.id === "rewards" && onRewardsClick) {
  onRewardsClick();

// Invite handler  
} else if (feature.id === "invite") {
  setShowInviteSheet(true);
```

**features2 onClick handler এ যোগ করতে হবে:**
```text
// Loans (bank) handler - Banking Credit section
} else if (feature.id === "bank" && onBankingClick) {
  onBankingClick("credit");
```

---

### পার্ট ২: Pre-Market System

**ডাটাবেস পরিবর্তন:**
`tokens` টেবিলে নতুন কলাম:
- `premarket_price` (NUMERIC) - Pre-market এ কত দামে বিক্রি হবে
- `premarket_amount` (NUMERIC) - কতগুলো token pre-market এ available
- `premarket_sold` (NUMERIC DEFAULT 0) - কতগুলো বিক্রি হয়েছে
- `premarket_end_date` (TIMESTAMPTZ) - কবে পর্যন্ত pre-market চলবে

**নতুন ফাইল: `src/components/trading/PreMarketPage.tsx`**
- Pre-market token list দেখাবে
- প্রতি token এর জন্য: নাম, pre-market price, available amount, progress bar
- Buy বাটন - user click করলে নির্ধারিত price এ কিনতে পারবে
- Token owner এর জন্য: Edit Pre-market settings

**নতুন Edge Function: `supabase/functions/premarket-buy/index.ts`**
- User থেকে USDT কাটবে
- Token holdings এ যোগ করবে
- premarket_sold বাড়াবে
- যদি premarket_sold >= premarket_amount → status 'active' করে দেবে

**Token Admin Modal Update:**
- Pre-market settings section যোগ
- Set price, amount, end date
- Status toggle: premarket ↔ active

---

## ফাইল পরিবর্তন তালিকা

```text
┌─────────────────────────────────────────────────────────────────┐
│  BUTTON FIX                                                    │
├─────────────────────────────────────────────────────────────────┤
│  src/components/trading/HomePage.tsx                           │
│  └── features1 onClick: Rewards, Invite handlers যোগ           │
│  └── features2 onClick: Loans (bank) handler যোগ               │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  PRE-MARKET SYSTEM                                             │
├─────────────────────────────────────────────────────────────────┤
│  Database Migration:                                           │
│  └── tokens টেবিলে premarket_price, premarket_amount,          │
│      premarket_sold, premarket_end_date কলাম যোগ               │
│                                                                 │
│  src/components/trading/PreMarketPage.tsx (NEW)                │
│  └── Pre-market token listing                                  │
│  └── Buy at fixed price                                        │
│  └── Progress tracking                                         │
│                                                                 │
│  supabase/functions/premarket-buy/index.ts (NEW)               │
│  └── Buy token at pre-market price                             │
│  └── Update balances and sold count                            │
│                                                                 │
│  src/pages/Trade.tsx                                           │
│  └── onLaunchpadClick → PreMarketPage দেখাবে                   │
│                                                                 │
│  src/components/trading/TokenAdminModal.tsx                    │
│  └── Pre-market settings section                               │
│                                                                 │
│  supabase/functions/token-admin/index.ts                       │
│  └── set_premarket action যোগ                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Pre-Market Flow

```text
Token Owner Flow:
1. Token create করে (CreateTokenModal থেকে)
2. Token Admin Modal এ যায়
3. Pre-market settings set করে:
   - Price: $0.50 (উদাহরণ)
   - Amount: 10,000 tokens
   - End Date: 7 দিন পর
4. Token status = 'premarket' হয়ে যায়

User Flow:
1. Launch বাটনে click করে
2. PreMarketPage খুলে
3. Available pre-market tokens দেখে
4. Buy বাটনে click → amount দেয়
5. Fixed price এ token পায়
6. Balance থেকে USDT কাটে

Auto Complete:
- যখন premarket_sold >= premarket_amount OR end_date পার হয়ে যায়
- Token status = 'active' হয়ে যায়
- Normal trading শুরু হয়
```

---

## প্রত্যাশিত ফলাফল

1. **Loans বাটন** - Banking Credit section খুলবে
2. **Rewards বাটন** - RewardsPage খুলবে  
3. **Invite বাটন** - ReferralCard Sheet খুলবে
4. **Launch বাটন** - PreMarketPage খুলবে যেখানে:
   - User: Pre-market tokens browse ও buy করতে পারবে
   - Owner: Pre-market settings configure করতে পারবে

