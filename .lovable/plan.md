
# Gift System - Professional Telegram-Style Redesign

## সমস্যা বিশ্লেষণ

### Current Issues:
1. **Transfer Modal** - শুধু $ amount পাঠানো যায়, কোন emoji gift নেই
2. **ChatBubble Gift** - User ID দিতে হয়, confusing UX
3. **No Inventory** - Received gifts store হয় না, sell করা যায় না
4. **No Visual Appeal** - Telegram এর মত সুন্দর gift selection নেই

---

## Solution: Transform Transfer → Gift System

```text
┌─────────────────────────────────────────────────────────────────────┐
│                    NEW GIFT SYSTEM ARCHITECTURE                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│   WALLET PAGE                                                       │
│   ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐                  │
│   │ Deposit │ │Withdraw │ │  Gift   │ │ Convert │  ◄── RENAMED    │
│   │         │ │         │ │   🎁    │ │         │                  │
│   └─────────┘ └─────────┘ └─────────┘ └─────────┘                  │
│                                ↓                                    │
│   ╔════════════════════════════════════════════════════════════╗   │
│   ║                    GIFT MODAL (Sheet)                       ║   │
│   ╠════════════════════════════════════════════════════════════╣   │
│   ║                                                             ║   │
│   ║   [ My Collection (12) ]  [ Send Gift ]                     ║   │
│   ║                                                             ║   │
│   ║   ┌──────────────────────────────────────────────────────┐  ║   │
│   ║   │     MY GIFT INVENTORY                                │  ║   │
│   ║   │  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                │  ║   │
│   ║   │  │  🌟  │ │  💎  │ │  🔥  │ │  👑  │                │  ║   │
│   ║   │  │ x3   │ │ x1   │ │ x5   │ │ x2   │                │  ║   │
│   ║   │  │ Sell │ │ Sell │ │ Sell │ │ Sell │                │  ║   │
│   ║   │  │$0.80 │ │$4.00 │ │$8.00 │ │$16.0 │                │  ║   │
│   ║   │  └──────┘ └──────┘ └──────┘ └──────┘                │  ║   │
│   ║   │                                                      │  ║   │
│   ║   │  [ Sell All for $186.40 ]                           │  ║   │
│   ║   └──────────────────────────────────────────────────────┘  ║   │
│   ║                                                             ║   │
│   ╚════════════════════════════════════════════════════════════╝   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Part 1: Database Schema

### New Tables:

**1. `gift_items` - Gift Types (Pre-defined gifts)**
```sql
CREATE TABLE gift_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  emoji TEXT NOT NULL,
  name TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  resale_value NUMERIC(10,2) NOT NULL,
  commission_percent NUMERIC(5,2) DEFAULT 20,
  rarity TEXT DEFAULT 'common',
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Insert default gifts (20% commission = 80% resale)
INSERT INTO gift_items (emoji, name, price, resale_value, rarity, sort_order) VALUES
  ('🌟', 'Star', 1.00, 0.80, 'common', 1),
  ('❤️', 'Heart', 2.00, 1.60, 'common', 2),
  ('🎂', 'Cake', 3.00, 2.40, 'common', 3),
  ('💎', 'Diamond', 5.00, 4.00, 'rare', 4),
  ('🚀', 'Rocket', 8.00, 6.40, 'rare', 5),
  ('🔥', 'Fire', 10.00, 8.00, 'rare', 6),
  ('🌈', 'Rainbow', 15.00, 12.00, 'epic', 7),
  ('👑', 'Crown', 20.00, 16.00, 'legendary', 8),
  ('🦄', 'Unicorn', 50.00, 40.00, 'legendary', 9),
  ('💫', 'Cosmic', 100.00, 80.00, 'mythic', 10);

-- RLS Policies
ALTER TABLE gift_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read gifts" ON gift_items FOR SELECT USING (true);
```

**2. `user_gifts` - Gift Inventory**
```sql
CREATE TABLE user_gifts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  gift_item_id UUID NOT NULL REFERENCES gift_items(id),
  sender_id UUID,
  sender_email TEXT,
  quantity INTEGER DEFAULT 1,
  received_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS Policies
