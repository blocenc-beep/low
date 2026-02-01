
# বট পুল-ভিত্তিক স্মার্ট ট্রেডিং সিস্টেম

## সমস্যা বিশ্লেষণ
বর্তমান সমস্যাগুলো:
1. **AI Traders** সরাসরি trades টেবিলে ট্রেড ইনসার্ট করছে এবং token price আপডেট করছে → এক লাফে ৫-১০ সেন্ট পাম্প/ডাম্প হচ্ছে
2. **বটদের কোন সীমাবদ্ধতা নেই** - pool balance যাচাই ছাড়াই অর্ডার দিচ্ছে
3. **market_maker_bots** টেবিল আছে কিন্তু smart-market-maker এবং ai-traders তা ব্যবহার করছে না
4. **bot_pools** টেবিলে USDT আছে, কিন্তু Token balance নেই

## প্রস্তাবিত সমাধান

### ১. bot_pools টেবিল আপগ্রেড
- নতুন কলাম যোগ: `token_balance` (বটরা কত টোকেন ধরে রাখতে পারবে)
- প্রতি টোকেনের জন্য একটি pool থাকবে যেখানে USDT + Token দুটোই থাকবে

### ২. ai-traders সম্পূর্ণ রিফ্যাক্টর
বর্তমান সমস্যাযুক্ত আচরণ:
- Market order → সরাসরি trades insert → token price update

নতুন আচরণ:
- **শুধু limit orders** দেবে (market order নয়)
- **pool থেকে balance check** করবে trading এর আগে
- **price আপডেট করবে না** - শুধু trading-engine করবে
- **pool limit এর বাইরে যেতে পারবে না** (HARD LOGIC)

### ৩. স্মার্ট পুল-বাউন্ড ট্রেডিং লজিক

```
┌─────────────────────────────────────────────────────────────────┐
│                      BOT POOL SYSTEM                            │
├─────────────────────────────────────────────────────────────────┤
│  Pool Balance:                                                  │
│  ├── USDT Balance: $10,000                                     │
│  └── Token Balance: 5,000 tokens                               │
│                                                                 │
│  Rules (HARD ENFORCED):                                        │
│  ├── Buy Order → Pool তে যথেষ্ট USDT আছে কিনা চেক              │
│  ├── Sell Order → Pool তে যথেষ্ট Token আছে কিনা চেক            │
│  └── উভয় ক্ষেত্রে না থাকলে → Order SKIP                        │
│                                                                 │
│  Max Trade Per Bot:                                            │
│  └── Pool Balance এর ৫% এর বেশি একটা অর্ডারে নয়               │
└─────────────────────────────────────────────────────────────────┘
```

### ৪. Ultra-Tight Price Movement
- **প্রতি টিকে সর্বোচ্চ ০.০০২%** price move (আগের ০.০১%)
- $১৪ টোকেনে = সর্বোচ্চ $০.০০০২৮ per tick
- **১-৩ সেন্ট রেঞ্জের** মধ্যে সুন্দর ক্যান্ডেল প্যাটার্ন

### ৫. Bot-to-Bot Price Impact বন্ধ
- trading-engine এ bot-to-bot ম্যাচ হলে **price আপডেট হবে না**
- শুধু user-involved ট্রেড price move করবে

---

## প্রযুক্তিগত পরিবর্তন

### ফাইল ১: Database Migration
নতুন কলাম `bot_pools` টেবিলে:
- `token_balance` (NUMERIC DEFAULT 0)
- `max_usdt_per_trade` (NUMERIC DEFAULT 100)
- `max_token_per_trade` (NUMERIC DEFAULT 500)

### ফাইল ২: `supabase/functions/ai-traders/index.ts`

**সম্পূর্ণ রিফ্যাক্টর:**

1. Pool Balance Checker যোগ:
```
function canBotBuy(pool, usdtAmount) {
  return pool.usdt_balance >= usdtAmount && 
         usdtAmount <= pool.max_usdt_per_trade;
}

function canBotSell(pool, tokenAmount) {
  return pool.token_balance >= tokenAmount &&
         tokenAmount <= pool.max_token_per_trade;
}
```

