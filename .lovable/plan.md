
# Profile Settings Sheet - Professional Redesign with Level System

## সারাংশ
ProfileSettingsSheet কে একটি প্রিমিয়াম, প্রফেশনাল ডিজাইনে আপগ্রেড করা হবে। Avatar সেকশনে hexagonal/circular cropping সিস্টেম এবং Level এ ক্লিক করলে একটি detailed Level Progression Modal দেখাবে যেখানে সব লেভেলের benefits, XP requirements, এবং rewards বিস্তারিত দেখা যাবে।

---

## Part 1: Enhanced Avatar Section (Cropped/Professional Look)

### Current Issue:
- Avatar area তে কোনো cropping নেই
- Level badge ছোট এবং কম attractive

### Solution:
```
Avatar Container:
┌─────────────────────────────────────┐
│  ╭──────────╮                       │
│ ╱  Gradient  ╲  ← Animated ring     │
│ │   Avatar   │     based on level   │
│ ╲  (Circle)  ╱                      │
│  ╰──────────╯                       │
│     [Lv.5]  ← Level badge           │
│   "Pro Trader"                      │
│   ⚡ 1,250 XP                       │
└─────────────────────────────────────┘
```

### Changes:
1. **Avatar Ring Animation**: Level অনুযায়ী animated gradient border
2. **Clean Crop**: Perfect circular crop with smooth edges
3. **Level Badge**: আরও বড় এবং prominent
4. **XP Display**: Current XP দেখানো হবে

---

## Part 2: Level Progression Modal (Click to Open)

### Trigger: Level badge এ ক্লিক করলে modal open হবে

### Modal Design:
```
┌─────────────────────────────────────┐
│  ⭐ Level Progression System        │
│                                     │
│  Current Level: 5 - Pro Trader      │
│  XP: 1,250 / 2,500                  │
│  [████████░░░░░░░░] 50%             │
│                                     │
│  ┌─────────────────────────────────┐│
│  │ Level │ Title      │ XP Needed ││
│  │───────│────────────│───────────││
│  │ ✓ 1   │ Beginner   │ 0         ││
│  │ ✓ 2   │ Novice     │ 100       ││
│  │ ✓ 3   │ Trader     │ 500       ││
│  │ ✓ 4   │ Pro Trader │ 1,000     ││
│  │ → 5   │ Expert     │ 2,500     ││
│  │   6   │ Master     │ 5,000     ││
│  │   7   │ Elite      │ 10,000    ││
│  │   8   │ Legend     │ 25,000    ││
│  │   9   │ Whale      │ 50,000    ││
│  │  10   │ Nexus God  │ 100,000   ││
│  └─────────────────────────────────┘│
│                                     │
│  📋 How to Earn XP:                 │
│  • Trade: 1 XP per $10 volume       │
│  • Referral: 50 XP per invite       │
│  • Daily Login: 5 XP                │
│  • Complete Tasks: 10-100 XP        │
│                                     │
│  🎁 Level Benefits:                 │
│  • Lv.3: 0.1% fee discount          │
│  • Lv.5: Priority support           │
│  • Lv.7: VIP badge                  │
│  • Lv.10: Exclusive rewards         │
└─────────────────────────────────────┘
```

---

## Part 3: Extended Level Tiers with Benefits

### Enhanced LEVEL_TIERS Data Structure:
```typescript
const LEVEL_TIERS = [
  { 
    level: 1, 
    title: "Beginner", 
    xpRequired: 0, 
    badge: "🌱",
    color: "stone",
    benefits: ["Basic trading access", "Community chat"],
    feeDiscount: 0
  },
  { 
    level: 2, 
    title: "Novice", 
    xpRequired: 100, 
    badge: "🌿",
    color: "slate",
    benefits: ["Market insights", "5% bonus on first deposit"],
    feeDiscount: 0.02
  },
  { 
    level: 3, 
    title: "Trader", 
    xpRequired: 500, 
    badge: "📈",
    color: "blue",
    benefits: ["Priority withdrawal", "0.1% fee discount"],
    feeDiscount: 0.1
  },
  // ... more levels with increasing benefits
];
```

---

## Part 4: Professional Theme Enhancements

### Color Scheme Improvements:
1. **Header Gradient**: More subtle, premium gradient
2. **Card Shadows**: Soft shadows for depth
3. **Typography**: Better hierarchy
4. **Spacing**: More breathing room

### Visual Changes:
```css
/* Premium Header Gradient */
.profile-header {
  background: linear-gradient(
    180deg,
    rgba(var(--primary), 0.08) 0%,
    transparent 100%
  );
}

/* Glass Card Effect */
.stat-card {
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255,255,255,0.1);
}
```

---

## Implementation Files

### File 1: `src/hooks/useReferral.ts`
- Add `benefits` and `feeDiscount` to LEVEL_TIERS
- Export LEVEL_TIERS for use in modal

### File 2: `src/components/trading/LevelProgressModal.tsx` (New)
- New component for level progression details
- Shows all levels with XP requirements
- "How to earn XP" section
- Level benefits breakdown

### File 3: `src/components/trading/ProfileSettingsSheet.tsx`
- Import LevelProgressModal
- Add `showLevelModal` state
- Make Level badge clickable
- Enhanced avatar section with better cropping
- Improved color scheme and typography
- Better organized stats section

---

## Technical Details

### Level Progress Modal Component:
```typescript
interface LevelProgressModalProps {
  open: boolean;
  onClose: () => void;
  currentXP: number;
  currentLevel: number;
}
```

### XP Earning Methods (to display):
| Action | XP Earned |
|--------|-----------|
| Trade $10 volume | 1 XP |
| Invite friend | 50 XP |
| Daily login | 5 XP |
| Complete profile | 20 XP |
| First deposit | 30 XP |
| Win lottery | 100 XP |
| Trade streak (7 days) | 50 XP |

### Level Benefits Table:
| Level | Title | Fee Discount | Special Perks |
|-------|-------|--------------|---------------|
| 1 | Beginner | 0% | Basic access |
| 2 | Novice | 0.02% | Market insights |
| 3 | Trader | 0.1% | Priority withdrawal |
| 4 | Pro Trader | 0.15% | Advanced charts |
| 5 | Expert | 0.2% | Priority support |
| 6 | Master | 0.25% | Custom alerts |
| 7 | Elite | 0.3% | VIP badge |
| 8 | Legend | 0.35% | Exclusive events |
| 9 | Whale | 0.4% | Personal manager |
| 10 | Nexus God | 0.5% | Ultimate rewards |

---

## Expected Result

After implementation:
1. Avatar section looks more premium with proper circular crop
2. Level badge is clickable and shows detailed progression modal
3. Users can see exactly what they need to do to level up
4. Clear benefits at each level motivates users to stay active
5. Overall theme is more professional and polished
