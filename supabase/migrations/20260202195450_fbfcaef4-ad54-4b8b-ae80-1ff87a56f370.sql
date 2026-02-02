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