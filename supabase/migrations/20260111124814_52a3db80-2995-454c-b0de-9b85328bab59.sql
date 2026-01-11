-- Update handle_new_user function to start with $0 balance instead of $10,000
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, email, balance)
  VALUES (NEW.id, NEW.email, 0);  -- Start with $0 balance
  RETURN NEW;
END;
$function$;

-- Create prediction rounds table for the new mini-game
CREATE TABLE IF NOT EXISTS public.prediction_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id uuid REFERENCES public.tokens(id),
  start_time timestamptz NOT NULL DEFAULT now(),
  end_time timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
  starting_price numeric NOT NULL,
  ending_price numeric,
  result text, -- 'up', 'down', 'flat'
  total_pot numeric DEFAULT 0,
  up_pot numeric DEFAULT 0,
  down_pot numeric DEFAULT 0,
  status text DEFAULT 'active',
  created_at timestamptz DEFAULT now()
);

-- Create prediction bets table
CREATE TABLE IF NOT EXISTS public.prediction_bets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid REFERENCES public.prediction_rounds(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  prediction text NOT NULL, -- 'up' or 'down'
  amount numeric NOT NULL,
  payout numeric DEFAULT 0,
  claimed boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS on prediction tables
ALTER TABLE public.prediction_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prediction_bets ENABLE ROW LEVEL SECURITY;

-- RLS policies for prediction_rounds (public read, system write)
CREATE POLICY "Anyone can view prediction rounds" ON public.prediction_rounds
  FOR SELECT USING (true);

CREATE POLICY "System can insert prediction rounds" ON public.prediction_rounds
  FOR INSERT WITH CHECK (true);

CREATE POLICY "System can update prediction rounds" ON public.prediction_rounds
  FOR UPDATE USING (true);

-- RLS policies for prediction_bets
CREATE POLICY "Anyone can view prediction bets" ON public.prediction_bets
  FOR SELECT USING (true);

CREATE POLICY "Authenticated users can place bets" ON public.prediction_bets
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own bets" ON public.prediction_bets
  FOR UPDATE USING (auth.uid() = user_id);

-- Create chat_messages_archive table for archiving old messages
CREATE TABLE IF NOT EXISTS public.chat_messages_archive (
  id uuid PRIMARY KEY,
  sender_id uuid NOT NULL,
  message text NOT NULL,
  gift_amount numeric DEFAULT 0,
  gift_recipient_id uuid,
  created_at timestamptz
);

-- Enable RLS on archive table
ALTER TABLE public.chat_messages_archive ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read archived messages" ON public.chat_messages_archive
  FOR SELECT USING (true);