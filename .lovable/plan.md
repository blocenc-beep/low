

# Lottery Timer UI Enhancement

## বর্তমান অবস্থা

Timer টা এখন:
- `text-lg` size (ছোট)
- `text-foreground` color (basic)
- Simple `bg-muted/50` background

## প্রস্তাবিত পরিবর্তন

Timer কে আরো prominent এবং theme-matching করবো:

### 1. Timer Size বড় করা
- `text-lg` → `text-2xl` (timer digits)
- `px-2 py-1` → `px-3 py-2` (box padding)

### 2. Color Enhancement
- Timer digits: `text-foreground` → `text-purple-400` (lottery theme match)
- Box background: `bg-muted/50` → `bg-purple-500/10` (subtle purple tint)
- Separator: `text-muted-foreground` → `text-purple-400/60`

### 3. Visual Polish
- Timer icon: `text-muted-foreground` → `text-purple-400`
- Add subtle glow effect to timer boxes

## Before vs After

```text
BEFORE:
┌─────────────────────────────────────────┐
│ 🕐 Next Draw          [00]:[52]:[09]    │
│     (gray icon)       (small, gray)     │
└─────────────────────────────────────────┘

AFTER:
┌─────────────────────────────────────────┐
│ 🕐 Next Draw         [00]:[52]:[09]     │
│  (purple icon)       (larger, purple)   │
│                      (purple glow bg)   │
└─────────────────────────────────────────┘
```

## Code Changes

**File:** `src/components/trading/EarnPage.tsx` (Lines 1111-1127)

```tsx
{/* Left - Label */}
<div className="flex items-center gap-2">
  <Timer className="w-5 h-5 text-purple-400" />  {/* Bigger + purple */}
  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Next Draw</span>
</div>

{/* Right - Timer Display */}
<div className="flex items-center gap-1.5">
  {(countdown || "00:00:00").split(":").map((unit, i) => (
    <div key={i} className="flex items-center">
      <div className="bg-purple-500/15 rounded-lg px-3 py-2 border border-purple-500/20">
        <span className="text-2xl font-mono font-bold text-purple-400 tabular-nums">
          {unit}
        </span>
      </div>
      {i < 2 && <span className="text-purple-400/60 font-bold mx-1 text-xl">:</span>}
    </div>
  ))}
</div>
```

## Summary

| Element | Before | After |
|---------|--------|-------|
| Timer icon | `w-4 h-4 text-muted-foreground` | `w-5 h-5 text-purple-400` |
| Timer digit size | `text-lg` | `text-2xl` |
| Timer digit color | `text-foreground` | `text-purple-400` |
| Box background | `bg-muted/50` | `bg-purple-500/15` |
| Box padding | `px-2 py-1` | `px-3 py-2` |
| Separator | `text-muted-foreground` | `text-purple-400/60 text-xl` |

