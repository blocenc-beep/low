-- Create admin_settings table for centralized configuration
CREATE TABLE public.admin_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  setting_key text UNIQUE NOT NULL,
  setting_value jsonb NOT NULL,
  description text,
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;

-- Public read access for settings
CREATE POLICY "Public read access admin_settings" 
ON public.admin_settings 
FOR SELECT 
USING (true);

-- Insert default bot settings
INSERT INTO public.admin_settings (setting_key, setting_value, description) VALUES
('bot_config', '{
  "total_bots": 830,
  "whale_percent": 5,
  "big_trader_percent": 15,
  "mid_trader_percent": 30,
  "small_trader_percent": 50,
  "whale_min_usd": 10000,
  "whale_max_usd": 250000,
  "big_min_usd": 3000,
  "big_max_usd": 15000,
  "mid_min_usd": 800,
  "mid_max_usd": 5000,
  "small_min_usd": 100,
  "small_max_usd": 800,
  "trades_per_cycle_min": 5,
  "trades_per_cycle_max": 15
}'::jsonb, 'Bot trading configuration'),
('ui_config', '{
  "orderbook_polling_ms": 500,
  "chart_update_ms": 5000,
  "candles_per_load": 500
}'::jsonb, 'UI polling and display settings'),
('system_config', '{
  "ai_traders_interval_ms": 8000,
  "trading_engine_interval_ms": 5000,
  "candle_generator_interval_ms": 10000,
  "cleanup_orders_interval_ms": 30000,
  "lottery_draw_interval_ms": 3600000
}'::jsonb, 'System interval settings');

-- Create bot_stats table for performance tracking
CREATE TABLE public.bot_stats (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bot_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  total_profit numeric DEFAULT 0,
  total_loss numeric DEFAULT 0,
  total_trades integer DEFAULT 0,
  total_tokens_traded numeric DEFAULT 0,
  total_usd_traded numeric DEFAULT 0,
  last_trade_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.bot_stats ENABLE ROW LEVEL SECURITY;

-- Public read access for bot stats
CREATE POLICY "Public read access bot_stats" 
ON public.bot_stats 
FOR SELECT 
USING (true);

-- Anyone can insert/update bot stats (for edge functions)
CREATE POLICY "Anyone can insert bot_stats" 
ON public.bot_stats 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Anyone can update bot_stats" 
ON public.bot_stats 
FOR UPDATE 
USING (true);