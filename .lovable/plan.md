
# Ad System Integration Setup

## বর্তমান Implementation

এখন যা আছে:
- `handleWatchAd` - ক্লিক করলে সাথে সাথে 15 সেকেন্ড টাইমার শুরু হয়
- টাইমার শেষে `handleAdComplete` কল হয় এবং progress বাড়ে
- কোনো actual ad দেখানোর logic নেই

## নতুন Flow

```text
┌─────────────────────────────────────────────────────────────┐
│                   WATCH AD বাটন ক্লিক                        │
└─────────────────────────────┬───────────────────────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ 1. Ad Provider SDK কল করো    │
               │    (আপনার কোড এখানে যাবে)     │
               └──────────────┬───────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ 2. User Ad দেখে ফিরে আসলো    │
               │    (onAdComplete callback)   │
               └──────────────┬───────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ 3. 15 সেকেন্ড Timer শুরু      │
               │    (Verification Period)     │
               └──────────────┬───────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ 4. Timer শেষ → Progress +1   │
               │    10/10 হলে $8 reward       │
               └──────────────────────────────┘
```

---

## Implementation Plan

### Step 1: Ad State Management

নতুন state যোগ করবো:

```typescript
const [isShowingAd, setIsShowingAd] = useState(false); // Ad চলছে
const [adReturned, setAdReturned] = useState(false);   // Ad থেকে ফিরেছে
```

---

### Step 2: handleWatchAd Update

বর্তমান:
```typescript
const handleWatchAd = async () => {
  // ... validation
  setIsWatchingAd(true);
  setAdTimerTarget(Date.now() + 15000); // সাথে সাথে timer
};
```

নতুন:
```typescript
const handleWatchAd = async () => {
  // ... validation
  setIsShowingAd(true);
  
  // ======= AD CODE PLACEHOLDER =======
  // আপনার Ad SDK কোড এখানে বসবে
  // Example:
  // await showRewardedAd({
  //   onComplete: () => handleAdReturned(),
  //   onError: () => handleAdError()
  // });
  // ==================================
};
```

---

### Step 3: Ad Return Handler

```typescript
const handleAdReturned = () => {
  setIsShowingAd(false);
  setAdReturned(true);
  setIsWatchingAd(true);
  setAdTimerTarget(Date.now() + 15000); // এখন timer শুরু
};

const handleAdError = () => {
  setIsShowingAd(false);
  toast.error("Ad failed to load. Please try again.");
};
```

---

### Step 4: UI States

| State | Button Display |
|-------|----------------|
| `isShowingAd = true` | "LOADING AD..." (disabled) |
| `isWatchingAd = true` | "15:000" countdown timer |
| `cooldownUntil > now` | "COOLDOWN MM:SS:MMM" |
| Default | "WATCH AD (X/10)" |

---

## Files to Modify

| File | Changes |
|------|---------|
| `src/components/trading/EarnPage.tsx` | Add ad states, placeholder function, UI states |

---

## Ad Code Integration Point

পরে আপনি যখন ad provider এর কোড দিবেন, শুধু এই একটা জায়গায় বসাতে হবে:

```typescript
// EarnPage.tsx - handleWatchAd function এ
const handleWatchAd = async () => {
  // ... validation checks
  setIsShowingAd(true);
  
  // ╔════════════════════════════════════════╗
  // ║   👇 YOUR AD CODE GOES HERE 👇         ║
  // ╚════════════════════════════════════════╝
  
  // After ad completes, call:
  // handleAdReturned();
};
```

---

## Benefits

| Feature | Description |
|---------|-------------|
| Plug-and-play | Ad কোড বসালেই কাজ করবে |
| 15s verification | Ad থেকে ফেরার পর timer শুরু |
| Error handling | Ad fail হলে retry করতে পারবে |
| Clean separation | Ad logic আলাদা, timer logic আলাদা |
