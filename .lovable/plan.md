

# Action Buttons → Full Pages Conversion

## সমস্যা বিশ্লেষণ

বর্তমানে Wallet পেজে ৪টা action button আছে - Deposit, Withdraw, Gift, Convert। এগুলো সব Sheet/Modal হিসেবে খোলে যা মোবাইলে:
- স্ক্রিনের উপরে ভেসে থাকে
- স্পেস কম পায়
- User experience ভালো না

**সমাধান:** প্রতিটা action এর জন্য আলাদা full-screen page তৈরি করা যাতে:
- পুরো স্ক্রিন ব্যবহার হয়
- Back button দিয়ে navigate করা যায়
- Mobile-first design হয়

---

## Current vs New Architecture

```text
┌────────────────────────────────────────────────────────────────────┐
│                    CURRENT FLOW (Modal Based)                      │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│   Wallet Page                                                      │
│   ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐                 │
│   │ Deposit │ │Withdraw │ │  Gift   │ │ Convert │                 │
│   └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘                 │
│        ↓           ↓           ↓           ↓                       │
│   ┌─────────────────────────────────────────────────┐              │
│   │          Bottom Sheet Modal (70-85vh)           │  ← Limited  │
│   │   Content squeezed in partial screen space      │     space   │
│   └─────────────────────────────────────────────────┘              │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘

                              ↓ CONVERT TO ↓

┌────────────────────────────────────────────────────────────────────┐
│                    NEW FLOW (Full Page Based)                      │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│   Wallet Page                                                      │
│   ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐                 │
│   │ Deposit │ │Withdraw │ │  Gift   │ │ Convert │                 │
│   └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘                 │
│        ↓           ↓           ↓           ↓                       │
│   ┌────────┐  ┌────────┐  ┌────────┐  ┌────────┐                  │
│   │FullPg  │  │FullPg  │  │FullPg  │  │FullPg  │  ← Full screen  │
│   │Deposit │  │Withdraw│  │ Gift   │  │Convert │     for each    │
│   │  Page  │  │  Page  │  │  Page  │  │  Page  │     action      │
│   └────────┘  └────────┘  └────────┘  └────────┘                  │
│        ↑           ↑           ↑           ↑                       │
│        └───────────┴───────────┴───────────┘                       │
│                    [← Back] button returns to Wallet               │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

---

## Implementation Plan

### Part 1: GiftPage তৈরি করা (নতুন full-screen page)

**File: `src/components/trading/GiftPage.tsx`**

GiftModal এর সব functionality নিয়ে full-screen page তৈরি:

```text
┌─────────────────────────────────────────────────────────────────┐
│  [←]  Gift Center                                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   [ My Collection (12) ]  [ Send Gift ]                         │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  Total Value: $186.40            [ Sell All ]           │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│   COMMON                                                        │
│   ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐                       │
│   │  🌟  │  │  ❤️  │  │  🎂  │  │  💎  │                       │
│   │ x3   │  │ x1   │  │ x2   │  │ x1   │                       │
│   │Sell 1│  │Sell 1│  │Sell 1│  │Sell 1│                       │
│   └──────┘  └──────┘  └──────┘  └──────┘                       │
│                                                                 │
│   RARE                                                          │
│   ┌──────┐  ┌──────┐                                           │
│   │  🚀  │  │  🔥  │    ← Full screen space for gifts         │
│   │ x5   │  │ x2   │                                           │
│   │Sell 1│  │Sell 1│                                           │
│   └──────┘  └──────┘                                           │
│                                                                 │
│   LEGENDARY                                                     │
│   ┌──────┐  ┌──────┐                                           │
│   │  👑  │  │  🦄  │                                           │
│   │ x1   │  │ x1   │                                           │
│   │Sell 1│  │Sell 1│                                           │
│   └──────┘  └──────┘                                           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Key Features:**
- Header with back button
- Full-screen scroll area
- Larger gift cards (better touch targets)
- Tab navigation (Collection / Send)
- Same logic as GiftModal but better UI

---

### Part 2: ConvertPage তৈরি করা (নতুন full-screen page)

**File: `src/components/trading/ConvertPage.tsx`**

ConvertModal এর সব functionality নিয়ে full-screen page তৈরি:

```text
┌─────────────────────────────────────────────────────────────────┐
│  [←]  Convert Assets                                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  FROM                              Balance: $1,234.56   │   │
│   │  ┌──────────────┐  ┌──────────────────────────────┐     │   │
│   │  │  USD ▼       │  │                       500.00 │     │   │
│   │  └──────────────┘  └──────────────────────────────┘     │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│                          ↓                                      │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  TO                                Rate: $1.2345        │   │
│   │  ┌──────────────┐  ┌──────────────────────────────┐     │   │
│   │  │  BTC ▼       │  │                     0.040523 │     │   │
│   │  └──────────────┘  └──────────────────────────────┘     │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  Conversion Fee (0.5%)                     -$2.50       │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │                      [ Convert ]                        │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Key Features:**
- Header with back button
- Large input fields
- Token picker with full list
- Fee breakdown
- Full-screen scroll

---

### Part 3: WalletPage Update

**File: `src/components/trading/WalletPage.tsx`**

পরিবর্তন:
1. Modal states remove করা
2. Page visibility states যোগ করা
3. Button click → Show full page
4. Modals remove করে Pages render করা

```typescript
// Before:
const [depositOpen, setDepositOpen] = useState(false);
const [withdrawOpen, setWithdrawOpen] = useState(false);
const [giftOpen, setGiftOpen] = useState(false);
const [convertOpen, setConvertOpen] = useState(false);

