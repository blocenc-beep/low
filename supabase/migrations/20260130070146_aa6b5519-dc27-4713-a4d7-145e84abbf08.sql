-- Add open_24h column to tokens table for accurate 24h price change calculation
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS open_24h numeric DEFAULT 0;

-- Initialize open_24h with current_price for existing tokens
UPDATE public.tokens SET open_24h = COALESCE(current_price, 0) WHERE open_24h = 0 OR open_24h IS NULL;

-- Comment explaining the column
COMMENT ON COLUMN public.tokens.open_24h IS '24h opening price - set to current_price at midnight UTC, used to calculate price_change_24h';