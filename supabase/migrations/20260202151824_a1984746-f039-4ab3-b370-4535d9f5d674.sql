-- Enable realtime for withdraw_requests and deposit_requests
ALTER PUBLICATION supabase_realtime ADD TABLE public.withdraw_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.deposit_requests;

-- Add new columns to market_maker_bots for bot control
ALTER TABLE public.market_maker_bots 
ADD COLUMN IF NOT EXISTS trading_frequency_seconds INTEGER DEFAULT 30,
ADD COLUMN IF NOT EXISTS is_paused BOOLEAN DEFAULT false;