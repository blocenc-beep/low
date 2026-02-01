

# চ্যাট Input Area ফিক্স - আগের মতো করা + ছোট্ট Plus বাটন

## সমস্যা

বর্তমানে চ্যাটের input area তে Gift বাটন আছে যেটা ঠিকমতো কাজ করছে না এবং দেখতেও ভালো না। ইউজার চায়:
- আগের স্টাইল/কালার একই থাকুক
- শুধু একটা ছোট্ট Plus (+) বাটন থাকুক
- Simple এবং clean design

---

## পরিবর্তন

### File: `src/components/ChatBubble.tsx`

**লাইন 622-649 (Input section) আপডেট:**

```text
বর্তমান:
┌────────────────────────────────────────────┐
│  [Gift🎁]  [  Type a message...  ]  [Send] │
└────────────────────────────────────────────┘

পরিবর্তনের পরে:
┌────────────────────────────────────────────┐
│  [+]  [  Type a message...     ]    [Send] │
└────────────────────────────────────────────┘
      ↑ ছোট্ট plus বাটন (গিফট ফর্ম toggle করবে)
```

### পরিবর্তনসমূহ:

1. **Gift icon → Plus icon** 
   - `Gift` আইকন বদলে `Plus` ব্যবহার করা
   - আইকন সাইজ ছোট রাখা (3.5x3.5)

2. **Plus বাটন স্টাইল:**
   ```tsx
   <button
     onClick={() => setShowGiftForm(!showGiftForm)}
     className={`w-7 h-7 rounded-lg flex items-center justify-center
       ${showGiftForm 
         ? 'bg-primary text-primary-foreground' 
         : 'bg-muted/40 text-muted-foreground hover:bg-muted/60'
       }`}
   >
     <Plus className="w-4 h-4" />
   </button>
   ```

3. **Input স্টাইল একই রাখা:**
   - `flex-1 h-8 text-xs bg-muted/20 rounded-lg`
   - Placeholder: "Type a message..."

4. **Send বাটন একই রাখা:**
   - `h-8 w-8 rounded-lg bg-primary`
   - Send আইকন

5. **Gift form একই থাকবে** (Plus ক্লিক করলে দেখাবে)

---

## ভিজ্যুয়াল ডিজাইন

```text
আগের মতোই থাকবে, শুধু Gift আইকনের বদলে Plus (+):

┌─────────────────────────────────────────────────────┐
│                                                     │
│   [+]   │ Type a message...              │  [➤]    │
│   ↑     │                                │   ↑     │
│ Plus    │ Input (আগের মতো)               │ Send    │
│ বাটন    │ bg-muted/20, h-8               │ বাটন    │
│         │                                │         │
└─────────────────────────────────────────────────────┘

Plus ক্লিক করলে:
┌─────────────────────────────────────────────────────┐
│  Gift Form (User ID + Amount)                       │
│  ┌──────────────────┐  ┌──────┐                    │
│  │ User ID...       │  │  $   │                    │
│  └──────────────────┘  └──────┘                    │
│  [ Cancel ]  [ Send Gift ]                          │
├─────────────────────────────────────────────────────┤
│  [+✓]  │ Type a message...              │  [➤]     │
└─────────────────────────────────────────────────────┘
```

---

## Import পরিবর্তন

```typescript
// আগে:
import { MessageCircle, X, Send, Gift, Maximize2, Minimize2 } from "lucide-react";

// পরে:
import { MessageCircle, X, Send, Gift, Maximize2, Minimize2, Plus } from "lucide-react";
```

---

## কোড পরিবর্তন (লাইন 622-649)

```tsx
{/* Input - Simple with Plus button */}
<div className="p-2 border-t border-border/20">
  <div className="flex items-center gap-1.5">
    <button
      onClick={() => setShowGiftForm(!showGiftForm)}
      aria-label="Toggle gift form"
      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors
        ${showGiftForm 
          ? 'bg-primary text-primary-foreground' 
          : 'bg-muted/40 text-muted-foreground hover:bg-muted/60'
        }`}
    >
      <Plus className="w-4 h-4" />
    </button>
    <Input
      placeholder="Type a message..."
      value={newMessage}
      onChange={(e) => setNewMessage(e.target.value)}
      onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
      className="flex-1 h-8 text-xs bg-muted/20 rounded-lg"
    />
    <Button 
      onClick={handleSendMessage} 
      disabled={sending || !newMessage.trim()} 
      size="icon" 
      className="h-8 w-8 rounded-lg bg-primary" 
      aria-label="Send message"
    >
      <Send className="w-3.5 h-3.5" />
    </Button>
  </div>
</div>
```

---

## সারসংক্ষেপ

| বিষয় | পরিবর্তন |
|-------|---------|
| Gift আইকন | Plus (+) আইকন দিয়ে replace |
| বাটন সাইজ | ছোট্ট (w-7 h-7) |
| কালার | আগের মতোই (primary/muted) |
| Input field | কোন পরিবর্তন নেই |
| Send বাটন | কোন পরিবর্তন নেই |
| Gift form | একই থাকবে |

