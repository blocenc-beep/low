

# Auto-Pause Bots When No Real Users Online - Implementation Plan

## সমস্যা বিশ্লেষণ

বর্তমানে বটগুলো সবসময় চলছে - রিয়েল ইউজার থাকুক বা না থাকুক। এতে:
- অপ্রয়োজনীয় সার্ভার কস্ট
- ডাটাবেসে অপ্রয়োজনীয় ট্রেড ডাটা জমা হচ্ছে
- এনার্জি ওয়েস্ট হচ্ছে

## প্রস্তাবিত সমাধান

### 1. User Activity Tracking System

**নতুন `admin_settings` এ এন্ট্রি:**
```typescript
setting_key: 'auto_pause_settings'
setting_value: {
  enabled: true,                    // অটো-পজ ফিচার চালু/বন্ধ
  inactivity_threshold_minutes: 5,  // কত মিনিট পর inactive ধরা হবে
  min_active_users_for_bots: 1      // ন্যূনতম কতজন ইউজার থাকলে বট চলবে
}
```

### 2. User Last Active Tracking

**`profiles` টেবিলে নতুন কলাম:**
```sql
ALTER TABLE profiles ADD COLUMN last_active_at TIMESTAMP WITH TIME ZONE DEFAULT now();
```

**Frontend থেকে প্রতি ৩০ সেকেন্ডে হার্টবিট:**
```typescript
// App.tsx বা AuthContext এ
useEffect(() => {
  if (!user) return;
  
  const heartbeat = async () => {
    await supabase.from('profiles')
      .update({ last_active_at: new Date().toISOString() })
      .eq('id', user.id);
  };
  
  heartbeat(); // Immediate
  const interval = setInterval(heartbeat, 30000); // Every 30s
  
  return () => clearInterval(interval);
}, [user]);
```

### 3. Edge Functions এ Active User Check

**smart-market-maker এবং ai-traders এ চেক:**
```typescript
// Check auto-pause settings
const { data: autoPauseSettings } = await supabase
  .from('admin_settings')
  .select('setting_value')
  .eq('setting_key', 'auto_pause_settings')
  .maybeSingle();

const settings = autoPauseSettings?.setting_value || { enabled: false };

if (settings.enabled) {
  // Count active real users (last active within threshold)
  const thresholdMinutes = settings.inactivity_threshold_minutes || 5;
  const cutoffTime = new Date(Date.now() - thresholdMinutes * 60 * 1000).toISOString();
  
  // Exclude bot IDs
  const { count: activeUsers } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .gte('last_active_at', cutoffTime)
    .not('id', 'in', `(${VIRTUAL_BOT_IDS.join(',')})`);
  
  const minUsers = settings.min_active_users_for_bots || 1;
  
  if ((activeUsers || 0) < minUsers) {
    console.log(`[Bot Pause] Only ${activeUsers} active users, minimum ${minUsers} required. Skipping.`);
    return new Response(JSON.stringify({ 
      paused: true, 
      reason: 'No active users',
      activeUsers 
    }), { headers: corsHeaders });
  }
}
```

### 4. Admin Control Panel UI

**BotControlTab এ নতুন সেকশন:**
```
┌──────────────────────────────────────────────────┐
│  ⏸️ Auto-Pause Settings                          │
├──────────────────────────────────────────────────┤
│  [✓] Enable Auto-Pause when no users online     │
│                                                  │
│  Inactivity Threshold:  [5] minutes             │
│  Min Users for Bots:    [1] user(s)             │
│                                                  │
│  📊 Current Status:                             │
│     Active Users: 3                             │
│     Bot Status: RUNNING ✅                      │
│                                                  │
│  [Save Settings]                                │
└──────────────────────────────────────────────────┘
```

---

## Technical Implementation

### Database Migration

```sql
-- Add last_active_at column to profiles
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP WITH TIME ZONE DEFAULT now();

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_profiles_last_active 
ON profiles(last_active_at) WHERE last_active_at IS NOT NULL;

-- Insert default auto-pause settings
INSERT INTO admin_settings (setting_key, setting_value, description)
VALUES (
  'auto_pause_settings',
  '{"enabled": false, "inactivity_threshold_minutes": 5, "min_active_users_for_bots": 1}',
  'Auto-pause bots when no real users are online'
) ON CONFLICT (setting_key) DO NOTHING;
```

### Files to Edit

| File | Change |
|------|--------|
| `src/App.tsx` or `src/pages/Index.tsx` | Add heartbeat system for logged-in users |
| `supabase/functions/smart-market-maker/index.ts` | Add active user check at start |
| `supabase/functions/ai-traders/index.ts` | Add active user check at start |
| `src/components/admin/tabs/BotControlTab.tsx` | Add Auto-Pause settings UI |

---

## Flow Diagram

```
User Activity Flow:
┌─────────────────────────────────────────────────────────────┐
│  User logs in → Heartbeat starts (every 30s)                │
│       ↓                                                      │
│  profiles.last_active_at = now()                            │
│       ↓                                                      │
│  User closes app → Heartbeat stops                          │
│       ↓                                                      │
│  5 minutes later → last_active_at becomes stale             │
└─────────────────────────────────────────────────────────────┘

Bot Decision Flow:
┌─────────────────────────────────────────────────────────────┐
│  Edge Function called                                        │
│       ↓                                                      │
│  Check auto_pause_settings.enabled                          │
│       ↓                                                      │
│  Count profiles WHERE last_active_at > (now - 5min)         │
│       ↓                                                      │
│  Active users >= min_users? ─── YES ──→ RUN BOTS            │
│       ↓ NO                                                   │
│  Return { paused: true }                                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Expected Behavior

এই changes এর পরে:

| Scenario | Bot Behavior |
|----------|--------------|
| 3 users online, threshold = 1 | ✅ Bots RUN |
| 1 user online, threshold = 1 | ✅ Bots RUN |
| 0 users online, threshold = 1 | ⏸️ Bots PAUSED |
| Feature disabled | ✅ Bots always RUN |

**Benefits:**
- 🔋 সার্ভার কস্ট কমবে (ইউজার না থাকলে কোনো প্রসেসিং নেই)
- 💾 ডাটাবেস স্পেস বাঁচবে
- 📊 Admin real-time দেখতে পারবে কতজন অনলাইন

