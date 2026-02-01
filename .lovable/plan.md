
# Lottery Ticket Buttons - Theme Matching Design

## সমস্যা
Quick Buy Buttons (5 Basic, 10 Standard, 50 Premium, 100 VIP) এ বিভিন্ন color ব্যবহার করা হয়েছে (blue, green, amber, purple) যা lottery section এর purple/pink theme এর সাথে মিলছে না এবং দেখতে এলোমেলো লাগছে।

---

## Current Design (বর্তমান):
```
┌─────────┬─────────┬─────────┬─────────┐
│ 5       │ 10      │ 50      │ 100     │
│ Basic   │ Standard│ Premium │ VIP     │
│ BLUE    │ GREEN   │ AMBER   │ PURPLE  │
└─────────┴─────────┴─────────┴─────────┘
← বিভিন্ন color = এলোমেলো দেখাচ্ছে
```

## New Design (নতুন):
```
┌─────────┬─────────┬─────────┬─────────┐
│ 5       │ 10      │ 50      │ 100     │
│ Basic   │ Standard│ Premium │ VIP     │
│ PURPLE  │ PURPLE  │ PINK    │ GRADIENT│
│ (Light) │ (Medium)│ (Bright)│ (Glow)  │
└─────────┴─────────┴─────────┴─────────┘
← সব purple/pink theme = consistent
```

---

## Solution

### File: `src/components/trading/EarnPage.tsx` (Lines 1473-1516)

### Unified Purple/Pink Theme:

| Button | Current | New Style |
|--------|---------|-----------|
| **5 Basic** | Blue (`border-blue-400`) | Light Purple (`border-purple-400/40 bg-purple-500/10`) |
| **10 Standard** | Green (`border-green-400`) | Medium Purple (`border-purple-400/50 bg-purple-500/15`) |
| **50 Premium** | Amber/Orange | Pink/Purple Gradient (`from-purple-500/20 to-pink-500/20`) |
| **100 VIP** | Purple/Pink/Rose | Glowing Purple (`shadow-purple-500/30` with animation) |

### Color Variations (Progressive Intensity):
```typescript
// 5 Basic - Lightest
border-purple-400/40 bg-purple-500/10
text-purple-400/80

// 10 Standard - Medium  
border-purple-400/50 bg-purple-500/15
text-purple-400

// 50 Premium - Bright Pink/Purple
border-pink-400/50 bg-gradient-to-br from-purple-500/20 to-pink-500/20
text-pink-400

// 100 VIP - Full Glow
border-purple-400 bg-gradient-to-br from-purple-500/30 via-pink-500/30 to-purple-500/30
text-purple-300 with shadow-glow
```

---

## Expected Result

1. সব buttons একই purple/pink theme এ থাকবে
2. Higher tier = more intense/glowing effect
3. Lottery section এর overall theme এর সাথে perfectly match করবে
4. দেখতে professional এবং consistent লাগবে
