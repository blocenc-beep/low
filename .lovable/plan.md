
# Admin Dashboard UI/UX Overhaul + Complete Control Center

## Overview
পুরো Admin Dashboard এর UI/UX completely redesign করা হবে professional, minimal এবং powerful interface দিয়ে। সাথে Mining, Savings, Loans সব features এর full admin control add করা হবে এবং TxID Matcher এ File Upload (Text/Excel) support add হবে।

---

## Phase 1: Enhanced TxID Matcher with File Upload

### 1.1 নতুন Features

```
┌─────────────────────────────────────────────────────────────────┐
│  🔍 TxID Matcher                                     [History]  │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ Search TxID or Amount...                            🔍  │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │         Drop TXT/Excel file here or click to upload      │    │
│  │                   📄 .txt  📊 .xlsx  📑 .csv            │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ── OR paste manually ──                                        │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ TXN12345, 5000                                           │   │
│  │ TXN67890, 10000                                          │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  [🔍 Scan & Match]                                               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 File Upload Logic

**Supported Formats:**
- `.txt` - Line by line parsing (TxID, Amount)
- `.csv` - Comma separated values
- `.xlsx` - Excel file (using SheetJS library)

**Excel Parsing:**
```typescript
// Read Excel columns: TxID (A), Amount (B)
const parseExcelFile = async (file: File) => {
  const XLSX = await import('xlsx');
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  
  return rows.map(row => ({
    txId: String(row[0]).trim(),
    amount: parseFloat(String(row[1]).replace(/[৳$,]/g, ''))
  })).filter(r => r.txId && r.amount > 0);
};
```

### 1.3 Match History Section

- সব matched/rejected deposits এর history
- Search by TxID, user email, amount
- Date filter
- Export to CSV option

---

## Phase 2: Complete Admin Dashboard Redesign

### 2.1 নতুন Navigation Structure

```
┌─────────────────────────────────────────────────────────────────┐
│  ← Control Center                                    [Refresh]  │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐              │
│  │ 💰  │ │ 📤  │ │ ⚡  │ │ 🏦  │ │ 💳  │ │ ⛏️  │              │
│  │Deps │ │With │ │Match│ │Save │ │Loan │ │Mine │              │
│  └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └─────┘              │
└─────────────────────────────────────────────────────────────────┘
```

**6 Tabs:**
1. **Deposits** - Deposit requests management
2. **Withdrawals** - Withdrawal requests management  
3. **Matcher** - TxID auto-matching with file upload
4. **Savings** - All savings deposits control
5. **Loans** - All active loans control
6. **Mining** - Mining/Investment queue control

### 2.2 Premium UI Design

**Design Elements:**
- Dark glassmorphism cards
- Subtle gradients
- Smooth animations
- Compact information density
- One-click actions
- Real-time stats

---

## Phase 3: Savings Admin Tab

### 3.1 Features

```
┌─────────────────────────────────────────────────────────────────┐
│  SAVINGS OVERVIEW                                               │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Total Locked │  │  Active      │  │  Total       │          │
│  │   $45,000    │  │   12         │  │  Earned      │          │
│  │              │  │   Deposits   │  │   $1,250     │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
├─────────────────────────────────────────────────────────────────┤
│  🔍 Search user or ID...                                        │
├─────────────────────────────────────────────────────────────────┤
│  Active Deposits                                                │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ user@email.com │ $5,000 │ 90 Days │ 6% APY │ Ends: Mar 1  │  │
│  │                          [Force Unlock] [Adjust Rate]     │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Admin Actions
- **View all savings deposits** with user info
- **Force unlock** - Early release without penalty
- **Adjust APY** - Change interest rate for specific deposit
- **Cancel deposit** - Return amount to user
- **Edit end date** - Extend or shorten lock period

---

## Phase 4: Loans Admin Tab

### 4.1 Features

