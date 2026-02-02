

# Submit Button Visibility Fix

## সমস্যা
DepositPage এর "Submit Deposit Request" বাটন ঠিকমতো দেখা যাচ্ছে না।

## সম্ভাব্য কারণ ও সমাধান

### বর্তমান কোড (Line 397):
```
<div className="sticky bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur border-t border-border shrink-0 safe-area-inset-bottom">
```

### পরিবর্তন করব:

| সমস্যা | সমাধান |
|--------|--------|
| `sticky` কাজ না করতে পারে | `fixed` ব্যবহার করব |
| `bg-background/95` transparent | Solid `bg-background` করব |
| Z-index নেই | `z-50` যোগ করব |
| Safe area সমস্যা | `pb-safe` যোগ করব |

### নতুন কোড:
```typescript
<div className="fixed bottom-0 left-0 right-0 p-4 bg-background border-t border-border z-50">
  <div className="pb-safe">
    <Button
      onClick={handleSubmit}
      disabled={loading || !amount || parseFloat(amount) < 10 || !transactionId || !!txIdError}
      className="w-full h-12 text-base font-semibold"
    >
      {loading ? "Submitting..." : "Submit Deposit Request"}
    </Button>
  </div>
</div>
```

---

## ফাইল পরিবর্তন

**File:** `src/components/trading/DepositPage.tsx`

**Line 397-405 পরিবর্তন:**
- `sticky` → `fixed` (স্ক্রল করলেও বাটন থাকবে)
- `bg-background/95 backdrop-blur` → `bg-background` (solid background)
- `z-50` যোগ (অন্য element এর উপরে থাকবে)
- Safe area padding ঠিক করা

---

## ফলাফল
- বাটন সবসময় স্ক্রিনের নিচে দেখা যাবে
- স্ক্রল করলেও বাটন fixed থাকবে
- iPhone এ safe area ঠিক থাকবে
- Background solid হওয়ায় text পড়া যাবে