// After:
const [activePage, setActivePage] = useState<"none" | "deposit" | "withdraw" | "gift" | "convert">("none");
```

**Button Click Logic:**
```typescript
const handleClick = () => {
  if (action.id === "deposit") setActivePage("deposit");
  else if (action.id === "withdraw") setActivePage("withdraw");
  else if (action.id === "gift") setActivePage("gift");
  else if (action.id === "convert") setActivePage("convert");
};
```

**Render Logic:**
```typescript
// If a page is active, render it instead of wallet
if (activePage === "deposit") {
  return <DepositPage userId={userId} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
}
if (activePage === "withdraw") {
  return <WithdrawPage userId={userId} balance={balance} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
}
if (activePage === "gift") {
  return <GiftPage userId={userId} userEmail={userEmail} balance={balance} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
}
if (activePage === "convert") {
  return <ConvertPage userId={userId} balance={balance} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
}

// Normal wallet page
return (
  <div className="h-full flex flex-col">
    {/* ... wallet content ... */}
  </div>
);
```

---

### Part 4: File Changes Summary

| File | Action | Description |
|------|--------|-------------|
| `src/components/trading/GiftPage.tsx` | **CREATE** | New full-screen gift page with collection & send tabs |
| `src/components/trading/ConvertPage.tsx` | **CREATE** | New full-screen convert page |
| `src/components/trading/WalletPage.tsx` | **MODIFY** | Replace modal logic with page visibility |
| `src/components/trading/DepositPage.tsx` | Exists | Already full-screen ✓ |
| `src/components/trading/WithdrawPage.tsx` | Exists | Already full-screen ✓ |

---

## UI Flow Comparison

```text
BEFORE (Modal):
───────────────────────────────────────────────────────
User taps "Deposit" → Bottom sheet slides up (70% screen)
                    → Content cramped
                    → Swipe down to close
                    → Sometimes accidental close

AFTER (Full Page):
───────────────────────────────────────────────────────
User taps "Deposit" → Full page slides in (100% screen)
                    → All space available
                    → Clear [← Back] button
                    → No accidental close
                    → Better form inputs
                    → Scrollable history section
```

---

## Mobile UX Benefits

| Feature | Modal (Before) | Full Page (After) |
|---------|----------------|-------------------|
| Screen space | 70-85% | 100% |
| Touch targets | Small | Large |
| Scroll | Limited | Full |
| Keyboard | Obscures content | Proper handling |
| Back navigation | Swipe down | Clear button |
| History section | Cramped | Full list |
| Form inputs | Small | Large comfortable |

---

## Technical Details

### GiftPage Component Structure:
```typescript
interface GiftPageProps {
  userId: string;
  userEmail?: string;
  balance: number;
  onClose: () => void;
  onSuccess?: () => void;
}

export const GiftPage = ({ userId, userEmail, balance, onClose, onSuccess }: GiftPageProps) => {
  // Same state as GiftModal
  // Same functions as GiftModal
  // Different UI - full screen layout
  
  return (
    <div className="fixed inset-0 bg-background z-50 flex flex-col">
      {/* Header with back button */}
      <div className="flex items-center gap-3 p-4 border-b border-border">
        <button onClick={onClose}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Gift Center</h1>
      </div>
      
      {/* Tab navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-full">
          <TabsTrigger value="collection">My Collection</TabsTrigger>
          <TabsTrigger value="send">Send Gift</TabsTrigger>
        </TabsList>
        
        <ScrollArea className="flex-1">
          <TabsContent value="collection">
            {/* Collection grid - larger cards */}
          </TabsContent>
          <TabsContent value="send">
            {/* Send form - larger inputs */}
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </div>
  );
};
```

---

## Result

```text
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│   [Deposit]     [Withdraw]     [Gift]      [Convert]               │
│       ↓             ↓            ↓             ↓                    │
│   ┌─────────┐   ┌─────────┐  ┌─────────┐  ┌─────────┐              │
│   │ [←]     │   │ [←]     │  │ [←]     │  │ [←]     │              │
│   │         │   │         │  │         │  │         │              │
│   │ FULL    │   │ FULL    │  │ FULL    │  │ FULL    │              │
│   │ PAGE    │   │ PAGE    │  │ PAGE    │  │ PAGE    │              │
│   │         │   │         │  │         │  │         │              │
│   │ 100%    │   │ 100%    │  │ 100%    │  │ 100%    │              │
│   │ Screen  │   │ Screen  │  │ Screen  │  │ Screen  │              │
│   │         │   │         │  │         │  │         │              │
│   └─────────┘   └─────────┘  └─────────┘  └─────────┘              │
│                                                                     │
│   ✅ Full screen space                                              │
│   ✅ Large touch targets                                            │
│   ✅ Clear back navigation                                          │
│   ✅ Better keyboard handling                                       │
│   ✅ Complete history view                                          │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

