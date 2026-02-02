
# Token Admin Modal এ Bot Add করার UI যোগ করার প্ল্যান

## বর্তমান সমস্যা

Token Admin Modal এ bot add করার কোনো UI নেই, যদিও backend এ `add_bots` action কাজ করছে।

## সমাধান

TokenAdminModal.tsx এ একটি নতুন "Bot Management" section যোগ করা হবে।

---

## পরিবর্তন: `src/components/trading/TokenAdminModal.tsx`

### নতুন UI Section (Bot Performance এর নিচে)

```text
┌─────────────────────────────────────────────────────────────┐
│  🤖 Bot Management                                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Active Bots: 0/0        [████████░░░░] 0%                 │
│                                                             │
│  ┌────────────┐  ┌────────────┐                            │
│  │  + Add 4   │  │  + Add 8   │   Custom: [___] [Add]     │
│  │   Bots     │  │   Bots     │                            │
│  └────────────┘  └────────────┘                            │
│                                                             │
│  ⚠️ Each bot needs ~$500 USDT from pool                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### নতুন Function:

```typescript
// Add Bots Handler
const handleAddBots = async (count: number) => {
  try {
    const { data, error } = await supabase.functions.invoke("token-admin", {
      body: { action: "add_bots", token_id: token?.id, count }
    });
    if (error || data?.error) throw new Error(data?.error || "Failed");
    toast({ title: `Added ${count} bots successfully!` });
    loadData();
  } catch (e) {
    toast({ title: (e as Error).message, variant: "destructive" });
  }
};
```

### UI Code (Line ~310 এ যোগ হবে):

```typescript
{/* Section: Bot Management */}
<div className="bg-secondary/20 rounded-xl p-4 border border-border">
  <div className="flex items-center gap-2 mb-4">
    <Bot className="w-5 h-5 text-primary" />
    <span className="font-semibold">Bot Management</span>
  </div>
  
  {/* Bot Status */}
  <div className="flex items-center justify-between mb-4">
    <span className="text-sm text-muted-foreground">
      Active: <span className="text-foreground font-medium">{activeBots}</span> / {totalBots}
    </span>
    <div className="w-24 h-2 bg-secondary rounded-full overflow-hidden">
      <div 
        className="h-full bg-success transition-all" 
        style={{ width: `${totalBots > 0 ? (activeBots / totalBots) * 100 : 0}%` }} 
      />
    </div>
  </div>
  
  {/* Quick Add Buttons */}
  <div className="grid grid-cols-3 gap-2 mb-3">
    <Button 
      onClick={() => handleAddBots(4)} 
      size="sm" 
      variant="outline"
      className="h-10"
    >
      <Plus className="w-3 h-3 mr-1" />
      +4 Bots
    </Button>
    <Button 
      onClick={() => handleAddBots(8)} 
      size="sm" 
      variant="outline"
      className="h-10"
    >
      <Plus className="w-3 h-3 mr-1" />
      +8 Bots
    </Button>
    <Button 
      onClick={() => handleAddBots(1)} 
      size="sm" 
      variant="outline"
      className="h-10"
    >
      <Plus className="w-3 h-3 mr-1" />
      +1 Bot
    </Button>
  </div>
  
  {/* Info */}
  <p className="text-[10px] text-muted-foreground text-center">
    💡 Each bot gets ~${Math.floor(Math.min((pool?.usdt_balance || 0) / 8 / 2, 500))} initial funding
  </p>
</div>
```

---

## Import যোগ করতে হবে

```typescript
import { Bot } from "lucide-react"; // Line 5 এ যোগ
```

---

## প্রত্যাশিত ফলাফল

| আগে | পরে |
|-----|-----|
| শুধু "Active Bots: 0/8" দেখায় | Bot add করার buttons থাকবে |
| Admin manually বট add করতে পারে না | "+4 Bots", "+8 Bots", "+1 Bot" buttons |
| GGF এ 0 bots | UI থেকে 8 bots add করা যাবে |

---

## টেকনিক্যাল সামারি

1. **File**: `src/components/trading/TokenAdminModal.tsx`
2. **Changes**: 
   - `Bot` icon import
   - `handleAddBots()` function
   - নতুন "Bot Management" UI section
3. **Backend**: কোনো পরিবর্তন লাগবে না (`add_bots` action আগে থেকেই আছে)
