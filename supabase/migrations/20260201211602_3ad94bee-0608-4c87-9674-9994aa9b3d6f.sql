-- Gift Drops table for pinned claimable gifts in chat
CREATE TABLE public.gift_drops (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID NOT NULL,
  total_amount NUMERIC NOT NULL CHECK (total_amount > 0),
  amount_per_person NUMERIC NOT NULL,
  max_claimers INTEGER NOT NULL CHECK (max_claimers >= 1),
  claimed_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired')),
  message TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Gift Claims table for tracking who claimed
CREATE TABLE public.gift_claims (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  gift_drop_id UUID NOT NULL REFERENCES public.gift_drops(id) ON DELETE CASCADE,
  claimer_id UUID NOT NULL,
  amount_received NUMERIC NOT NULL,
  claimed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(gift_drop_id, claimer_id)
);

-- Enable RLS
ALTER TABLE public.gift_drops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_claims ENABLE ROW LEVEL SECURITY;

-- RLS Policies for gift_drops
CREATE POLICY "Anyone can view active gift drops"
  ON public.gift_drops FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create gift drops"
  ON public.gift_drops FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "System can update gift drops"
  ON public.gift_drops FOR UPDATE
  USING (true);

-- RLS Policies for gift_claims
CREATE POLICY "Anyone can view claims"
  ON public.gift_claims FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can claim"
  ON public.gift_claims FOR INSERT
  WITH CHECK (auth.uid() = claimer_id);

-- Enable realtime for gift drops
ALTER PUBLICATION supabase_realtime ADD TABLE public.gift_drops;
ALTER PUBLICATION supabase_realtime ADD TABLE public.gift_claims;

-- Index for faster queries
CREATE INDEX idx_gift_drops_status ON public.gift_drops(status);
CREATE INDEX idx_gift_drops_expires_at ON public.gift_drops(expires_at);
CREATE INDEX idx_gift_claims_drop_id ON public.gift_claims(gift_drop_id);