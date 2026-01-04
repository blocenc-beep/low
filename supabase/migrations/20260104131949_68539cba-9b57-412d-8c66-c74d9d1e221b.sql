-- Create lottery_rounds table
CREATE TABLE public.lottery_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_number integer NOT NULL,
  pot_amount numeric DEFAULT 0,
  ticket_price numeric DEFAULT 2,
  start_time timestamptz DEFAULT now(),
  end_time timestamptz,
  winner_id uuid,
  winner_ticket_number integer,
  total_tickets integer DEFAULT 0,
  status text DEFAULT 'active',
  created_at timestamptz DEFAULT now()
);

-- Create lottery_tickets table
CREATE TABLE public.lottery_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid REFERENCES public.lottery_rounds(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  ticket_number integer NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.lottery_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lottery_tickets ENABLE ROW LEVEL SECURITY;

-- RLS Policies for lottery_rounds
CREATE POLICY "Anyone can view lottery rounds" 
  ON public.lottery_rounds FOR SELECT 
  USING (true);

CREATE POLICY "System can insert lottery rounds" 
  ON public.lottery_rounds FOR INSERT 
  WITH CHECK (true);

CREATE POLICY "System can update lottery rounds" 
  ON public.lottery_rounds FOR UPDATE 
  USING (true);

-- RLS Policies for lottery_tickets
CREATE POLICY "Anyone can view lottery tickets" 
  ON public.lottery_tickets FOR SELECT 
  USING (true);

CREATE POLICY "Authenticated users can buy tickets" 
  ON public.lottery_tickets FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- Enable realtime for lottery tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.lottery_rounds;
ALTER PUBLICATION supabase_realtime ADD TABLE public.lottery_tickets;

-- Create initial lottery round (hourly, ends in 1 hour)
INSERT INTO public.lottery_rounds (round_number, pot_amount, ticket_price, end_time, status)
VALUES (1, 0, 2, now() + interval '1 hour', 'active');