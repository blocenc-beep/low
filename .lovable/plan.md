
# Ad Watch System - Complete Redesign with Real Verification

## সমস্যা বিশ্লেষণ

### Current Issues:
1. **Fake Timer**: 15-second timer ক্লিক করলেই শুরু হয়, কোনো real ad দেখানো হয় না
2. **No External Redirect**: User কে কোথাও নিয়ে যায় না
3. **No Verification**: User আসলে ad দেখেছে কিনা সেটা verify করে না
4. **Easy to Cheat**: যে কেউ timer শেষ করে reward নিতে পারে

---

## Solution Overview

```text
┌────────────────────────────────────────────────────────────────┐
│                    NEW AD WATCH FLOW                           │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  1. User clicks "WATCH AD"                                     │
│          ↓                                                     │
│  2. Record departure time in state                             │
│          ↓                                                     │
│  3. Open Ad URL in new tab/window                              │
│          ↓                                                     │
│  4. Main app shows "Watching... 10s Required"                  │
│     with large countdown timer                                 │
│          ↓                                                     │
│  5. Monitor: Did user stay 10+ seconds?                        │
│          ↓                                                     │
│  ┌──────┴──────┐                                               │
│  │             │                                               │
│ YES           NO (returned early)                              │
│  │             │                                               │
│  ↓             ↓                                               │
│ SUCCESS     FAILURE                                            │
│ +$0.80      "No reward - must watch full ad"                   │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

---

## Part 1: State Management Changes

### File: `src/components/trading/EarnPage.tsx`

নতুন states যোগ করতে হবে:

```typescript
// Ad watching states - enhanced
const [adDepartureTime, setAdDepartureTime] = useState<number | null>(null);
const [adTabOpened, setAdTabOpened] = useState(false);
const [adWatchRequired, setAdWatchRequired] = useState(10000); // 10 seconds
const [earlyReturnDetected, setEarlyReturnDetected] = useState(false);

// Ad URL (placeholder - user will provide real URL)
const AD_URL = "YOUR_AD_URL_HERE"; // User will replace this
const MIN_WATCH_TIME = 10000; // 10 seconds minimum
```

---

## Part 2: New handleWatchAd Flow

### File: `src/components/trading/EarnPage.tsx`

```typescript
const handleWatchAd = async () => {
  // ... existing auth checks ...
  
  // Record departure time
  const departureTime = Date.now();
  setAdDepartureTime(departureTime);
  setIsShowingAd(true);
  setEarlyReturnDetected(false);
  
  // Open ad in new tab
  const adWindow = window.open(AD_URL, '_blank');
  setAdTabOpened(true);
  
  // Start monitoring
  setIsWatchingAd(true);
  setAdTimerTarget(departureTime + MIN_WATCH_TIME);
};
```

---

## Part 3: Return Detection with Visibility API

### File: `src/components/trading/EarnPage.tsx`

```typescript
// Monitor when user returns to tab
useEffect(() => {
  if (!adDepartureTime || !isWatchingAd) return;
  
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible' && adDepartureTime) {
      const timeAway = Date.now() - adDepartureTime;
      
      if (timeAway < MIN_WATCH_TIME) {
        // Returned too early!
        setEarlyReturnDetected(true);
        setIsWatchingAd(false);
        setAdDepartureTime(null);
        toast.error("⚠️ Ad not completed! You must watch for at least 10 seconds.", {
          duration: 4000,
        });
      }
    }
  };
  
  document.addEventListener('visibilitychange', handleVisibilityChange);
  
  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}, [adDepartureTime, isWatchingAd]);