ALTER TABLE user_gifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own gifts" ON user_gifts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert gifts" ON user_gifts FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own gifts" ON user_gifts FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own gifts" ON user_gifts FOR DELETE USING (auth.uid() = user_id);
```

**3. `gift_transactions` - Gift History**
```sql
CREATE TABLE gift_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID NOT NULL,
  recipient_id UUID NOT NULL,
  gift_item_id UUID NOT NULL REFERENCES gift_items(id),
  quantity INTEGER DEFAULT 1,
  total_value NUMERIC(10,2) NOT NULL,
  commission NUMERIC(10,2) DEFAULT 0,
  transaction_type TEXT NOT NULL, -- 'send', 'sell'
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE gift_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own transactions" ON gift_transactions 
  FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = recipient_id);
CREATE POLICY "Users can insert transactions" ON gift_transactions 
  FOR INSERT WITH CHECK (auth.uid() = sender_id);
```

---

## Part 2: UI Design - Gift Modal

### Replace TransferModal with GiftModal

**Tab 1: My Collection (Inventory)**
```text
┌─────────────────────────────────────────────────────────────────┐
│  🎁 My Gifts                                                    │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│   Total Value: $186.40                    [ Sell All ]          │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  COMMON                                                 │   │
│   │  ┌────────┐  ┌────────┐  ┌────────┐                    │   │
│   │  │   🌟   │  │   ❤️   │  │   🎂   │    Shimmer        │   │
│   │  │  Star  │  │  Heart │  │  Cake  │    Animation      │   │
│   │  │  x 3   │  │  x 1   │  │  x 2   │                    │   │
│   │  │ ~~~~~~ │  │ ~~~~~~ │  │ ~~~~~~ │  ◄── Subtle glow  │   │
│   │  │ $0.80  │  │ $1.60  │  │ $2.40  │                    │   │
│   │  │ [Sell] │  │ [Sell] │  │ [Sell] │                    │   │
│   │  └────────┘  └────────┘  └────────┘                    │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  RARE                                                   │   │
│   │  ┌────────┐  ┌────────┐                                 │   │
│   │  │   💎   │  │   🔥   │    Purple gradient border      │   │
│   │  │Diamond │  │  Fire  │                                 │   │
│   │  │  x 1   │  │  x 5   │                                 │   │
│   │  │ $4.00  │  │ $8.00  │                                 │   │
│   │  │ [Sell] │  │ [Sell] │                                 │   │
│   │  └────────┘  └────────┘                                 │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Tab 2: Send Gift**
```text
┌─────────────────────────────────────────────────────────────────┐
│  🎁 Send Gift                                                   │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│   Balance: $1,234.56                                            │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  Recipient Email                                        │   │
│   │  ┌─────────────────────────────────────────────────┐    │   │
│   │  │ 👤  user@example.com                      ✓     │    │   │
│   │  └─────────────────────────────────────────────────┘    │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  Select Gift                                            │   │
│   │                                                         │   │
│   │  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │   │
│   │  │ 🌟  │ │ ❤️  │ │ 🎂  │ │ 💎  │ │ 🚀  │          │   │
│   │  │ $1  │ │ $2  │ │ $3  │ │ $5  │ │ $8  │          │   │
│   │  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘          │   │
│   │                                                         │   │
│   │  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │   │
│   │  │ 🔥  │ │ 🌈  │ │ 👑  │ │ 🦄  │ │ 💫  │          │   │
│   │  │ $10 │ │ $15 │ │ $20 │ │ $50 │ │$100 │          │   │
│   │  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘          │   │
│   │                                                  [✓]   │   │
│   │  Selected: 💎 Diamond x1                               │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  Quantity: [ - ] 1 [ + ]                                │   │
│   │                                                         │   │
│   │  Total: $5.00 + $0.10 fee = $5.10                       │   │
│   │                                                         │   │
│   │  [        Send 💎 Diamond        ]                      │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Part 3: Lightweight Animations

### CSS Animations (Pure CSS - No JS overhead)

```css
/* Shimmer effect for gift cards */
@keyframes gift-shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

.gift-card {
  background: linear-gradient(
    90deg, 
    transparent 0%, 
    rgba(255,255,255,0.1) 50%, 
    transparent 100%
  );
  background-size: 200% 100%;
  animation: gift-shimmer 3s infinite;
}

/* Subtle pulse for selected gift */
@keyframes gift-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.02); }
}

.gift-selected {
  animation: gift-pulse 2s ease-in-out infinite;
}

/* Rarity glow effects */
.gift-common { box-shadow: 0 0 8px rgba(148, 163, 184, 0.2); }
.gift-rare { box-shadow: 0 0 12px rgba(168, 85, 247, 0.3); }
.gift-epic { box-shadow: 0 0 16px rgba(236, 72, 153, 0.3); }
.gift-legendary { box-shadow: 0 0 20px rgba(251, 191, 36, 0.4); }
.gift-mythic { 
  box-shadow: 0 0 24px rgba(236, 72, 153, 0.5);
  animation: mythic-glow 2s ease-in-out infinite alternate;
}

