

# Token Admin এবং Bot Pool Automation Fix Plan

## সমস্যা চিহ্নিতকরণ

### 1. নতুন টোকেনের জন্য Bot Pool তৈরি হচ্ছে না
**বর্তমান কোড (`approve-token-request/index.ts` line 141-157):**
```typescript
// শুধু init-trading invoke করা হচ্ছে
await supabase.functions.invoke('init-trading', {
  body: {
    tokenId: newToken.id,
    tokenAllocation: botTokens,
    usdtAllocation: botUsdt,
    initialPrice: marketPrice,
  }
});
```

**সমস্যা:** `init-trading` শুধু pipeline চালায় (`smart-market-maker`, `trading-engine`, `ai-traders`, `candle-generator`), কিন্তু `bot_pools` বা `market_maker_bots` তৈরি করে না!

### 2. Token Admin UI তে Token Deposit নেই
**বর্তমান কোড (`TokenAdminModal.tsx`):**
- শুধু USDT deposit/withdraw আছে (line 671-709)
- Token deposit/withdraw এর option নেই
- 3 tabs সহ 900 লাইনের complex UI

### 3. Token Admin Edge Function এ Token Actions নেই
**বর্তমান কোড (`token-admin/index.ts`):**
- `deposit_pool` - শুধু USDT
- `withdraw_pool` - শুধু USDT
- `add_bots` - bots যোগ করে
- `fund_bot` - bot fund করে
- **`deposit_token` নেই, `withdraw_token` নেই**

---

## সমাধান Overview

