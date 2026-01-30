

# সম্পূর্ণ Accessibility Fix Plan - GitHub Build Pass করানো

## চিহ্নিত সমস্যা (3টি)

Code scan করে **3টি files এ SheetTitle missing** পাওয়া গেছে যা Radix UI accessibility warnings তৈরি করছে এবং GitHub CI checks fail করাচ্ছে।

### সমস্যা বিবরণ

| # | File | Issue | Line |
|---|------|-------|------|
| 1 | `src/components/trading/ProfileSettingsSheet.tsx` | SheetContent আছে কিন্তু SheetTitle নেই | Line 82-85 |
| 2 | `src/components/trading/HomePage.tsx` | Invite Sheet এ SheetTitle নেই | Line 765-770 |
| 3 | `src/components/ui/sidebar.tsx` | Mobile sidebar SheetContent এ SheetTitle নেই | Line 155-168 |

### কেন এটা সমস্যা?

- Radix UI এর `Sheet` component আসলে `@radix-ui/react-dialog` এর উপরে built
- প্রতিটি `SheetContent` এর ভিতরে `SheetTitle` থাকা আবশ্যক (accessibility requirement)
- CI/CD pipeline এই warnings কে errors হিসেবে ধরে এবং build fail করায়

---

## সমাধান পদক্ষেপ

### Fix 1: ProfileSettingsSheet.tsx

**বর্তমান (Line 80-85):**
```tsx
return (
  <Sheet open={open} onOpenChange={setOpen}>
    <SheetContent 
      side="bottom" 
      className="h-[92vh] rounded-t-[2.5rem] px-0 pt-0 pb-10 bg-background border-t border-border/30 overflow-y-auto"
    >
      {/* Handle bar */}
```

**Fix:**
1. Import এ `SheetTitle` যোগ করা
2. SheetContent এর ভিতরে visually hidden SheetTitle যোগ করা

```tsx
// Line 3: Import update
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

// Line 85 এর পরে SheetTitle যোগ
<SheetTitle className="sr-only">Profile Settings</SheetTitle>
```

---

### Fix 2: HomePage.tsx - Invite Sheet

**বর্তমান (Line 764-770):**
```tsx
{/* Invite Sheet */}
<Sheet open={showInviteSheet} onOpenChange={setShowInviteSheet}>
  <SheetContent side="bottom" className="h-auto max-h-[85vh] rounded-t-[2.5rem] px-0 pt-0 pb-8 bg-background border-t border-border/30">
    {/* Handle bar */}
    <div className="flex justify-center pt-4 pb-2">
      <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30" />
    </div>
```

**Fix:**
1. Import এ `SheetTitle` আছে কিনা verify করা
2. Handle bar এর পরে visually hidden SheetTitle যোগ করা

```tsx
// Line 769 এর পরে SheetTitle যোগ
<SheetTitle className="sr-only">Invite Friends</SheetTitle>
```

---

### Fix 3: sidebar.tsx - Mobile Sidebar

**বর্তমান (Line 153-168):**
```tsx
if (isMobile) {
  return (
    <Sheet open={openMobile} onOpenChange={setOpenMobile} {...props}>
      <SheetContent
        data-sidebar="sidebar"
        data-mobile="true"
        className="w-[--sidebar-width] bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden"
        style={{...}}
        side={side}
      >
        <div className="flex h-full w-full flex-col">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
```

**Fix:**
1. Import এ `SheetTitle` যোগ করা
2. SheetContent এর ভিতরে visually hidden SheetTitle যোগ করা

```tsx
// Line 11: Import update
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

// Line 167 এর আগে SheetTitle যোগ
<SheetTitle className="sr-only">Navigation Menu</SheetTitle>
<div className="flex h-full w-full flex-col">{children}</div>
```

---

## Files Summary

| File | Changes |
|------|---------|
| `src/components/trading/ProfileSettingsSheet.tsx` | Import SheetTitle + Add sr-only SheetTitle |
| `src/components/trading/HomePage.tsx` | Add sr-only SheetTitle to Invite Sheet |
| `src/components/ui/sidebar.tsx` | Import SheetTitle + Add sr-only SheetTitle |

---

## Technical Notes

- `className="sr-only"` CSS class visually hides the element কিন্তু screen readers এটি পড়তে পারে
- এই pattern Radix UI এর accessibility requirements পূরণ করে
- Build warnings গুলো errors হিসেবে treat করা হচ্ছে যা CI fail করাচ্ছে
- এই fixes এর পরে GitHub CI checks pass করবে

---

## Expected Outcome

1. GitHub CI checks pass হবে (green checkmarks)
2. Console এ কোনো accessibility warning থাকবে না
3. Screen readers properly সব Sheet/Dialog announce করবে
4. Code কোনো visual বা functional পরিবর্তন ছাড়াই accessible হবে

