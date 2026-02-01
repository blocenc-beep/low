-- Bot Pool System Enhancement for Pool-Bound Trading
-- Add token_balance and trade limits to bot_pools

-- Step 1: Add new columns to bot_pools
ALTER TABLE public.bot_pools 
ADD COLUMN IF NOT EXISTS token_balance NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS max_usdt_per_trade NUMERIC DEFAULT 100,
ADD COLUMN IF NOT EXISTS max_token_per_trade NUMERIC DEFAULT 500;

-- Step 2: Add check constraint to ensure non-negative balances
ALTER TABLE public.bot_pools 
ADD CONSTRAINT bot_pools_usdt_balance_non_negative CHECK (usdt_balance >= 0),
ADD CONSTRAINT bot_pools_token_balance_non_negative CHECK (token_balance >= 0);

-- Step 3: Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_bot_pools_token_id ON public.bot_pools(token_id);

-- Step 4: Update bot_pool_transactions to support token transactions
ALTER TABLE public.bot_pool_transactions 
ADD COLUMN IF NOT EXISTS asset_type TEXT DEFAULT 'usdt';