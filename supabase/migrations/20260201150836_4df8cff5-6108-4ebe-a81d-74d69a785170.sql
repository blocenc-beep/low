-- Add pre-market columns to tokens table
ALTER TABLE public.tokens 
ADD COLUMN IF NOT EXISTS premarket_price NUMERIC DEFAULT NULL,
ADD COLUMN IF NOT EXISTS premarket_amount NUMERIC DEFAULT NULL,
ADD COLUMN IF NOT EXISTS premarket_sold NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS premarket_end_date TIMESTAMPTZ DEFAULT NULL;

-- Create index for pre-market queries
CREATE INDEX IF NOT EXISTS idx_tokens_premarket_status ON public.tokens (status) WHERE status = 'premarket';