

# Profile Button ও Modal - Premium UI/UX Upgrade

## বর্তমান সমস্যা

| Profile Button | Profile Modal |
|---------------|---------------|
| Basic gradient style - অন্য buttons এর সাথে match করে না | Header gradient too simple |
| No glow effect | Summary cards lack depth |
| Smaller than notification button | Tabs style doesn't match theme |
| No premium feel | Content cards need more polish |

## সমাধান

### 1. Profile Button - Premium Glass-Morphism Style

**Before:**
```tsx
// Current - Basic gradient
<button className="w-9 h-9 rounded-full bg-gradient-to-br from-primary/20 to-primary/10 border border-primary/30 ...">
  <User className="w-4 h-4 text-primary" />
</button>
```

**After:**
```tsx
// New - Matches notification button style with avatar ring
<button className="group relative w-10 h-10 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 flex items-center justify-center hover:bg-card hover:border-border hover:shadow-lg hover:shadow-black/10 transition-all duration-200">
  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary/30 to-primary/50 border border-primary/40 flex items-center justify-center">
    <User className="w-3.5 h-3.5 text-primary" />
  </div>
</button>
```

### 2. Profile Modal - Enhanced Premium Design

**Header Upgrade:**
- SavingsVault-style centered icon with glow ring
- Gradient header matching app theme
- Better stat cards with glass effect

**Tabs Upgrade:**
- Pill-style tabs instead of underline
- Glass-morphism background

**Content Cards:**
- Consistent with HomePage card styles
- Better shadows and hover effects

---

## Technical Changes

### File: `src/components/trading/HomePage.tsx`

**Profile Button (Lines 212-217):**
```tsx
<button 
  onClick={() => setShowProfileModal(true)}
  className="group relative w-10 h-10 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 flex items-center justify-center hover:bg-card hover:border-border hover:shadow-lg hover:shadow-black/10 transition-all duration-200"
>
  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary/30 to-primary/50 border border-primary/40 flex items-center justify-center group-hover:scale-105 transition-transform">
    <User className="w-3.5 h-3.5 text-primary" />
  </div>
</button>
```

### File: `src/components/trading/UserProfileModal.tsx`

**Header Section:**
```tsx
<div className="relative p-6 pb-4 overflow-hidden">
  {/* Gradient Background */}
  <div className="absolute inset-0 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent" />
  {/* Glow Effect */}
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(var(--primary),0.2),transparent_70%)]" />
  
  <div className="relative flex items-center gap-4">
    {/* Avatar with Ring */}
    <div className="relative">
      <div className="absolute inset-0 rounded-full bg-primary/20 blur-lg scale-150" />
      <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-primary/30 to-primary/50 border-2 border-primary/50 flex items-center justify-center">
        <Wallet className="w-7 h-7 text-primary" />
      </div>
    </div>
    
    {/* Info */}
    <div>
      <h2 className="text-2xl font-bold">My Portfolio</h2>
      <p className="text-sm text-muted-foreground">Real-time updates</p>
    </div>
  </div>
</div>
```

**Summary Cards:**
```tsx
<div className="grid grid-cols-2 md:grid-cols-4 gap-3">
  <div className="rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 p-4 shadow-lg shadow-black/5">
    <div className="text-xs text-muted-foreground mb-1">Cash Balance</div>
    <div className="text-xl font-bold text-primary tabular-nums">${formatNumber(balance)}</div>
  </div>
  ...
</div>
```

**Tabs - Pill Style:**
```tsx
<div className="flex gap-1 px-6 py-2 overflow-x-auto">
  <div className="flex bg-secondary/50 rounded-lg p-1">
    {tabs.map(tab => (
      <button
        key={tab}
        onClick={() => setActiveTab(tab)}
        className={cn(
          "px-4 py-2 text-sm font-medium rounded-md transition-all whitespace-nowrap",
          activeTab === tab 
            ? "bg-primary text-primary-foreground shadow-sm" 
            : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
        )}
      >
        {tab === 'pnl' ? 'P&L' : tab.charAt(0).toUpperCase() + tab.slice(1)}
      </button>
    ))}
  </div>
</div>
```

**Holdings Cards:**
```tsx
<div className="p-4 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 shadow-md hover:shadow-lg hover:border-primary/30 transition-all">
  ...
</div>
```

---

## Visual Comparison

```text
Before Profile Button:        After Profile Button:
┌─────────┐                  ┌───────────┐
│  ○      │  Small circle    │  ┌───┐    │  Glass card
│  👤     │  Basic gradient  │  │👤 │    │  + Inner avatar ring
└─────────┘                  │  └───┘    │  + Hover effects
                             └───────────┘

Before Modal Header:          After Modal Header:
┌─────────────────┐          ┌─────────────────┐
│ [🔵] My Port... │          │    ╭─────╮      │
│ ┌──┬──┬──┬──┐  │          │    │ 🔵  │      │  Centered
│ │$ │$ │P │# │  │          │    ╰─────╯      │  with glow
│ └──┴──┴──┴──┘  │          │  My Portfolio   │
└─────────────────┘          │ ┌──┬──┬──┬──┐   │
                             │ │$ │$ │P │# │   │  Glass cards
                             │ └──┴──┴──┴──┘   │
                             └─────────────────┘
```

---

## Summary

| Aspect | Before | After |
|--------|--------|-------|
| Profile button size | 36px (w-9) | 40px (w-10) - matches notification |
| Button style | Basic gradient | Glass-morphism + inner ring |
| Modal header | Simple gradient | Centered icon with glow |
| Stat cards | bg-secondary/50 | bg-card/80 backdrop-blur + shadow |
| Tabs | Underline style | Pill/toggle style |
| Content cards | Basic | Glass + hover effects |
| Overall feel | Generic | Premium, matches app theme |

