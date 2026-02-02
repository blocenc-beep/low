-- Add username, full_name, and bio to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS username TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS full_name TEXT,
ADD COLUMN IF NOT EXISTS bio TEXT;

-- Create index for username lookups
CREATE INDEX IF NOT EXISTS idx_profiles_username ON public.profiles (username);

-- Create friendships table for friend requests and connections
CREATE TABLE public.friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'blocked')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(requester_id, addressee_id)
);

-- Enable RLS on friendships
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

-- RLS policies for friendships
CREATE POLICY "Users can view their own friendships"
ON public.friendships FOR SELECT
USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

CREATE POLICY "Users can create friend requests"
ON public.friendships FOR INSERT
WITH CHECK (auth.uid() = requester_id);

CREATE POLICY "Users can update friendship status they are part of"
ON public.friendships FOR UPDATE
USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

CREATE POLICY "Users can delete friendships they created or received"
ON public.friendships FOR DELETE
USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- Create private_messages table for 1-on-1 messaging
CREATE TABLE public.private_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS on private_messages
ALTER TABLE public.private_messages ENABLE ROW LEVEL SECURITY;

-- RLS policies for private_messages
CREATE POLICY "Users can view their own messages"
ON public.private_messages FOR SELECT
USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

CREATE POLICY "Users can send messages"
ON public.private_messages FOR INSERT
WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Users can update messages they received (mark as read)"
ON public.private_messages FOR UPDATE
USING (auth.uid() = receiver_id);

-- Create indexes for performance
CREATE INDEX idx_friendships_requester ON public.friendships (requester_id);
CREATE INDEX idx_friendships_addressee ON public.friendships (addressee_id);
CREATE INDEX idx_friendships_status ON public.friendships (status);
CREATE INDEX idx_private_messages_sender ON public.private_messages (sender_id);
CREATE INDEX idx_private_messages_receiver ON public.private_messages (receiver_id);
CREATE INDEX idx_private_messages_created ON public.private_messages (created_at DESC);

-- Enable realtime for private messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.private_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.friendships;

-- Function to generate random username on profile creation
CREATE OR REPLACE FUNCTION public.generate_random_username()
RETURNS TRIGGER AS $$
DECLARE
  random_suffix TEXT;
  new_username TEXT;
  email_prefix TEXT;
BEGIN
  -- Extract email prefix if available
  IF NEW.email IS NOT NULL THEN
    email_prefix := LOWER(SPLIT_PART(NEW.email, '@', 1));
    -- Clean email prefix (remove special chars)
    email_prefix := REGEXP_REPLACE(email_prefix, '[^a-z0-9]', '', 'g');
    -- Limit to 10 chars
    email_prefix := SUBSTRING(email_prefix FROM 1 FOR 10);
  ELSE
    email_prefix := 'user';
  END IF;
  
  -- Generate random suffix
  random_suffix := LOWER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 4));
  new_username := email_prefix || '_' || random_suffix;
  
  -- Only set if username is null
  IF NEW.username IS NULL THEN
    NEW.username := new_username;
  END IF;
  
  -- Set full_name from email if not set
  IF NEW.full_name IS NULL AND NEW.email IS NOT NULL THEN
    NEW.full_name := SPLIT_PART(NEW.email, '@', 1);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Trigger to auto-generate username on insert
CREATE TRIGGER trigger_generate_username
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_random_username();

-- Update existing profiles with usernames if they don't have one
UPDATE public.profiles 
SET username = LOWER(SPLIT_PART(email, '@', 1)) || '_' || LOWER(SUBSTRING(MD5(id::TEXT) FROM 1 FOR 4)),
    full_name = COALESCE(full_name, SPLIT_PART(email, '@', 1))
WHERE username IS NULL;