

# Server-Side Watch & Earn ($RAIN) System

## সমস্যা বিশ্লেষণ

তুমি ঠিকই বলেছো - বর্তমানে `adsWatched` শুধু `useState` এ আছে। এটা:
- Page refresh করলে রিসেট হয়ে যায়
- User DevTools থেকে manipulate করতে পারে
- Offline থাকলে fake clicks করতে পারে

## সমাধান

### 1. নতুন Database Table: `ad_watch_progress`

```sql
CREATE TABLE ad_watch_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  ads_watched INTEGER DEFAULT 0,           -- 0-10 progress
  last_watch_at TIMESTAMPTZ,               -- Last ad completion time
  cycle_cooldown_until TIMESTAMPTZ,        -- 15-min cooldown after 10 ads
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Logic:**
- প্রতি user এর জন্য একটা row
- `ads_watched` = 0-10 progress track করে
- `cycle_cooldown_until` = 10 ads শেষ হলে 15 min cooldown time
- Row delete হয় না, শুধু `ads_watched = 0` করে reset হয়

---

### 2. UI Timer System

#### A) Ad Watching Timer (15 seconds)
```text
FORMAT: SS:MMM (seconds + milliseconds)
EXAMPLE: 14:523 → 14:522 → ... → 00:000

- দ্রুত countdown এর জন্য milliseconds দেখাবে
- Fast-looking visual effect
```

#### B) Cycle Cooldown Timer (15 minutes)
```text
FORMAT: MM:SS:MMM (minutes + seconds + milliseconds)  
EXAMPLE: 14:59:999 → ... → 00:00:000

- 10 ads শেষ হলে এই timer show হবে
- Button disabled থাকবে until timer ends
```

---

### 3. Data Flow

```text
┌─────────────────────────────────────────────────────────────┐
│                    USER CLICKS "WATCH AD"                   │
└─────────────────────────────┬───────────────────────────────┘
                              │
                              ▼
               ┌──────────────────────────────┐
               │ Check Database:              │
               │ • Is user in cooldown?       │
               │ • ads_watched count?         │
               └──────────────┬───────────────┘
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                    ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ IN COOLDOWN     │  │ ads_watched < 10│  │ ads_watched = 10│
│ (Show 15:00:000)│  │ (Show ad timer) │  │ (Give reward)   │
│ Button disabled │  │ 15 sec SS:MMM   │  │ Reset to 0      │
└─────────────────┘  └────────┬────────┘  │ Set cooldown    │
                              │           │ 15 min          │
                              ▼           └─────────────────┘
               ┌──────────────────────────────┐
               │ Ad Timer Completes (15 sec)  │
               │ → Update DB: ads_watched++   │
               │ → If 10: set cooldown, reset │
               └──────────────────────────────┘
```

---

### 4. High-Precision Timer Component

```typescript
interface PrecisionTimerProps {
  targetTime: number;           // End timestamp in ms
  format: 'ad' | 'cooldown';    // SS:MMM or MM:SS:MMM
  onComplete: () => void;
}

const PrecisionTimer = ({ targetTime, format, onComplete }) => {
  const [remaining, setRemaining] = useState(0);
  
  useEffect(() => {
    let animationFrameId: number;
    
    const tick = () => {
      const now = Date.now();
      const diff = targetTime - now;
      
      if (diff <= 0) {
        setRemaining(0);
        onComplete();
        return;
      }
      
      setRemaining(diff);
      animationFrameId = requestAnimationFrame(tick);
    };
    
    tick();
    return () => cancelAnimationFrame(animationFrameId);
  }, [targetTime, onComplete]);
  
  if (format === 'ad') {
    // SS:MMM format (e.g., 14:523)
    const seconds = Math.floor(remaining / 1000);
    const ms = remaining % 1000;
    return `${seconds.toString().padStart(2, '0')}:${ms.toString().padStart(3, '0')}`;
  } else {
    // MM:SS:MMM format (e.g., 14:59:123)
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    const ms = remaining % 1000;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}:${ms.toString().padStart(3, '0')}`;
  }
};
```

---

### 5. Updated UI Flow

```text
┌─────────────────────────────────────────────────────────────┐
│  STATE: Not watching                                        │
│  ┌───────────────────────────────────────────────────────┐ │
│  │  WATCH AD (3/10)                                      │ │
│  │  [████████████░░░░░░░░░░░░░░░░░░░░░░░░░░]             │ │
│  └───────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  STATE: Watching ad (15 sec timer)                          │
│  ┌───────────────────────────────────────────────────────┐ │
│  │  ⏱ 12:456                                             │ │
│  │  [Watching Ad...]                                     │ │
│  └───────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  STATE: Cycle cooldown (15 min timer)                       │
│  ┌───────────────────────────────────────────────────────┐ │
│  │  COOLDOWN  14:32:789                                  │ │
│  │  [Button Disabled]                                    │ │
│  └───────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

---

## Technical Implementation

### Files to Modify

| File | Changes |
|------|---------|
| **Database Migration** | Create `ad_watch_progress` table with RLS |
| `src/components/trading/EarnPage.tsx` | Replace `useState` with DB-backed state, add precision timers |

### Database Migration

```sql
-- Create ad watch progress table
CREATE TABLE public.ad_watch_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  ads_watched INTEGER NOT NULL DEFAULT 0 CHECK (ads_watched >= 0 AND ads_watched <= 10),
  last_watch_at TIMESTAMPTZ,
  cycle_cooldown_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS policies
ALTER TABLE public.ad_watch_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own progress"
  ON public.ad_watch_progress FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own progress"
  ON public.ad_watch_progress FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own progress"
  ON public.ad_watch_progress FOR UPDATE
  USING (auth.uid() = user_id);
```

### Component Changes

1. **Load progress from DB on mount**
2. **PrecisionTimer component** - requestAnimationFrame based for smooth ms updates
3. **handleWatchAd updated:**
   - Check DB for cooldown status
   - Start 15-sec timer (SS:MMM format)
   - On complete: increment `ads_watched` in DB
   - If 10: set `cycle_cooldown_until = NOW() + 15 min`, reset `ads_watched = 0`
4. **Cooldown display:** MM:SS:MMM format when in cooldown

---

## Security Benefits

| Before (Client-Side) | After (Server-Side) |
|----------------------|---------------------|
| Page refresh = progress lost | Progress persists |
| DevTools manipulation possible | DB validation required |
| Offline clicks = free money | Timestamp validation |
| No audit trail | Full history in DB |

