-- Create token_collateral_locks table for token-backed loans
CREATE TABLE public.token_collateral_locks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  loan_id uuid REFERENCES public.loans(id) ON DELETE CASCADE,
  token_id uuid REFERENCES public.tokens(id),
  token_amount numeric NOT NULL DEFAULT 0,
  locked_price numeric NOT NULL DEFAULT 0,
  current_value numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'locked',
  created_at timestamp with time zone DEFAULT now()
);

-- Enable RLS on token_collateral_locks
ALTER TABLE public.token_collateral_locks ENABLE ROW LEVEL SECURITY;

-- RLS policies for token_collateral_locks
CREATE POLICY "Users can view own token collateral"
  ON public.token_collateral_locks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own token collateral"
  ON public.token_collateral_locks FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can update token collateral"
  ON public.token_collateral_locks FOR UPDATE
  USING (true);

-- Add new columns to loans table for token-backed loans
ALTER TABLE public.loans 
ADD COLUMN IF NOT EXISTS collateral_type text DEFAULT 'balance',
ADD COLUMN IF NOT EXISTS collateral_token_id uuid REFERENCES public.tokens(id),
ADD COLUMN IF NOT EXISTS collateral_token_amount numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS collateral_locked_price numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS health_factor numeric DEFAULT 999,
ADD COLUMN IF NOT EXISTS liquidation_price numeric DEFAULT 0;

-- Add new columns to savings_pool for interest distribution tracking
ALTER TABLE public.savings_pool
ADD COLUMN IF NOT EXISTS total_interest_earned numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS saver_share_percent numeric DEFAULT 55,
ADD COLUMN IF NOT EXISTS admin_share_percent numeric DEFAULT 28;

-- Create index for faster token collateral lookups
CREATE INDEX IF NOT EXISTS idx_token_collateral_user ON public.token_collateral_locks(user_id);
CREATE INDEX IF NOT EXISTS idx_token_collateral_loan ON public.token_collateral_locks(loan_id);
CREATE INDEX IF NOT EXISTS idx_token_collateral_status ON public.token_collateral_locks(status);