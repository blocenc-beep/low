-- নতুন aggregated lottery_entries table তৈরি
CREATE TABLE public.lottery_entries (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  round_id uuid REFERENCES public.lottery_rounds(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  ticket_count integer NOT NULL DEFAULT 1,
  total_paid numeric NOT NULL DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  UNIQUE(round_id, user_id)
);

-- RLS enable করুন
ALTER TABLE public.lottery_entries ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view all entries" 
  ON public.lottery_entries FOR SELECT USING (true);

CREATE POLICY "Users can insert their own entries" 
  ON public.lottery_entries FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own entries" 
  ON public.lottery_entries FOR UPDATE 
  USING (auth.uid() = user_id);

-- Realtime enable
ALTER PUBLICATION supabase_realtime ADD TABLE public.lottery_entries;

-- Index for fast lookups
CREATE INDEX idx_lottery_entries_round ON public.lottery_entries(round_id);
CREATE INDEX idx_lottery_entries_user ON public.lottery_entries(user_id);

-- RPC function for atomic ticket purchase (INSERT or INCREMENT)
CREATE OR REPLACE FUNCTION buy_lottery_tickets(
  p_round_id uuid,
  p_user_id uuid,
  p_ticket_count integer,
  p_amount_paid numeric
) RETURNS json AS $$
DECLARE
  v_result json;
BEGIN
  -- Upsert entry (insert or increment existing)
  INSERT INTO lottery_entries (round_id, user_id, ticket_count, total_paid, updated_at)
  VALUES (p_round_id, p_user_id, p_ticket_count, p_amount_paid, now())
  ON CONFLICT (round_id, user_id) DO UPDATE
  SET 
    ticket_count = lottery_entries.ticket_count + p_ticket_count,
    total_paid = lottery_entries.total_paid + p_amount_paid,
    updated_at = now()
  RETURNING json_build_object(
    'ticket_count', ticket_count,
    'total_paid', total_paid
  ) INTO v_result;
  
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;