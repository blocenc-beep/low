-- Add market_price and owner_reserve fields to tokens table
ALTER TABLE public.tokens 
ADD COLUMN IF NOT EXISTS market_price DECIMAL(30, 8) DEFAULT 0,
ADD COLUMN IF NOT EXISTS owner_reserve DECIMAL(30, 8) DEFAULT 0;

-- Update existing tokens to set market_price to current_price
UPDATE public.tokens 
SET market_price = current_price 
WHERE market_price = 0 OR market_price IS NULL;