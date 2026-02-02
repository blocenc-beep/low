
# Admin Liquidity Injection System - Implementation Plan

## সমস্যা বিশ্লেষণ

বর্তমানে token-admin edge function শুধু টোকেন owner-দের জন্য কাজ করে (`tokenData.creator_id !== userId` চেক আছে)। Admin-দের যেকোনো টোকেনে লিকুইডিটি ইনজেক্ট করার ক্ষমতা নেই।

## প্রস্তাবিত সমাধান

### 1. নতুন Edge Function: `admin-liquidity-inject`

এই ফাংশন Admin-দের জন্য যেকোনো টোকেনে USDT এবং Token liquidity inject করতে দেবে।

**Features:**
- Admin role verification
- Token selection
- USDT amount input
- Token amount input  
- Automatic bot allocation (সমান ভাগে বটদের মধ্যে ভাগ করা)
- Pool এবং Bot balance update

### 2. নতুন Admin Tab: "Liquidity Control"

BotControlTab-এ অথবা আলাদা একটি section যেখানে Admin:
- Token dropdown থেকে টোকেন সিলেক্ট করতে পারবে
- USDT amount ইনপুট দিতে পারবে
- Token amount ইনপুট দিতে পারবে
- "Inject Liquidity" বাটনে ক্লিক করে liquidity inject করতে পারবে

---

## Technical Implementation

### File 1: `supabase/functions/admin-liquidity-inject/index.ts` (নতুন)

```typescript
// Key Logic:
serve(async (req) => {
  // 1. Admin role check
  const { data: adminRole } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();
  
  if (!adminRole) {
    return error('Unauthorized - Admin only');
  }

  // 2. Get or create bot pool for token
  let pool = await getOrCreatePool(token_id);

  // 3. Update pool balances
  await supabase.from('bot_pools').update({
    usdt_balance: pool.usdt_balance + usdt_amount,
    token_balance: (pool.token_balance || 0) + token_amount,
    total_deposited: pool.total_deposited + usdt_amount
  });

  // 4. Get all bots for this token
  const { data: bots } = await supabase
    .from('market_maker_bots')
    .select('*')
    .eq('token_id', token_id);

  // 5. Allocate equally among bots
  if (bots && bots.length > 0) {
    const usdtPerBot = usdt_amount / bots.length;
    const tokenPerBot = token_amount / bots.length;
    
    for (const bot of bots) {
      await supabase.from('market_maker_bots').update({
        usdt_balance: (bot.usdt_balance || 0) + usdtPerBot,
        token_balance: (bot.token_balance || 0) + tokenPerBot
      }).eq('id', bot.id);
    }
  }

  // 6. Log transaction
  await supabase.from('bot_pool_transactions').insert({
    pool_id: pool.id,
    transaction_type: 'admin_inject',
    amount: usdt_amount,
    description: `Admin injected $${usdt_amount} USDT + ${token_amount} tokens`
  });

  return success({ injected_usdt, injected_tokens, bots_funded: bots.length });
});
```

### File 2: `src/components/admin/tabs/BotControlTab.tsx` (Edit)

BotControlTab-এ একটি নতুন "Inject Liquidity" section যোগ করা হবে:

```typescript
// New State
const [tokens, setTokens] = useState<Token[]>([]);
const [selectedTokenId, setSelectedTokenId] = useState<string>("");
const [injectUsdtAmount, setInjectUsdtAmount] = useState<string>("");
const [injectTokenAmount, setInjectTokenAmount] = useState<string>("");
const [injecting, setInjecting] = useState(false);

// Load tokens on mount
useEffect(() => {
  loadTokens();
}, []);

// Inject function
const injectLiquidity = async () => {
  if (!selectedTokenId || (!injectUsdtAmount && !injectTokenAmount)) {
    toast.error("Select token and enter amounts");
    return;
  }

  setInjecting(true);
  try {
    const { data, error } = await supabase.functions.invoke('admin-liquidity-inject', {
      body: {
        token_id: selectedTokenId,
        usdt_amount: parseFloat(injectUsdtAmount) || 0,
        token_amount: parseFloat(injectTokenAmount) || 0
      }
    });

    if (error) throw error;
    
    toast.success(`Injected $${data.injected_usdt} + ${data.injected_tokens} tokens to ${data.bots_funded} bots`);
    loadData(); // Refresh bot data
    setInjectUsdtAmount("");
    setInjectTokenAmount("");
  } catch (err) {
    toast.error("Failed to inject liquidity");
  } finally {
    setInjecting(false);
  }
};
```

### UI Component (BotControlTab-এ যোগ হবে):

```text
┌──────────────────────────────────────────────────┐
│  💧 Inject Liquidity                             │
├──────────────────────────────────────────────────┤
│  Token: [Select Token ▾]                         │
│                                                  │
│  ┌─────────────────┐  ┌─────────────────┐       │
│  │ USDT Amount     │  │ Token Amount    │       │
│  │ $ [_________]   │  │ [_________]     │       │
│  └─────────────────┘  └─────────────────┘       │
│                                                  │
│  [🚀 Inject to Bots]                            │
│                                                  │
│  ℹ️ Amount will be equally split among all      │
│     active bots for the selected token          │
└──────────────────────────────────────────────────┘
```

---

## Flow Diagram

```text
Admin Panel                    Edge Function                  Database
    │                              │                              │
    │  1. Select Token             │                              │
    │  2. Enter USDT amount        │                              │
    │  3. Enter Token amount       │                              │
    │  4. Click "Inject"           │                              │
    │──────────────────────────────>                              │
    │                              │                              │
    │                    5. Verify Admin Role                     │
    │                              │──────────────────────────────>
    │                              │<─────────── admin confirmed ──
    │                              │                              │
    │                    6. Get/Create bot_pool                   │
    │                              │──────────────────────────────>
    │                              │<───────────── pool data ──────
    │                              │                              │
    │                    7. Update pool balance                   │
    │                              │──────────────────────────────>
    │                              │                              │
    │                    8. Get all bots for token                │
    │                              │──────────────────────────────>
    │                              │<──────────── bots list ───────
    │                              │                              │
    │                    9. Update each bot balance               │
    │                              │──────────────────────────────>
    │                              │                              │
    │                    10. Log transaction                      │
    │                              │──────────────────────────────>
    │                              │                              │
    │<────────── success response ─┤                              │
    │                              │                              │
```

---

## Changes Summary

| File | Change Type | Description |
|------|-------------|-------------|
| `supabase/functions/admin-liquidity-inject/index.ts` | **Create** | Admin-only edge function for liquidity injection |
| `supabase/config.toml` | **Edit** | Add new function config with `verify_jwt = false` |
| `src/components/admin/tabs/BotControlTab.tsx` | **Edit** | Add Liquidity Inject UI section |

---

## Security Considerations

1. **Admin-only Access**: Edge function will verify `user_roles` table for admin role
2. **Input Validation**: Amount must be > 0
3. **Audit Logging**: All injections logged in `bot_pool_transactions` table
4. **No User Balance Deduction**: This is platform injection, not from admin's personal balance

---

## Expected Behavior

এই changes-এর পরে:
- Admin Control Center-এ "Bot Control" ট্যাবে "Inject Liquidity" section দেখা যাবে
- Admin যেকোনো টোকেন সিলেক্ট করে USDT এবং Token inject করতে পারবে
- Inject করা amount সমানভাবে সব bot-এর মধ্যে ভাগ হয়ে যাবে
- Pool balance এবং Bot balance উভয়ই আপডেট হবে
- Transaction log রাখা হবে
