-- Add buy_price column to holdings table
ALTER TABLE public.holdings ADD COLUMN IF NOT EXISTS buy_price DECIMAL(30, 8) DEFAULT 0;