@keyframes mythic-glow {
  0% { box-shadow: 0 0 20px rgba(168, 85, 247, 0.5); }
  100% { box-shadow: 0 0 30px rgba(236, 72, 153, 0.6); }
}

/* Float effect on hover */
.gift-card:hover {
  transform: translateY(-2px);
  transition: transform 0.2s ease;
}
```

---

## Part 4: Commission System

### Revenue Logic:

| Gift | Buy Price | Resale Value | Exchange Profit |
|------|-----------|--------------|-----------------|
| 🌟 Star | $1 | $0.80 | $0.20 (20%) |
| ❤️ Heart | $2 | $1.60 | $0.40 (20%) |
| 🎂 Cake | $3 | $2.40 | $0.60 (20%) |
| 💎 Diamond | $5 | $4.00 | $1.00 (20%) |
| 🚀 Rocket | $8 | $6.40 | $1.60 (20%) |
| 🔥 Fire | $10 | $8.00 | $2.00 (20%) |
| 🌈 Rainbow | $15 | $12.00 | $3.00 (20%) |
| 👑 Crown | $20 | $16.00 | $4.00 (20%) |
| 🦄 Unicorn | $50 | $40.00 | $10.00 (20%) |
| 💫 Cosmic | $100 | $80.00 | $20.00 (20%) |

**+ $0.10 fee per gift send** = Additional revenue

---

## Part 5: Implementation Files

### Files to Create:

| File | Purpose |
|------|---------|
| `src/components/trading/GiftModal.tsx` | Main gift modal (replaces TransferModal) |
| `src/index.css` (additions) | Gift animations CSS |

### Files to Modify:

| File | Changes |
|------|---------|
| `src/components/trading/WalletPage.tsx` | Replace Transfer → Gift button & modal |

---

## Part 6: GiftModal Component Structure

```typescript
// src/components/trading/GiftModal.tsx

interface GiftModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
  onSuccess?: () => void;
}

// States:
const [activeTab, setActiveTab] = useState<"collection" | "send">("collection");
const [giftItems, setGiftItems] = useState<GiftItem[]>([]);
const [userGifts, setUserGifts] = useState<UserGift[]>([]);
const [selectedGift, setSelectedGift] = useState<GiftItem | null>(null);
const [recipientEmail, setRecipientEmail] = useState("");
const [recipientFound, setRecipientFound] = useState<boolean | null>(null);
const [quantity, setQuantity] = useState(1);
const [sending, setSending] = useState(false);
const [selling, setSelling] = useState(false);

// Key Functions:
// - loadGiftItems(): Load available gifts from gift_items table
// - loadUserGifts(): Load user's gift inventory
// - handleSendGift(): Send gift to another user
// - handleSellGift(): Sell single gift for resale value
// - handleSellAll(): Sell all gifts at once
```

---

## Part 7: Send Gift Flow

```typescript
const handleSendGift = async () => {
  if (!selectedGift || !recipientId) return;
  
  const GIFT_FEE = 0.10;
  const totalCost = (selectedGift.price * quantity) + GIFT_FEE;
  
  if (balance < totalCost) {
    toast.error(`Need $${totalCost.toFixed(2)} (gift + $0.10 fee)`);
    return;
  }
  
  setSending(true);
  try {
    // 1. Deduct from sender
    await supabase.from('profiles')
      .update({ balance: balance - totalCost })
      .eq('id', userId);
    
    // 2. Check if recipient already has this gift type
    const { data: existingGift } = await supabase
      .from('user_gifts')
      .select('*')
      .eq('user_id', recipientId)
      .eq('gift_item_id', selectedGift.id)
      .maybeSingle();
    
    if (existingGift) {
      // Update quantity
      await supabase.from('user_gifts')
        .update({ quantity: existingGift.quantity + quantity })
        .eq('id', existingGift.id);
    } else {
      // Create new inventory entry
      await supabase.from('user_gifts').insert({
        user_id: recipientId,
        gift_item_id: selectedGift.id,
        sender_id: userId,
        sender_email: userEmail,
        quantity: quantity
      });
    }
    
    // 3. Record transaction
    await supabase.from('gift_transactions').insert({
      sender_id: userId,
      recipient_id: recipientId,
      gift_item_id: selectedGift.id,
      quantity: quantity,
      total_value: selectedGift.price * quantity,
      transaction_type: 'send'
    });
    
    toast.success(`${selectedGift.emoji} ${selectedGift.name} sent!`);
    setOpen(false);
    onSuccess?.();
  } catch (error) {
    toast.error("Failed to send gift");
  }
  setSending(false);
};
```

---

## Part 8: Sell Gift Flow

```typescript
const handleSellGift = async (userGift: UserGift, sellQuantity: number = 1) => {
  const item = giftItems.find(g => g.id === userGift.gift_item_id);
  if (!item) return;
  
  const sellValue = item.resale_value * sellQuantity;
  const commission = (item.price - item.resale_value) * sellQuantity;
  
  setSelling(true);
  try {
    // 1. Add resale value to user balance
    await supabase.from('profiles')
      .update({ balance: balance + sellValue })
      .eq('id', userId);
    
    // 2. Update or remove from inventory
    if (userGift.quantity > sellQuantity) {
      await supabase.from('user_gifts')
        .update({ quantity: userGift.quantity - sellQuantity })
        .eq('id', userGift.id);
    } else {
      await supabase.from('user_gifts')
        .delete()
        .eq('id', userGift.id);
    }
    
    // 3. Record transaction
    await supabase.from('gift_transactions').insert({
      sender_id: userId,
      recipient_id: userId, // Self (sell)
      gift_item_id: item.id,
      quantity: sellQuantity,
      total_value: sellValue,
      commission: commission,
      transaction_type: 'sell'
    });
    
    toast.success(`Sold ${item.emoji} for $${sellValue.toFixed(2)}`);
    loadUserGifts(); // Refresh inventory
    onSuccess?.();
  } catch (error) {
    toast.error("Failed to sell gift");
  }
  setSelling(false);
};

