-- Create the update_updated_at_column function first
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create mining_sessions table for tracking user mining
CREATE TABLE public.mining_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  hash_rate NUMERIC NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMP WITH TIME ZONE,
  ends_at TIMESTAMP WITH TIME ZONE,
  total_mined NUMERIC NOT NULL DEFAULT 0,
  boosts_used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create mining_earnings table for tracking earnings history
CREATE TABLE public.mining_earnings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  session_id UUID REFERENCES public.mining_sessions(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  source TEXT NOT NULL DEFAULT 'mining',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.mining_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_earnings ENABLE ROW LEVEL SECURITY;

-- RLS policies for mining_sessions
CREATE POLICY "Users can view their own mining sessions" 
ON public.mining_sessions FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own mining sessions" 
ON public.mining_sessions FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own mining sessions" 
ON public.mining_sessions FOR UPDATE 
USING (auth.uid() = user_id);

-- RLS policies for mining_earnings
CREATE POLICY "Users can view their own mining earnings" 
ON public.mining_earnings FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own mining earnings" 
ON public.mining_earnings FOR INSERT 
WITH CHECK (auth.uid() = user_id);

-- Create updated_at trigger
CREATE TRIGGER update_mining_sessions_updated_at
BEFORE UPDATE ON public.mining_sessions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();