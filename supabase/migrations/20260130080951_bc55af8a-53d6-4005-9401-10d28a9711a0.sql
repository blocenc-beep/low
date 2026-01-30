-- Bot Pool table for token liquidity management
CREATE TABLE public.bot_pools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id uuid REFERENCES public.tokens(id) ON DELETE CASCADE NOT NULL UNIQUE,
  usdt_balance numeric NOT NULL DEFAULT 0,
  total_deposited numeric NOT NULL DEFAULT 0,
  total_withdrawn numeric NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.bot_pools ENABLE ROW LEVEL SECURITY;

-- Anyone can view bot pools (for transparency)
CREATE POLICY "Anyone can view bot pools"
ON public.bot_pools FOR SELECT
USING (true);

-- Only token creator can manage their pool
CREATE POLICY "Token creator can manage their pool"
ON public.bot_pools FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM tokens t 
    WHERE t.id = token_id 
    AND t.creator_id = auth.uid()
  )
);

-- Bot Pool Transactions log
CREATE TABLE public.bot_pool_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pool_id uuid REFERENCES public.bot_pools(id) ON DELETE CASCADE NOT NULL,
  transaction_type text NOT NULL CHECK (transaction_type IN ('deposit', 'withdraw', 'bot_usage')),
  amount numeric NOT NULL,
  description text,
  bot_id uuid REFERENCES public.market_maker_bots(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.bot_pool_transactions ENABLE ROW LEVEL SECURITY;

-- Anyone can view transactions
CREATE POLICY "Anyone can view pool transactions"
ON public.bot_pool_transactions FOR SELECT
USING (true);

-- System can insert transactions
CREATE POLICY "System can insert transactions"
ON public.bot_pool_transactions FOR INSERT
WITH CHECK (true);

-- Add pool_id reference to market_maker_bots for smart funding
ALTER TABLE public.market_maker_bots 
ADD COLUMN IF NOT EXISTS pool_id uuid REFERENCES public.bot_pools(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS auto_funding_enabled boolean DEFAULT true,
ADD COLUMN IF NOT EXISTS min_usdt_threshold numeric DEFAULT 100,
ADD COLUMN IF NOT EXISTS max_funding_request numeric DEFAULT 500;

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_bot_pools_token_id ON public.bot_pools(token_id);
CREATE INDEX IF NOT EXISTS idx_bot_pool_transactions_pool_id ON public.bot_pool_transactions(pool_id);
CREATE INDEX IF NOT EXISTS idx_market_maker_bots_pool_id ON public.market_maker_bots(pool_id);