```text
┌─────────────────────────────────────────────────────────────────┐
│                    পরিবর্তনের Summary                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1️⃣ FIX approve-token-request:                                │
│     └─► init-trading এর বদলে সরাসরি bot_pools তৈরি করা        │
│     └─► market_maker_bots 8টি তৈরি করা                         │
│     └─► সব নতুন token এ automatic pool + bots                  │
│                                                                 │
│  2️⃣ ADD Token Actions to token-admin:                         │
│     └─► deposit_token: Owner holding থেকে pool এ token দেওয়া │
│     └─► withdraw_token: Pool থেকে owner holding এ token নেওয়া │
│                                                                 │
│  3️⃣ SIMPLIFY Token Admin UI:                                  │
│     └─► 2-section layout: Bot Performance + Liquidity Pool     │
│     └─► Token + USDT deposit/withdraw একসাথে                   │
│     └─► P/L display প্রধান ফোকাস                               │
│     └─► ~350 lines (900 থেকে কমানো)                           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## File Changes

### 1. `supabase/functions/approve-token-request/index.ts`

**পরিবর্তন:** Line 141-157 এ `init-trading` invoke বাদ দিয়ে সরাসরি bot_pools + market_maker_bots তৈরি করা:

```typescript
// Initialize market maker bots if bot % is set
if (botPercentValue > 0) {
  try {
    const botCount = 8; // Standard 8 bots per token
    const tokenPerBot = botTokens / botCount;
    const usdtPerBot = botUsdt / botCount;

    // 1. Create bot_pools entry FIRST
    const { data: pool, error: poolError } = await supabase
      .from('bot_pools')
      .insert({
        token_id: newToken.id,
        usdt_balance: botUsdt,
        token_balance: botTokens,
        total_deposited: botUsdt,
        total_withdrawn: 0,
        max_usdt_per_trade: Math.min(500, usdtPerBot * 0.2),
        max_token_per_trade: Math.min(500, tokenPerBot * 0.2),
      })
      .select()
      .single();

    if (poolError) throw poolError;
    console.log(`[Approve Token] Created pool with $${botUsdt} USDT + ${botTokens} tokens`);

    // 2. Create market_maker_bots entries
    const botInserts = [];
    for (let i = 1; i <= botCount; i++) {
      botInserts.push({
        token_id: newToken.id,
        bot_index: i,
        token_balance: tokenPerBot,
        usdt_balance: usdtPerBot,
        inventory_ratio: 0.5,
        status: 'active',
        pool_id: pool.id,
        auto_funding_enabled: true,
        min_usdt_threshold: usdtPerBot * 0.1,
        max_funding_request: usdtPerBot * 0.5,
      });
    }

    const { error: botsError } = await supabase
      .from('market_maker_bots')
      .insert(botInserts);
    
    if (botsError) throw botsError;
    console.log(`[Approve Token] Created ${botCount} market maker bots`);
    
  } catch (botError) {
    console.error('[Approve Token] Error creating bots:', botError);
    // Continue anyway - can be set up later via Token Admin
  }
}
```

**ফলাফল:** সব নতুন টোকেন list হলেই automatic bot_pools + 8 bots তৈরি হবে।

---

### 2. `supabase/functions/token-admin/index.ts`

**নতুন Actions যোগ করা:**

#### A. `deposit_token` Action:
```typescript
case 'deposit_token': {
  if (!amount || amount <= 0) {
    return error('Invalid amount');
  }

  // Get user's token holding
  const { data: holding } = await supabase
    .from('holdings')
    .select('amount')
    .eq('user_id', userId)
    .eq('token_id', token_id)
    .single();

  if (!holding || holding.amount < amount) {
    return error('Insufficient token balance');
  }

  // Deduct from holdings
  await supabase
    .from('holdings')
    .update({ amount: holding.amount - amount })
    .eq('user_id', userId)
    .eq('token_id', token_id);

  // Add to pool
  await supabase
    .from('bot_pools')
    .update({ 
      token_balance: (pool.token_balance || 0) + amount,
      updated_at: new Date().toISOString()
    })
    .eq('id', pool.id);

  // Log transaction
  await supabase
    .from('bot_pool_transactions')
    .insert({
      pool_id: pool.id,
      transaction_type: 'token_deposit',
      amount,
      description: 'Token deposited by owner'
    });

  return success({ deposited_tokens: amount });
}
```

#### B. `withdraw_token` Action:
```typescript
case 'withdraw_token': {
  if (!amount || amount <= 0 || amount > (pool.token_balance || 0)) {
    return error('Invalid amount or insufficient pool balance');
  }

  // Get or create holding
  let { data: holding } = await supabase
    .from('holdings')
    .select('*')
    .eq('user_id', userId)
    .eq('token_id', token_id)
    .maybeSingle();

  if (!holding) {
    // Create new holding
    await supabase.from('holdings').insert({
      user_id: userId,
      token_id: token_id,
      amount: 0,
      buy_price: tokenData.current_price || 0
    });
    holding = { amount: 0 };
  }

  // Add to holdings
  await supabase
    .from('holdings')
    .update({ amount: (holding.amount || 0) + amount })
    .eq('user_id', userId)
    .eq('token_id', token_id);

  // Deduct from pool
  await supabase
    .from('bot_pools')
    .update({ 
      token_balance: (pool.token_balance || 0) - amount,
      updated_at: new Date().toISOString()
    })
    .eq('id', pool.id);

  // Log
  await supabase
    .from('bot_pool_transactions')
    .insert({
      pool_id: pool.id,
      transaction_type: 'token_withdraw',
      amount,
      description: 'Token withdrawn by owner'
    });

  return success({ withdrawn_tokens: amount });
}
```

---

### 3. `src/components/trading/TokenAdminModal.tsx`

**Complete Rewrite - Simplified 2-Section Layout:**

#### নতুন Design:
```text
┌─────────────────────────────────────────────────────────────────┐
│  Token Admin - GHF                                    [X Close] │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              💰 BOT PERFORMANCE (P/L)                   │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐ │   │
│  │  │   PROFIT    │  │    LOSS     │  │    NET P/L      │ │   │
│  │  │  +$1,250    │  │   -$890     │  │   +$360 (+8%)   │ │   │
│  │  │  Sold       │  │  Bought     │  │                 │ │   │
│  │  └─────────────┘  └─────────────┘  └─────────────────┘ │   │
│  │                                                         │   │
│  │  Real User Trades: 45  |  Active Bots: 8/8             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              🏦 LIQUIDITY POOL                          │   │
│  │                                                         │   │
│  │  ┌─────────────────────┐  ┌─────────────────────────┐  │   │
│  │  │     💵 USDT Pool    │  │     🪙 Token Pool       │  │   │
│  │  │     $1,100.00       │  │     1,100 GHF           │  │   │
│  │  │                     │  │                         │  │   │
│  │  │ [━━━━━━━━━━━━━━━━━] │  │ [━━━━━━━━━━━━━━━━━━━]  │  │   │
│  │  │                     │  │                         │  │   │
│  │  │ Amount: [____100__] │  │ Amount: [____500____]  │  │   │
│  │  │ [+Deposit] [-Wdraw] │  │ [+Deposit] [-Withdraw] │  │   │
│  │  └─────────────────────┘  └─────────────────────────┘  │   │
│  │                                                         │   │
│  │  📊 Your Wallet: $12,500  |  Your GHF: 10,000          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Key Changes:
- **No Tabs** - Single scrollable view
- **Bot Performance Section** - P/L প্রথমেই দেখাবে
- **Liquidity Pool Section** - USDT + Token side-by-side
- **Quick Buttons** - 25%, 50%, 75%, Max
- **User Balance Display** - USDT + Token balance