```
┌─────────────────────────────────────────────────────────────────┐
│  LOANS OVERVIEW                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Total Lent   │  │  Active      │  │  Interest    │          │
│  │   $25,000    │  │   8          │  │  Earned      │          │
│  │              │  │   Loans      │  │   $850       │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
├─────────────────────────────────────────────────────────────────┤
│  Active Loans                                                   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ user@email.com │ $1,000 Loan │ Health: 85%                │  │
│  │ Collateral: $1,333 │ Due: Feb 15 │ 12% APR                │  │
│  │                [Mark Repaid] [Force Liquidate] [Extend]   │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Admin Actions
- **View all active loans** with health status
- **Mark as repaid** - Manually mark loan as paid
- **Force liquidate** - Seize collateral immediately
- **Extend due date** - Give more time to user
- **Adjust rate** - Change APR for specific loan
- **Cancel loan** - Forgive loan and return collateral

---

## Phase 5: Mining/Investment Queue Admin Tab

### 5.1 Features

```
┌─────────────────────────────────────────────────────────────────┐
│  MINING POOL OVERVIEW                                           │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Pool Balance │  │  Active      │  │  Total       │          │
│  │   $12,500    │  │   15         │  │  Hashrate    │          │
│  │              │  │   Miners     │  │   850 TH/s   │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
├─────────────────────────────────────────────────────────────────┤
│  Investment Queue                                               │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ #1 │ user@email.com │ $1,000 │ Target: $1,700            │  │
│  │     Paid: $500 (29%) │ Status: Active                     │  │
│  │                     [Force Complete] [Cancel] [Edit]      │  │
│  └───────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ #2 │ jane@email.com │ $500 │ Target: $750                │  │
│  │     Paid: $0 (0%) │ Status: Pending                       │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Admin Actions
- **View investment queue** - All pending investments
- **Force complete** - Mark as fully paid immediately
- **Add payout** - Manually add earnings
- **Cancel investment** - Refund user
- **Reorder queue** - Change queue positions
- **Adjust target** - Change payout target

---

## Phase 6: UI/UX Improvements

### 6.1 Design System

**Colors:**
- Primary: Blue gradient
- Success: Green gradient  
- Warning: Yellow/Amber
- Danger: Red gradient
- Background: Dark with glassmorphism

**Components:**
- Compact stat cards with icons
- Inline action buttons
- Smooth hover states
- Search with real-time filter
- Collapsible sections

### 6.2 History Section Enhancement

```
┌─────────────────────────────────────────────────────────────────┐
│  HISTORY                                     [Search] [Export]  │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ 🔍 Search TxID, email, amount...                         │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ ✓ +$5,000 │ john@email.com │ TXN123... │ 5 min ago       │  │
│  │   Done via Matcher                                        │  │
│  └───────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ ✗ -$1,000 │ jane@email.com │ Withdrawal │ 2 hours ago    │  │
│  │   Cancelled - Amount mismatch                             │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Technical Implementation

### New Files to Create

| File | Purpose |
|------|---------|
| `src/components/admin/tabs/SavingsTab.tsx` | Savings deposits management |
| `src/components/admin/tabs/LoansTab.tsx` | Loans management |
| `src/components/admin/tabs/MiningTab.tsx` | Mining queue management |
| `src/components/admin/components/FileUploader.tsx` | Drag & drop file upload |
| `src/components/admin/components/DataTable.tsx` | Reusable admin table |
| `src/components/admin/components/StatCard.tsx` | Compact stat card |

### Dependencies to Install

```json
{
  "xlsx": "^0.18.5"
}
```
(For Excel file parsing)

### Enhanced TxIdMatcherTab

```typescript
// File upload handler
const handleFileUpload = async (file: File) => {
  const extension = file.name.split('.').pop()?.toLowerCase();
  
  if (extension === 'xlsx' || extension === 'xls') {
    const XLSX = await import('xlsx');
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
    // Parse rows to BankTransaction[]
  } else if (extension === 'txt' || extension === 'csv') {
    const text = await file.text();
    // Parse text using existing parseBankData()
  }
};
```

### Admin Dashboard Layout

```typescript
// 6 tabs with icons
<TabsList className="grid grid-cols-6 h-10">
  <TabsTrigger value="deposits">
    <ArrowDownCircle className="w-4 h-4" />
  </TabsTrigger>
  <TabsTrigger value="withdrawals">
    <ArrowUpCircle className="w-4 h-4" />
  </TabsTrigger>
  <TabsTrigger value="matcher">
    <Zap className="w-4 h-4" />
  </TabsTrigger>
  <TabsTrigger value="savings">
    <PiggyBank className="w-4 h-4" />
  </TabsTrigger>
  <TabsTrigger value="loans">
    <CreditCard className="w-4 h-4" />
  </TabsTrigger>
  <TabsTrigger value="mining">
    <Pickaxe className="w-4 h-4" />
  </TabsTrigger>
</TabsList>
```

---

## Summary

| Feature | Description |
|---------|-------------|
| **File Upload** | TXT, CSV, Excel support with drag-drop |
| **Search** | Real-time search across all tabs |
| **Savings Control** | Force unlock, adjust APY, cancel |
| **Loans Control** | Mark repaid, liquidate, extend |
| **Mining Control** | Force complete, add payout, cancel |
| **History** | Unified history with matcher logs |
| **UI/UX** | Premium glassmorphism dark theme |
| **Icons** | Compact icon-only tab navigation |

এই plan implement করলে Admin সব কিছু এক জায়গা থেকে control করতে পারবে এবং TxID Matcher এ Excel/Text file upload করে auto-match করতে পারবে!