```

---

## Part 4: Enhanced UI with Large Timer

### Button States:

```text
┌─────────────────────────────────────────────┐
│  STATE 1: Ready to Watch                    │
│  ┌───────────────────────────────────────┐  │
│  │  ▶  WATCH AD (3/10)                   │  │
│  └───────────────────────────────────────┘  │
│                                             │
│  STATE 2: Watching Ad (10s required)        │
│  ┌───────────────────────────────────────┐  │
│  │  ⏱️  WATCHING...                      │  │
│  │                                       │  │
│  │       ██  ██  :  ██  ██  ██           │  │
│  │        0   8  :   5   2   3           │  │
│  │           (08:523)                    │  │
│  │                                       │  │
│  │  Stay on ad page until timer ends!    │  │
│  └───────────────────────────────────────┘  │
│                                             │
│  STATE 3: Early Return (No Reward)          │
│  ┌───────────────────────────────────────┐  │
│  │  ❌  NO REWARD                        │  │
│  │  You returned after only 4.2 seconds  │  │
│  │  Must watch full 10 seconds           │  │
│  │  [TRY AGAIN]                          │  │
│  └───────────────────────────────────────┘  │
│                                             │
│  STATE 4: Success!                          │
│  ┌───────────────────────────────────────┐  │
│  │  ✅  +$0.80 EARNED!                   │  │
│  └───────────────────────────────────────┘  │
└─────────────────────────────────────────────┘
```

---

## Part 5: Anti-Cheat Measures

### Protection Layers:

| Protection | Method |
|------------|--------|
| **1. Visibility API** | Detect when user returns to main tab |
| **2. Focus Detection** | window.onblur/onfocus events |
| **3. Minimum Time** | Must stay away for 10 seconds |
| **4. Server Validation** | Timestamp checked server-side |
| **5. Rate Limiting** | Already have 15-min cooldown after 10 ads |

### Additional Security:

```typescript
// Track focus/blur events
useEffect(() => {
  const handleBlur = () => {
    // Tab lost focus (user went to ad)
    if (adTabOpened && !adDepartureTime) {
      setAdDepartureTime(Date.now());
    }
  };
  
  const handleFocus = () => {
    // Tab regained focus (user returned)
    if (adDepartureTime && isWatchingAd) {
      const timeAway = Date.now() - adDepartureTime;
      if (timeAway < MIN_WATCH_TIME) {
        handleEarlyReturn(timeAway);
      }
    }
  };
  
  window.addEventListener('blur', handleBlur);
  window.addEventListener('focus', handleFocus);
  
  return () => {
    window.removeEventListener('blur', handleBlur);
    window.removeEventListener('focus', handleFocus);
  };
}, [adDepartureTime, isWatchingAd, adTabOpened]);
```

---

## Part 6: Large Timer Display (When Watching)

### New UI Component:

```typescript
// Large timer display during ad watch
{isWatchingAd && adTimerTarget && (
  <div className="w-full rounded-xl p-6 text-center relative overflow-hidden"
    style={{
      background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
      border: "2px solid rgba(16,185,129,0.5)",
    }}
  >
    <div className="text-sm text-emerald-400/70 mb-2">
      ⏱️ WATCHING AD - STAY ON AD PAGE
    </div>
    
    {/* LARGE TIMER */}
    <div className="text-5xl font-mono font-black text-emerald-400 mb-3">
      <PrecisionTimer 
        targetTime={adTimerTarget} 
        format="ad" 
        onComplete={handleAdComplete} 
      />
    </div>
    
    <div className="text-xs text-emerald-300/60">
      Return here after timer ends to claim reward
    </div>
    
    {/* Progress bar */}
    <div className="mt-4 h-2 rounded-full bg-black/40 overflow-hidden">
      <div 
        className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400"
        style={{ 
          width: `${((MIN_WATCH_TIME - remaining) / MIN_WATCH_TIME) * 100}%`,
          transition: "width 100ms linear" 
        }}
      />
    </div>
  </div>
)}
```

---

## Part 7: Early Return Error State

```typescript
// Show error if user returned too early
{earlyReturnDetected && (
  <div className="w-full rounded-xl p-4 text-center"
    style={{
      background: "linear-gradient(135deg, #450a0a 0%, #7f1d1d 100%)",
      border: "2px solid rgba(239,68,68,0.5)",
    }}
  >
    <div className="text-red-400 font-bold text-lg mb-2">
      ❌ NO REWARD EARNED
    </div>
    <div className="text-sm text-red-300/80 mb-3">
      You must watch the ad for at least 10 seconds
    </div>
    <Button 
      onClick={() => {
        setEarlyReturnDetected(false);
      }}
      className="bg-red-500 hover:bg-red-600"
    >
      TRY AGAIN
    </Button>
  </div>
)}
```

---

## Implementation Files

| File | Changes |
|------|---------|
| `src/components/trading/EarnPage.tsx` | New states, enhanced handleWatchAd, visibility detection, large timer UI, early return handling |
| `src/components/trading/PrecisionTimer.tsx` | Optional: Add "large" format for bigger display |

---

## Placeholder for Ad URL

User বলেছে ad code পরে দিবে, তাই একটা placeholder রাখা হবে:

```typescript
// ╔════════════════════════════════════════════════════════════════╗
// ║  👇 REPLACE WITH YOUR AD URL 👇                                 ║
// ║  const AD_URL = "https://your-ad-network.com/ad/123";          ║
// ╚════════════════════════════════════════════════════════════════╝
const AD_URL = "https://example.com/ad-placeholder";
```

---

## Expected Result

1. User clicks "WATCH AD" → New tab opens with ad
2. Main app shows large 10-second countdown timer
3. If user returns before 10 seconds → Red error "NO REWARD"
4. If user stays 10+ seconds and returns → Success, $0.80 added
5. Anti-cheat: Visibility API + Focus events + Server timestamp
6. User friendly error messages