const handleSellAll = async () => {
  // Sell all gifts in inventory at once
  let totalValue = 0;
  
  for (const userGift of userGifts) {
    const item = giftItems.find(g => g.id === userGift.gift_item_id);
    if (item) {
      totalValue += item.resale_value * userGift.quantity;
    }
  }
  
  if (totalValue === 0) return;
  
  // ... similar logic, batch update
  toast.success(`Sold all gifts for $${totalValue.toFixed(2)}!`);
};
```

---

## Part 9: WalletPage Update

```typescript
// Change from:
const actionButtons = [
  { id: "deposit", label: "Deposit", icon: Download },
  { id: "withdraw", label: "Withdraw", icon: Upload },
  { id: "transfer", label: "Transfer", icon: ArrowLeftRight }, // ← OLD
  { id: "convert", label: "Convert", icon: RefreshCw },
];

// To:
import { Gift } from "lucide-react";

const actionButtons = [
  { id: "deposit", label: "Deposit", icon: Download },
  { id: "withdraw", label: "Withdraw", icon: Upload },
  { id: "gift", label: "Gift", icon: Gift }, // ← NEW
  { id: "convert", label: "Convert", icon: RefreshCw },
];

// And replace TransferModal with GiftModal
```

---

## Expected Result

```text
┌─────────────────────────────────────────────────────────────────────┐
│  BEFORE                        │  AFTER                            │
├────────────────────────────────┼────────────────────────────────────┤
│                                │                                    │
│  [Transfer]                    │  [Gift] 🎁                         │
│  - Enter User ID               │  - Click emoji to select           │
│  - Enter $ amount              │  - 10 beautiful gifts              │
│  - Manual process              │  - Quantity selector               │
│  - No inventory                │  - My Collection tab               │
│  - No resale                   │  - Sell for 80% value              │
│  - Plain UI                    │  - Shimmer + glow animations       │
│                                │  - Rarity system (common→mythic)   │
│                                │  - Sell All button                 │
│                                │  - Transaction history             │
│                                │                                    │
└────────────────────────────────┴────────────────────────────────────┘
```

---

## Technical Summary

### Database:
- 3 new tables: `gift_items`, `user_gifts`, `gift_transactions`
- 20% commission on all resales
- RLS policies for security

### UI:
- Replace Transfer → Gift button in Wallet
- New GiftModal with 2 tabs (Collection + Send)
- Telegram-style emoji gift grid
- Lightweight CSS animations (shimmer, glow, pulse)
- Rarity-based styling (common, rare, epic, legendary, mythic)

### Logic:
- Send gift = Deduct price + $0.10 fee, add to recipient inventory
- Sell gift = Add resale value (80%) to balance, remove from inventory
- Sell All = Batch sell entire inventory
