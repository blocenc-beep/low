
# ProfileSettingsSheet Optimization & Instagram-Style Makeover

## সমস্যা চিহ্নিত

### Performance Issues
| সমস্যা | কারণ | Impact |
|--------|------|--------|
| Multiple DB calls on open | 5টি separate Supabase queries প্রতিবার sheet open হলে | Lag & slow loading |
| extractDominantColor() heavy | Canvas-based image processing প্রতিবার | Blocking main thread |
| useReferral() realtime subscription | প্রতিটি open এ নতুন channel create | Memory leak potential |
| LevelProgressModal 100 levels render | 100টি tier item সবসময় render ready | Unnecessary DOM |
| Daily XP award on every open | awardDailyLoginXP() প্রতিবার call হচ্ছে | Duplicate API calls |

### UI/UX সমস্যা
- Too much information একসাথে (overwhelming)
- Followers/Following count নেই main view তে
- Instagram-style profile navigation নেই
- Settings items "coming soon" toast দেখায়

---

## Solution Overview

### Part 1: Performance Optimization

**Lazy Loading & Caching:**
```typescript
// Profile data একবার load, cache করে রাখা
const [profileLoaded, setProfileLoaded] = useState(false);

useEffect(() => {
  if (open && !profileLoaded) {
    loadProfileOnce();
  }
}, [open, profileLoaded]);
```

**Image Color Caching:**
```typescript
// Avatar color localStorage এ cache করা
const cachedColor = localStorage.getItem(`avatar_color_${userId}`);
if (cachedColor) {
  setAvatarBgColor(cachedColor);
} else {
  // Only extract if not cached
  const color = await extractDominantColor(url);
  localStorage.setItem(`avatar_color_${userId}`, color);
}
```

**Single Combined Query:**
```typescript
// 5 queries → 1 combined query
const { data } = await supabase.rpc('get_profile_stats', { user_id: userId });
// Returns: profile, holdings_count, trades_count, followers, following
```

---

### Part 2: Instagram-Style UI Redesign

**New Layout Structure:**
```text
┌─────────────────────────────────────┐
│         ─── (drag handle)           │
├─────────────────────────────────────┤
│  [Avatar]                           │
│  Username      [Edit Profile] btn   │
│  @handle                            │
│  Bio text here...                   │
├─────────────────────────────────────┤
│  [123]     │  [456]    │  [789]     │
│  Posts     │ Followers │ Following  │
├─────────────────────────────────────┤
│  [Message] [Add Friend/Following]   │ ← Action buttons
├─────────────────────────────────────┤
│  ⬜ Level Progress Bar              │
│  🌱 Bronze Lv.1 • 114 XP           │
├─────────────────────────────────────┤
│  💰 Balance Card (collapsed)        │
├─────────────────────────────────────┤
│  ⚙️ Settings                        │
│  🔔 Notifications                   │
│  🌐 Language                        │
│  🚪 Log Out                         │
└─────────────────────────────────────┘
```

---

### Part 3: Friends/Followers System Integration

**Stats Row (Instagram-style):**
```typescript
<div className="flex justify-around py-4 border-y">
  <button onClick={() => setActiveTab('posts')}>
    <span className="font-bold">{tradesCount}</span>
    <span className="text-muted-foreground text-xs">Trades</span>
  </button>
  <button onClick={() => openFollowersModal()}>
    <span className="font-bold">{followersCount}</span>
    <span className="text-muted-foreground text-xs">Followers</span>
  </button>
  <button onClick={() => openFollowingModal()}>
    <span className="font-bold">{followingCount}</span>
    <span className="text-muted-foreground text-xs">Following</span>
  </button>
</div>
```

**New Components Needed:**
1. `FollowersModal` - List of followers with follow back option
2. `FollowingModal` - List of following with unfollow option  
3. Simplified `ProfileHeader` component

---

## Files to Modify

| File | Changes |
|------|---------|
| `src/components/trading/ProfileSettingsSheet.tsx` | Complete redesign - lighter, Instagram-style |
| `src/lib/levelSystem.ts` | No change (already optimized) |
| `src/hooks/useReferral.ts` | Add caching, lazy subscription |

### New Files to Create

| File | Purpose |
|------|---------|
| `src/components/social/FollowersModal.tsx` | Show followers list |
| `src/components/social/FollowingModal.tsx` | Show following list |
| `src/hooks/useProfileStats.ts` | Cached profile data hook |

---

## Technical Implementation

### 1. New useProfileStats Hook (Cached + Combined Query)
```typescript
export const useProfileStats = (userId: string | null, enabled: boolean) => {
  // Only fetch when sheet opens (enabled = true)
  // Cache results in state
  // Single combined Supabase query
  // Lazy realtime subscription
}
```

### 2. Simplified ProfileSettingsSheet Structure
```typescript
<Sheet>
  {/* Simple header - no heavy gradients */}
  <ProfileHeader 
    avatar={avatarUrl}
    name={userName}
    username={username}
    onEdit={() => setEditing(true)}
  />
  
  {/* Instagram stats row */}
  <StatsRow 
    trades={tradesCount}
    followers={followersCount}
    following={followingCount}
    onFollowersClick={() => setShowFollowers(true)}
    onFollowingClick={() => setShowFollowing(true)}
  />
  
  {/* Compact Level Card */}
  <LevelCard level={levelInfo} xp={xp} compact />
  
  {/* Balance Card - collapsible */}
  <BalanceCard balance={balance} collapsed />
  
  {/* Clean menu list */}
  <MenuList items={menuItems} />
</Sheet>
```

### 3. Database Function for Combined Stats
```sql
CREATE OR REPLACE FUNCTION get_profile_stats(p_user_id UUID)
RETURNS JSON AS $$
SELECT json_build_object(
  'profile', (SELECT row_to_json(p) FROM profiles p WHERE id = p_user_id),
  'holdings_count', (SELECT COUNT(*) FROM holdings WHERE user_id = p_user_id),
  'trades_count', (SELECT COUNT(*) FROM trades WHERE buyer_id = p_user_id OR seller_id = p_user_id),
  'followers_count', (SELECT COUNT(*) FROM friendships WHERE addressee_id = p_user_id AND status = 'accepted'),
  'following_count', (SELECT COUNT(*) FROM friendships WHERE requester_id = p_user_id AND status = 'accepted')
);
$$ LANGUAGE sql;
```

---

## Performance Gains Expected

| Metric | Before | After |
|--------|--------|-------|
| DB Queries on open | 5 | 1 (RPC) |
| Time to interactive | ~800ms | ~200ms |
| DOM nodes | ~400 | ~150 |
| Re-renders | Many | Minimal (cached) |
| Memory usage | High (subscriptions) | Low (lazy) |

---

## Visual Changes Summary

**Before:**
- Heavy gradient backgrounds
- Large avatar with animated glow
- Full XP card with progress
- All 100 levels accessible
- Overwhelming information

**After:**
- Clean white/dark background
- Simple avatar with subtle border
- Compact level badge
- Instagram-style stats row
- Followers/Following clickable
- Collapsible sections
- Smooth 60fps scrolling
