
# Full Control Command Center - Implementation Plan

## Executive Summary
আপনার Currency Exchanger Admin Portal কে একটি Bloomberg Terminal-স্তরের Professional Command Center এ আপগ্রেড করা হবে। এতে থাকবে Sidebar Navigation, User Management, Gateway CRUD, Rate Engine, Site Settings, এবং Comprehensive Analytics।

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                     FULL CONTROL COMMAND CENTER                                      │
├──────────────┬──────────────────────────────────────────────────────────────────────┤
│              │                                                                       │
│  SIDEBAR     │   MAIN CONTENT AREA                                                  │
│  ──────────  │   ──────────────────────────────────────────────────────────────     │
│              │                                                                       │
│  ▶ Overview  │   [Dynamic content based on sidebar selection]                       │
│              │                                                                       │
│  ▼ Orders    │   ┌─────────────────────────────────────────────────────────────┐   │
│    • All     │   │  DATA TABLE with Search, Sort, Pagination                   │   │
│    • Pending │   │  ─────────────────────────────────────────────────────────  │   │
│    • Done    │   │  ID │ User │ Type │ Amount │ TxID │ Status │ Actions        │   │
│    • Rejected│   │  ─────────────────────────────────────────────────────────  │   │
│              │   │  ...rows with inline actions...                              │   │
│  ▼ Users     │   └─────────────────────────────────────────────────────────────┘   │
│    • All     │                                                                       │
│    • KYC     │   [Click User → User Profile Modal]                                  │
│    • Banned  │   ┌─────────────────────────────────────────────────────────────┐   │
│              │   │  👤 USER PROFILE                                             │   │
│  ▼ Finance   │   │  Balance: ৳12,500  │  Lifetime: ৳150,000  │  Trades: 47    │   │
│    • Gateways│   │  ─────────────────────────────────────────────────────────  │   │
│    • Reserves│   │  [+৳ Add Balance]  [−৳ Deduct]  [🧊 Freeze]  [🚫 Ban]      │   │
│    • Profit  │   └─────────────────────────────────────────────────────────────┘   │
│              │                                                                       │
│  ▶ Rates     │                                                                       │
│              │                                                                       │
│  ▶ Settings  │                                                                       │
│    • Notice  │                                                                       │
│    • Maint.  │                                                                       │
│              │                                                                       │
│  ▶ Matcher   │                                                                       │
│              │                                                                       │
└──────────────┴──────────────────────────────────────────────────────────────────────┘
```

---

## Phase 1: Database Schema Updates

### 1.1 New Tables

**payment_gateways** - Gateway CRUD Management
```sql
CREATE TABLE payment_gateways (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,                    -- "Bkash Personal"
  gateway_type TEXT NOT NULL,            -- "bkash", "nagad", "binance", "bank"
  account_number TEXT,                   -- "017XXXXXXXX"
  account_name TEXT,                     -- Account holder name
  is_active BOOLEAN DEFAULT true,        -- ON/OFF toggle
  daily_limit NUMERIC DEFAULT 0,
  daily_used NUMERIC DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

**exchange_rates** - Live Rate Management with Realtime
```sql
CREATE TABLE exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  currency_pair TEXT NOT NULL UNIQUE,    -- "USD_BDT", "USDT_BDT"
  buy_rate NUMERIC NOT NULL,
  sell_rate NUMERIC NOT NULL,
  is_active BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id)
);

-- Enable realtime for instant frontend updates
ALTER PUBLICATION supabase_realtime ADD TABLE exchange_rates;
```

### 1.2 Admin Settings Keys (Existing Table)

Use `admin_settings` table for:
- `maintenance_mode`: `{ "enabled": false, "message": "..." }`
- `global_notice`: `{ "text": "...", "type": "info|warning|danger", "enabled": true }`
- `faq_items`: `[{ "q": "...", "a": "..." }]`

### 1.3 RLS Policies

```sql
-- payment_gateways: Admin only
CREATE POLICY "Admin only" ON payment_gateways
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- exchange_rates: Public read, Admin write
CREATE POLICY "Public can read active rates" ON exchange_rates
  FOR SELECT TO authenticated
  USING (is_active = true);

CREATE POLICY "Admin can manage rates" ON exchange_rates
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
```

---

## Phase 2: New File Structure

```
src/components/admin/
├── AdminCommandCenter.tsx      ← Main Layout with Sidebar (REWRITE)
├── AdminSidebar.tsx            ← Collapsible Sidebar Navigation
├── sections/
│   ├── OverviewSection.tsx     ← Stats + Charts Dashboard
│   ├── OrdersSection.tsx       ← All/Pending/Done/Rejected filters
│   ├── UsersSection.tsx        ← User list + search
│   ├── GatewaysSection.tsx     ← Gateway CRUD
│   ├── RatesSection.tsx        ← Live Rate Editor
│   ├── ReservesSection.tsx     ← Fiat/Crypto reserves
│   ├── ProfitSection.tsx       ← Profit Log
│   └── SettingsSection.tsx     ← Notice + Maintenance
├── modals/
│   ├── UserProfileModal.tsx    ← User details + Balance adjust
│   └── GatewayFormModal.tsx    ← Add/Edit gateway
├── components/
│   ├── AdminDataTable.tsx      ← Reusable data table
│   ├── CopyButton.tsx          ← Copy to clipboard utility
│   └── MaintenanceSwitch.tsx   ← Big red toggle
└── hooks/
    ├── useAdminAudit.ts        ← Log admin actions
    ├── useGateways.ts          ← Gateway CRUD hooks
    └── useAdminSettings.ts     ← Settings management
```

---

## Phase 3: Feature Implementation

### 3.1 Sidebar Navigation (AdminSidebar.tsx)

Using `shadcn/ui` Sidebar component:

```typescript
const menuItems = [
  { icon: LayoutDashboard, label: "Overview", section: "overview" },
  { 
    icon: FileText, 
    label: "Orders", 
    section: "orders",
    subItems: [
      { label: "All Orders", filter: "all" },
      { label: "Pending", filter: "pending" },
      { label: "Completed", filter: "completed" },
      { label: "Rejected", filter: "rejected" },
    ]
  },
  { 
    icon: Users, 
    label: "Users", 
    section: "users",
    subItems: [
      { label: "All Users", filter: "all" },
      { label: "KYC Requests", filter: "kyc" },
      { label: "Banned Users", filter: "banned" },
    ]
  },
  { 
    icon: Wallet, 
    label: "Finance", 
    section: "finance",
    subItems: [
      { label: "Gateways", filter: "gateways" },
      { label: "Reserves", filter: "reserves" },
      { label: "Profit Log", filter: "profit" },
    ]
  },
  { icon: TrendingUp, label: "Rate Engine", section: "rates" },
  { 
    icon: Settings, 
    label: "Site Settings", 
    section: "settings",
    subItems: [
      { label: "Global Notice", filter: "notice" },
      { label: "Maintenance", filter: "maintenance" },
      { label: "FAQs", filter: "faq" },
    ]
  },
  { icon: Zap, label: "TxID Matcher", section: "matcher" },
];
```

### 3.2 Overview Dashboard (OverviewSection.tsx)

**Stats Cards:**
```text
┌─────────────────────────────────────────────────────────────────┐
│  📊 FINANCIAL OVERVIEW                                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐        │
│  │ FIAT RESERVE  │  │ CRYPTO RSRV   │  │ NET PROFIT    │        │
│  │ ৳2,45,00,000  │  │ $12,500       │  │ +৳45,000      │        │
│  │ ↗ +12% today  │  │ 5.2 BTC equiv │  │ (Today)       │        │
│  └───────────────┘  └───────────────┘  └───────────────┘        │
│                                                                  │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐        │
│  │ PENDING       │  │ TOTAL USERS   │  │ ACTIVE NOW    │        │
│  │ 12 Orders     │  │ 1,247         │  │ 89 online     │        │
│  └───────────────┘  └───────────────┘  └───────────────┘        │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │        ORDERS PER HOUR (Recharts Line Graph)            │    │
│  │   ▁▂▄▆█▇▅▃▂▁▂▄▆█▇▅▃▂▁▂▄▆█                               │    │
│  │   00 02 04 06 08 10 12 14 16 18 20 22                   │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Data Sources:**
- Fiat Reserve: `SUM(profiles.balance)`
- Crypto Reserve: `SUM(holdings.amount * tokens.current_price)`
- Net Profit: `SUM(approved deposits) - SUM(approved withdrawals)` (today)
- Orders Per Hour: Group `deposit_requests` + `withdrawal_requests` by hour

### 3.3 Orders Section (OrdersSection.tsx)

**Features:**
- Filter: All / Pending / Completed / Rejected
- Type Filter: Deposit / Withdraw / Swap (future)
- Data Table with columns:
  - Date (sortable)
  - User (email + click for profile)
  - Type (badge: Bkash/Nagad/Binance)
  - Amount (formatted)
  - TxID (truncated + copy button)
  - Status (badge)
  - Actions (Approve/Reject for pending)

**Search:** Filter by TxID, email, or amount

### 3.4 User Profile Modal (UserProfileModal.tsx)

```text
┌─────────────────────────────────────────────────────────────────┐
│  👤 User Profile: john@example.com                       [×]    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  CURRENT BALANCE                                        │    │
│  │  ৳ 12,500.00                                            │    │
│  │                                                          │    │
│  │  ┌──────────────┐  ┌──────────────┐                     │    │
│  │  │ + Add Funds  │  │ - Deduct     │                     │    │
│  │  └──────────────┘  └──────────────┘                     │    │
│  │                                                          │    │
│  │  Amount: [________] Reason: [________________]          │    │
│  │  [Apply Manual Adjustment]                              │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│  📊 STATISTICS                                                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │ Lifetime    │  │ Total       │  │ Member      │              │
│  │ Volume      │  │ Trades      │  │ Since       │              │
│  │ ৳1,50,000   │  │ 47          │  │ Jan 2024    │              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
│                                                                  │
│  📜 RECENT TRANSACTIONS                                          │
│  ────────────────────────────────────────────────────           │
│  Jan 15  Deposit   +৳5,000    Bkash    ✅ Completed             │
│  Jan 14  Withdraw  -৳2,000    Nagad    ✅ Completed             │
│  Jan 10  Deposit   +৳10,000   Binance  ✅ Completed             │
│                                                                  │
│  ⚠️ ACCOUNT ACTIONS                                              │
│  ┌──────────────────┐  ┌──────────────────┐                     │
│  │  🧊 Freeze       │  │  🚫 Ban User     │                     │
│  │  Account         │  │  Permanently     │                     │
│  └──────────────────┘  └──────────────────┘                     │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Manual Balance Adjustment Logic:**
```typescript
const adjustBalance = async (userId: string, amount: number, reason: string) => {
  // 1. Update profile balance
  await supabase.rpc('adjust_user_balance', { 
    p_user_id: userId, 
    p_amount: amount // positive = add, negative = deduct
  });
  
  // 2. Log to audit
  await supabase.from('admin_audit_logs').insert({
    admin_id: currentUser.id,
    action_type: 'manual_balance_adjust',
    target_table: 'profiles',
    target_id: userId,
    old_value: { balance: oldBalance },
    new_value: { balance: oldBalance + amount, reason }
  });
  
  // 3. Create notification for user
  await supabase.from('notifications').insert({
    user_id: userId,
    type: 'balance_adjustment',
    title: amount > 0 ? 'Balance Added' : 'Balance Deducted',
    message: `${formatCurrency(Math.abs(amount))} has been ${amount > 0 ? 'added to' : 'deducted from'} your account.`
  });
};
```

### 3.5 Gateway Manager (GatewaysSection.tsx)

```text
┌─────────────────────────────────────────────────────────────────┐
│  💳 PAYMENT GATEWAYS                              [+ Add New]    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ 🟢 ACTIVE                                                  │  │
│  │                                                            │  │
│  │ ┌──────────────────────────────────────────────────────┐  │  │
│  │ │ Bkash Personal                         [🔄] [✏️] [🗑️]│  │  │
│  │ │ 017XXXXXXXX - Md. Karim                             │  │  │
│  │ │ Daily: ৳45,000 / ৳1,00,000  [━━━━━▓▓▓▓▓] 45%       │  │  │
│  │ └──────────────────────────────────────────────────────┘  │  │
│  │                                                            │  │
│  │ ┌──────────────────────────────────────────────────────┐  │  │
│  │ │ Nagad Agent                            [🔄] [✏️] [🗑️]│  │  │
│  │ │ 018XXXXXXXX - Agent Rahim                           │  │  │
│  │ │ Daily: ৳12,000 / ৳50,000   [━━▓▓▓▓▓▓▓▓] 24%        │  │  │
│  │ └──────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ 🔴 INACTIVE                                                │  │
│  │                                                            │  │
│  │ ┌──────────────────────────────────────────────────────┐  │  │
│  │ │ Binance Wallet                         [🔄] [✏️] [🗑️]│  │  │
│  │ │ 0x1234...abcd                                       │  │  │
│  │ │ ⚠️ Limit reached - Auto disabled                     │  │  │
│  │ └──────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Gateway Form Modal:**
- Name (text)
- Type (dropdown: Bkash/Nagad/Bank/Binance)
- Account Number
- Account Name
- Daily Limit
- Active toggle

### 3.6 Rate Engine (RatesSection.tsx)

```text
┌─────────────────────────────────────────────────────────────────┐
│  💱 LIVE RATE ENGINE                      Last sync: 2s ago 🟢  │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ USD / BDT                                         [Active]│  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │                                                            │  │
│  │  BUY RATE (Admin buys)      SELL RATE (Admin sells)       │  │
│  │  ┌─────────────────────┐    ┌─────────────────────┐       │  │
│  │  │   ৳ [119.50]        │    │   ৳ [120.50]        │       │  │
│  │  └─────────────────────┘    └─────────────────────┘       │  │
│  │                                                            │  │
│  │  Spread: ৳1.00 (0.83%)                                    │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ USDT / BDT                                        [Active]│  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │                                                            │  │
│  │  BUY RATE                   SELL RATE                      │  │
│  │  ┌─────────────────────┐    ┌─────────────────────┐       │  │
│  │  │   ৳ [118.00]        │    │   ৳ [119.00]        │       │  │
│  │  └─────────────────────┘    └─────────────────────┘       │  │
│  │                                                            │  │
│  │  Spread: ৳1.00 (0.85%)                                    │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  [💾 Save All Changes]                                           │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Realtime Broadcast:**
- Changes saved to `exchange_rates` table
- Frontend subscribes via Supabase Realtime
- All users see updated rates instantly

### 3.7 Site Settings (SettingsSection.tsx)

**Global Notice Board:**
```text
┌─────────────────────────────────────────────────────────────────┐
│  📢 GLOBAL NOTICE                                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  [✓] Enable Notice                                               │
│                                                                  │
│  Type: [ⓘ Info ▼] [⚠️ Warning] [🚨 Danger]                       │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ ⚠️ Low Bkash balance! Processing may be delayed.          │  │
│  │                                                            │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  [Preview]  [Save & Broadcast]                                   │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Maintenance Mode:**
```text
┌─────────────────────────────────────────────────────────────────┐
│  🚧 MAINTENANCE MODE                                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│                    ┌─────────────────┐                          │
│                    │                 │                          │
│                    │   [  OFF  ]     │  ← Big Toggle Switch     │
│                    │                 │                          │
│                    └─────────────────┘                          │
│                                                                  │
│  ⚠️ Turning this ON will:                                       │
│  • Show maintenance page to all users                           │
│  • Block all transactions                                       │
│  • Only admins can access the site                              │
│                                                                  │
│  Custom Message:                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ System maintenance in progress. Back in 30 minutes.       │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Phase 4: Database Functions

### 4.1 Manual Balance Adjustment Function

```sql
CREATE OR REPLACE FUNCTION adjust_user_balance(
  p_user_id UUID,
  p_amount NUMERIC,
  p_admin_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_balance NUMERIC;
  v_new_balance NUMERIC;
BEGIN
  -- Verify admin role
  IF NOT public.has_role(p_admin_id, 'admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;
  
  -- Get current balance
  SELECT balance INTO v_old_balance FROM profiles WHERE id = p_user_id;
  
  IF v_old_balance IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found');
  END IF;
  
  -- Calculate new balance
  v_new_balance := v_old_balance + p_amount;
  
  -- Prevent negative balance
  IF v_new_balance < 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;
  
  -- Update balance
  UPDATE profiles SET balance = v_new_balance WHERE id = p_user_id;
  
  -- Log audit
  INSERT INTO admin_audit_logs (admin_id, action_type, target_table, target_id, old_value, new_value)
  VALUES (
    p_admin_id, 
    'manual_balance_adjust', 
    'profiles', 
    p_user_id::text,
    jsonb_build_object('balance', v_old_balance),
    jsonb_build_object('balance', v_new_balance, 'reason', p_reason, 'adjustment', p_amount)
  );
  
  RETURN jsonb_build_object(
    'success', true, 
    'old_balance', v_old_balance,
    'new_balance', v_new_balance
  );
END;
$$;
```

### 4.2 User Statistics Function

```sql
CREATE OR REPLACE FUNCTION get_user_stats(p_user_id UUID)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'lifetime_deposits', COALESCE((
      SELECT SUM(amount) FROM deposit_requests 
      WHERE user_id = p_user_id AND status = 'approved'
    ), 0),
    'lifetime_withdrawals', COALESCE((
      SELECT SUM(amount) FROM withdrawal_requests 
      WHERE user_id = p_user_id AND status = 'approved'
    ), 0),
    'total_trades', (
      SELECT COUNT(*) FROM deposit_requests WHERE user_id = p_user_id
    ) + (
      SELECT COUNT(*) FROM withdrawal_requests WHERE user_id = p_user_id
    ),
    'member_since', (SELECT created_at FROM profiles WHERE id = p_user_id),
    'is_restricted', EXISTS (
      SELECT 1 FROM user_restrictions 
      WHERE user_id = p_user_id AND is_active = true
    )
  );
$$;
```

---

## Phase 5: Visual Design (Dark Bloomberg Terminal Style)

**Color Palette:**
```css
/* Terminal-inspired dark theme */
--admin-bg: 220 20% 6%;           /* Deep navy black */
--admin-card: 220 15% 10%;        /* Slightly lighter */
--admin-border: 220 10% 18%;      /* Subtle borders */
--admin-accent: 142 76% 36%;      /* Green for success */
--admin-danger: 0 84% 55%;        /* Red for danger */
--admin-warning: 45 93% 47%;      /* Amber for warnings */
--admin-text: 220 10% 98%;        /* White text */
--admin-muted: 220 10% 50%;       /* Muted text */
```

**Typography:**
- Monospace fonts for numbers/data
- Clear hierarchy with bold headers
- High contrast for readability

---

## Files to Create/Modify

| File | Action | Purpose |
|------|--------|---------|
| `AdminCommandCenter.tsx` | **Create** | Main layout with sidebar |
| `AdminSidebar.tsx` | **Create** | Collapsible navigation |
| `sections/OverviewSection.tsx` | **Create** | Dashboard stats |
| `sections/OrdersSection.tsx` | **Create** | Order management |
| `sections/UsersSection.tsx` | **Create** | User management |
| `sections/GatewaysSection.tsx` | **Create** | Gateway CRUD |
| `sections/RatesSection.tsx` | **Create** | Rate editor |
| `sections/ReservesSection.tsx` | **Create** | Financial reserves |
| `sections/SettingsSection.tsx` | **Create** | Site settings |
| `modals/UserProfileModal.tsx` | **Create** | User profile + balance adjust |
| `modals/GatewayFormModal.tsx` | **Create** | Gateway form |
| `components/AdminDataTable.tsx` | **Create** | Reusable data table |
| `components/CopyButton.tsx` | **Create** | Copy utility |
| `hooks/useAdminAudit.ts` | **Create** | Audit logging |
| `hooks/useGateways.ts` | **Create** | Gateway hooks |
| `hooks/useAdminSettings.ts` | **Create** | Settings hooks |
| Database Migration | **Create** | New tables + functions |

---

## Security Checklist

| Feature | Protection |
|---------|------------|
| All routes | `has_role(auth.uid(), 'admin')` check |
| Balance adjustment | RPC function with admin verification |
| Rate updates | RLS policy on `exchange_rates` |
| Gateway CRUD | RLS policy on `payment_gateways` |
| Audit logs | Insert-only, no delete allowed |
| Settings | RLS policy on `admin_settings` |

---

## Technical Notes

1. **Code Splitting:** Admin panel lazy loaded (already implemented in current code)
2. **No new dependencies:** Using existing shadcn/ui, recharts, lucide-react
3. **Realtime:** exchange_rates table enabled for real-time sync
4. **Server-side pagination:** 20 items per page for large datasets
5. **Audit Trail:** Every admin action logged with before/after states
