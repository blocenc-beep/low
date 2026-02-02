
# Admin Dashboard Enhancement Plan

## Problem Analysis

After thoroughly examining the codebase, I've identified the following issues and requirements:

### Issue 1: Withdrawal Requests Not Appearing
**Root Cause:** The code queries `withdrawal_requests` (line 117) but there are TWO withdrawal tables in the database:
- `withdrawal_requests` - has 0 records
- `withdraw_requests` - has 1 pending record

The Excel auto-match function incorrectly references `withdraw_requests` (line 439) while the main fetch uses `withdrawal_requests`. This table name mismatch is causing the visibility issue.

**Solution:** Standardize on `withdraw_requests` (the table with actual data) across all queries.

### Issue 2: Real-time Updates
**Current State:** The `withdrawal_requests` table is published for realtime, but `withdraw_requests` and `deposit_requests` are NOT.

**Solution:** Add realtime publication for the correct tables and implement Supabase realtime subscriptions.

---

## Implementation Plan

### Phase 1: Fix Withdrawal Visibility (Critical)

**Database Migration:**
```sql
-- Add realtime for withdraw_requests and deposit_requests
ALTER PUBLICATION supabase_realtime ADD TABLE public.withdraw_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.deposit_requests;
```

**Code Changes (AdminDashboard.tsx):**
- Change `withdrawal_requests` to `withdraw_requests` in `loadWithdrawRequests()` (line 117)
- Add realtime subscription for both deposit and withdrawal tables
- Implement auto-refresh when new requests arrive

### Phase 2: Token Management Tab (New Feature)

**Create new file: `src/components/admin/tabs/TokensTab.tsx`**

Features:
- List all tokens with current price, volume, status
- Edit token details (name, symbol, price)
- Liquidity controls:
  - Order Book Liquidity slider
  - Volatility Buffer input (0.1% - 5%)
  - Minimum Spread setting
- Save settings to `tokens.algorithm_config` (existing JSONB column)

**UI Components:**
- Token list with search/filter
- Edit modal with form fields
- Sliders for liquidity parameters
- Save/Cancel actions

### Phase 3: Bot Control Center (New Feature)

**Create new file: `src/components/admin/tabs/BotControlTab.tsx`**

This will utilize the existing `market_maker_bots` and `bot_pools` tables:

Features:
- Toggle individual bots ON/OFF (update `status` column)
- Set trading frequency (add to `algorithm_config` or new column)
- View/adjust bot balance and liquidity
- Link to bot pool management

**Database columns already available:**
- `status` (active/inactive)
- `usdt_balance`, `token_balance`
- `auto_funding_enabled`
- `min_usdt_threshold`, `max_funding_request`

**New columns needed (migration):**
```sql
ALTER TABLE market_maker_bots 
ADD COLUMN trading_frequency_seconds INTEGER DEFAULT 30,
ADD COLUMN is_paused BOOLEAN DEFAULT false;
```

### Phase 4: Global User Overview Enhancement

**Enhance existing `UsersTab.tsx`:**

Current implementation shows basic user info. Enhancements:
- Add token holdings summary (from `holdings` table)
- Add total trade count (from `orders` table)
- Add trade history modal
- Add balance across all tokens view

**Data queries needed:**
```sql
-- Get user holdings with token info
SELECT h.*, t.symbol, t.current_price 
FROM holdings h 
JOIN tokens t ON h.token_id = t.id 
WHERE h.user_id = ?;

-- Get user trade count
SELECT COUNT(*) FROM orders WHERE user_id = ?;
```

### Phase 5: UI Consistency

**Apply across all new tabs:**
- Dark theme using existing Tailwind classes (`bg-card`, `border-border`, etc.)
- Mobile: Sticky action buttons, compact cards, 2-column grids
- Desktop: Wide data tables, pinned sidebar navigation
- Consistent loading states using `CubeLoader`
- Toast notifications for all actions

---

## File Changes Summary

| File | Action | Description |
|------|--------|-------------|
| `AdminDashboard.tsx` | Edit | Fix table name, add realtime subscription |
| `TokensTab.tsx` | Create | Token management & liquidity control |
| `BotControlTab.tsx` | Create | Bot toggle, frequency, balance management |
| `UsersTab.tsx` | Edit | Add holdings, trade history |
| Migration | Create | Add columns, realtime publication |

---

## Technical Details

### Realtime Subscription Pattern
```typescript
useEffect(() => {
  const channel = supabase
    .channel('admin-requests')
    .on('postgres_changes', 
      { event: '*', schema: 'public', table: 'withdraw_requests' },
      () => loadWithdrawRequests()
    )
    .on('postgres_changes',
      { event: '*', schema: 'public', table: 'deposit_requests' },
      () => loadDepositRequests()
    )
    .subscribe();

  return () => { supabase.removeChannel(channel); };
}, []);
```

### Token Liquidity Config Structure
```typescript
interface LiquidityConfig {
  orderBookLiquidity: number; // 0-100 scale
  volatilityBuffer: number;   // 0.001 - 0.05 (0.1% - 5%)
  minimumSpread: number;      // 0.001 - 0.02 (0.1% - 2%)
  maxPriceImpact: number;     // 0.01 - 0.10 (1% - 10%)
}
```

### Bot Control Interface
```typescript
interface BotControlSettings {
  isActive: boolean;
  tradingFrequency: number; // seconds between trades
  maxOrderSize: number;
  isPaused: boolean;
}
```

---

## Estimated Scope

- **Phase 1 (Critical Fix):** 1 migration + minor code edit
- **Phase 2 (Token Management):** ~300 lines new component
- **Phase 3 (Bot Control):** ~250 lines new component + migration
- **Phase 4 (User Enhancement):** ~100 lines additions
- **Phase 5 (UI Polish):** Applied throughout

All changes will follow existing patterns in the codebase and use the dark theme UI consistently.