#### নতুন State:
```typescript
const [pool, setPool] = useState<BotPool | null>(null);
const [userBalance, setUserBalance] = useState(0);
const [userTokenBalance, setUserTokenBalance] = useState(0);
const [usdtAmount, setUsdtAmount] = useState("");
const [tokenAmount, setTokenAmount] = useState("");
const [botPL, setBotPL] = useState({ sold: 0, bought: 0, trades: 0 });
const [activeBots, setActiveBots] = useState(0);
const [totalBots, setTotalBots] = useState(8);
```

#### নতুন Interface:
```typescript
interface BotPool {
  id: string;
  token_id: string;
  usdt_balance: number;
  token_balance: number;  // Token pool balance
  total_deposited: number;
  total_withdrawn: number;
}
```

#### নতুন Handler Functions:
```typescript
// Token deposit
const handleDepositToken = async () => {
  const amt = parseFloat(tokenAmount);
  if (!amt || amt <= 0 || amt > userTokenBalance) {
    toast({ title: "Invalid amount", variant: "destructive" });
    return;
  }

  const { data, error } = await supabase.functions.invoke("token-admin", {
    body: { action: "deposit_token", token_id: token.id, amount: amt }
  });
  
  if (error || data?.error) throw new Error(data?.error || error);
  toast({ title: `Deposited ${amt} ${token.symbol}` });
  setTokenAmount("");
  loadData();
};

// Token withdraw
const handleWithdrawToken = async () => {
  const amt = parseFloat(tokenAmount);
  if (!amt || amt <= 0 || amt > (pool?.token_balance || 0)) {
    toast({ title: "Invalid amount", variant: "destructive" });
    return;
  }

  const { data, error } = await supabase.functions.invoke("token-admin", {
    body: { action: "withdraw_token", token_id: token.id, amount: amt }
  });
  
  if (error || data?.error) throw new Error(data?.error || error);
  toast({ title: `Withdrew ${amt} ${token.symbol}` });
  setTokenAmount("");
  loadData();
};
```

---

## Before vs After Comparison

| Feature | আগে | পরে |
|---------|------|-----|
| **নতুন Token Pool** | init-trading invoke (pool তৈরি হয় না) | সরাসরি bot_pools + 8 bots |
| **Token Deposit** | ❌ নেই | ✅ Holdings থেকে Pool |
| **Token Withdraw** | ❌ নেই | ✅ Pool থেকে Holdings |
| **UI Layout** | 3 tabs, 900 lines | 2 sections, ~350 lines |
| **P/L Display** | একটি section এ | প্রধান focus, top এ |

---

## Files to Modify

| File | Changes |
|------|---------|
| `supabase/functions/approve-token-request/index.ts` | Direct bot_pools + market_maker_bots creation |
| `supabase/functions/token-admin/index.ts` | Add `deposit_token` and `withdraw_token` actions |
| `src/components/trading/TokenAdminModal.tsx` | Complete rewrite with simplified UI |

---

## Technical Notes

### Bot Pool Auto-Creation Flow
```text
Token Request Approved
  │
  ├─► tokens table এ insert
  │
  ├─► bot_pools table এ insert (USDT + Token balance)
  │
  └─► market_maker_bots table এ 8 bots insert (linked to pool)
```

### Token Admin Actions
```text
Owner Actions:
├─► deposit_pool (USDT)    → profiles.balance → bot_pools.usdt_balance
├─► withdraw_pool (USDT)   → bot_pools.usdt_balance → profiles.balance
├─► deposit_token (NEW)    → holdings.amount → bot_pools.token_balance
└─► withdraw_token (NEW)   → bot_pools.token_balance → holdings.amount
```

