-- Create ad watch progress table for server-side tracking
CREATE TABLE public.ad_watch_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  ads_watched INTEGER NOT NULL DEFAULT 0,
  last_watch_at TIMESTAMPTZ,
  cycle_cooldown_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create trigger to validate ads_watched range (instead of CHECK constraint)
CREATE OR REPLACE FUNCTION public.validate_ads_watched()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.ads_watched < 0 OR NEW.ads_watched > 10 THEN
    RAISE EXCEPTION 'ads_watched must be between 0 and 10';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_ads_watched_trigger
BEFORE INSERT OR UPDATE ON public.ad_watch_progress
FOR EACH ROW
EXECUTE FUNCTION public.validate_ads_watched();

-- Enable RLS
ALTER TABLE public.ad_watch_progress ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view own progress"
  ON public.ad_watch_progress FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own progress"
  ON public.ad_watch_progress FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own progress"
  ON public.ad_watch_progress FOR UPDATE
  USING (auth.uid() = user_id);