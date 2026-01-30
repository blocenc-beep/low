

# Profile Settings Sheet - Premium Redesign

## Current Issues

| Problem | Impact |
|---------|--------|
| Bell icon too small (w-5 h-5) | Hard to tap, looks weak |
| Basic flat menu items | Unprofessional, boring |
| Simple gradient header | Doesn't match premium vault style |
| No visual depth/animations | Feels static |
| Plain balance card | Missing premium feel |

---

## Changes Overview

### 1. Notification Icon - Bigger & Better
- Increase size from `w-5 h-5` to `w-6 h-6`
- Add subtle glow/badge indicator for unread
- Better tap target with proper padding

### 2. Profile Header - Premium Vault Style
```text
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│      ╭────────────────────────────────────────────────╮     │
│      │  ░░ HOLOGRAPHIC GRADIENT BACKGROUND ░░        │     │
│      │                                                │     │
│      │         ╭──────────╮                          │     │
│      │         │   ┌──┐   │  ← Avatar with ring      │     │
│      │         │   │U │   │     + camera button      │     │
│      │         │   └──┘   │                          │     │
│      │         ╰──────────╯                          │     │
│      │                                                │     │
│      │         Username  ✎                           │     │
│      │         Level 1 ████░░░░░                     │     │
│      │                                                │     │
│      │    [🌟 Bronze Member]  [⚡ Active]             │     │
│      │                                                │     │
│      ╰────────────────────────────────────────────────╯     │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 3. Premium Balance Card
```text
┌─────────────────────────────────────────────────────────────┐
│   ╭─────────────────────────────────────────────────────╮   │
│   │  💰 TOTAL BALANCE                                   │   │
│   │                                                     │   │
│   │      $12,450.00                                    │   │
│   │      ━━━━━━━━━━━━━                                 │   │
│   │                                                     │   │
│   │   Holdings: 5   │   Profit: +$450   │   Trades: 23 │   │
│   ╰─────────────────────────────────────────────────────╯   │
└─────────────────────────────────────────────────────────────┘
```

### 4. Glass-morphism Menu Items
- Each item with icon background glow
- Chevron arrows with subtle animation
- Better spacing and hover states
- Category dividers

### 5. Danger Zone - Log Out
- Separated section at bottom
- Red gradient border
- Warning icon

---

## New Design Preview

```text
┌─────────────────────────────────────────────────────────────┐
│                        ▬▬▬▬                                 │
│                                                      [×]    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ╭────────────────────────────────────────────────────────╮ │
│  │  ░░░ PREMIUM GRADIENT HEADER ░░░                       │ │
│  │                                                        │ │
│  │              ╭────────────╮                            │ │
│  │              │    ┌──┐    │                            │ │
│  │              │    │ U│    │  ← Glowing ring            │ │
│  │              │    └──┘    │                            │ │
│  │              ╰────[📷]───╯                             │ │
│  │                                                        │ │
│  │              Username  ✎                               │ │
│  │            Level 1 ████░░ 45%                          │ │
│  │                                                        │ │
│  │      [🌟 Bronze]     [⚡ Active]     [🔒 Verified]     │ │
│  │                                                        │ │
│  ╰────────────────────────────────────────────────────────╯ │
│                                                             │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  💰 TOTAL BALANCE                    $12,450.00       │ │
│  │  ──────────────────────────────────────────────────── │ │
│  │    5 Holdings    │    +$450 Profit    │    23 Trades  │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                             │
│  ACCOUNT                                                    │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  [👤]  Edit Profile                              [→]   │ │
│  │        Update your name & photo                        │ │
│  └────────────────────────────────────────────────────────┘ │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  [🔐]  Security                                  [→]   │ │
│  │        Password, 2FA & biometrics                      │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                             │
│  PREFERENCES                                                │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  [🔔]  Notifications                             [→]   │ │
│  │        Push, email & alerts                            │ │
│  └────────────────────────────────────────────────────────┘ │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  [🌐]  Language                           English [→]  │ │
│  │        App language settings                           │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │           ⚠️  Log Out                                │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Implementation Details

### Notification Icon (HomePage.tsx)
```tsx
// Before
<Bell className="w-5 h-5" />

// After - Bigger with better container
<div className="relative">
  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 flex items-center justify-center">
    <Bell className="w-6 h-6 text-foreground" />
  </div>
  {/* Optional: notification dot */}
</div>
```

### Premium Header with Glow
```tsx
<div className="relative bg-gradient-to-br from-primary/25 via-primary/10 to-transparent">
  {/* Radial glow like Vault */}
  <div className="absolute inset-0 bg-[radial-gradient(...)]" />
  
  {/* Avatar with glowing ring */}
  <div className="relative w-24 h-24 rounded-full border-2 border-primary/50">
    <div className="absolute -inset-2 rounded-full bg-primary/20 blur-lg" />
    {/* Avatar content */}
  </div>
</div>
```

### Glass-morphism Balance Card
```tsx
<div className="p-5 rounded-2xl bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 backdrop-blur-sm">
  {/* Balance + Stats */}
</div>
```

### Menu Items with Categories
```tsx
<div className="space-y-1">
  <p className="text-xs font-bold uppercase text-muted-foreground">Account</p>
  {accountItems.map(item => (
    <button className="group flex items-center gap-4 p-4 rounded-xl bg-card/50 hover:bg-card border border-border/50 hover:border-border transition-all">
      <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 group-hover:scale-110 transition-transform">
        <Icon className="w-5 h-5" />
      </div>
      {/* Content */}
    </button>
  ))}
</div>
```

---

## Files to Modify

| File | Changes |
|------|---------|
| `HomePage.tsx` | Bigger notification bell icon with styled container |
| `ProfileSettingsSheet.tsx` | Complete premium redesign |

---

## Visual Improvements Summary

| Before | After |
|--------|-------|
| Tiny bell icon (w-5) | Larger bell (w-6) with styled container |
| Flat header gradient | Radial glow like Savings Vault |
| Simple avatar circle | Avatar with glowing ring effect |
| Basic menu list | Categorized glass-morphism cards |
| Plain balance display | Premium stats card with dividers |
| Simple log out text | Danger zone styled button |
| No badges | Status badges (Bronze, Active, Verified) |