2. Market Order Path বন্ধ:
- `orderType === 'market'` হলে `'limit'` এ convert করা
- trades টেবিলে সরাসরি insert বন্ধ
- tokens table update বন্ধ

3. Order Matching Block বাদ:
- ai-traders এর নিজের matching logic সরিয়ে দেওয়া
- শুধু trading-engine ম্যাচ করবে

4. Tight Price Band:
- Buy order: `currentPrice * 0.9995` থেকে `currentPrice * 0.9999` এর মধ্যে
- Sell order: `currentPrice * 1.0001` থেকে `currentPrice * 1.0005` এর মধ্যে

### ফাইল ৩: `supabase/functions/smart-market-maker/index.ts`

**Pool Integration:**
1. Token এর pool fetch করা
2. Order generate করার আগে pool balance চেক
3. Balance না থাকলে order skip

**Volatility আরও কমানো:**
- `clampPriceMove`: ০.০১% → ০.০০২% (৫ গুণ কম)
- Pattern moves: ০.০৫% → ০.০১%
- Trade step: ০.০০৫% → ০.০০১%

### ফাইল ৪: `supabase/functions/trading-engine/index.ts`

**Bot-to-Bot Price Skip:**
1. orders select এ `is_bot` যোগ
2. Match execute করার আগে চেক:
   - `if (buyerIsBot && sellerIsBot) → continue` (price update skip)
3. শুধু user-involved ট্রেড price update করবে

### ফাইল ৫: `supabase/functions/token-admin/index.ts`

**নতুন Actions:**
1. `deposit_token` - Pool এ token যোগ
2. `withdraw_token` - Pool থেকে token তোলা
3. `set_trade_limits` - Per-trade limits সেট

### ফাইল ৬: `src/components/trading/TokenAdminModal.tsx`

**UI Updates:**
1. Token Balance দেখানো (USDT এর পাশে)
2. Token Deposit/Withdraw বাটন
3. Trade Limits সেটিংস
4. Pool Health Indicator (USDT/Token ratio)

---

## HARD LOGIC Guards (যা কখনো ভাঙা যাবে না)

```
┌─────────────────────────────────────────────────────────────┐
│  UNBREAKABLE RULES                                         │
├─────────────────────────────────────────────────────────────┤
│  1. Pool USDT < Order Value → BUY ORDER BLOCKED            │
│  2. Pool Token < Order Amount → SELL ORDER BLOCKED         │
│  3. Single Order > 5% of Pool → ORDER BLOCKED              │
│  4. Price Move > 0.002% per tick → CLAMPED                 │
│  5. Bot-to-Bot Trade → NO PRICE UPDATE                     │
│  6. Pool Balance < 0 → IMPOSSIBLE (enforced in DB)         │
└─────────────────────────────────────────────────────────────┘
```

---

## KuCoin-স্টাইল ক্যান্ডেল প্যাটার্ন

এই পরিবর্তনের পর ক্যান্ডেলগুলো দেখতে এরকম হবে:

```
Before (সমস্যা):        After (সমাধান):
   │                        ┃
   │  ← 10 cent spike       ├  ← 2 cent high
───┼───                   ──┼──
   │                        ├  ← 1 cent range
   │                        ┃
   
বড় লম্বা উইক             ছোট সুন্দর বডি
```

---

## বাস্তবায়নের ক্রম

1. **Database Migration** - bot_pools এ নতুন কলাম
2. **ai-traders রিফ্যাক্টর** - pool-bound, limit-only
3. **smart-market-maker** - pool integration
4. **trading-engine** - bot-to-bot skip
5. **token-admin** - নতুন actions
6. **TokenAdminModal** - UI updates
7. **Testing** - বিভিন্ন scenario validate

---

## প্রত্যাশিত ফলাফল
- ইউজার ট্রেড না করলেও চার্ট স্মুথ থাকবে
- বটরা pool এর বাইরে যেতে পারবে না
- ৫-১০ সেন্ট স্পাইক আর হবে না
- KuCoin-স্টাইল প্রফেশনাল চার্ট
