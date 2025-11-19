-- Users table with initial balance
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT UNIQUE NOT NULL,
  balance DECIMAL(30, 8) DEFAULT 10000,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read access" ON public.users FOR SELECT USING (true);
CREATE POLICY "Users can update own balance" ON public.users FOR UPDATE USING (true);
CREATE POLICY "Anyone can insert" ON public.users FOR INSERT WITH CHECK (true);

-- Tokens table
CREATE TABLE IF NOT EXISTS public.tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  total_supply DECIMAL(30, 8) NOT NULL,
  circulating_supply DECIMAL(30, 8) NOT NULL,
  market_cap DECIMAL(30, 8) DEFAULT 0,
  liquidity DECIMAL(30, 8) DEFAULT 0,
  current_price DECIMAL(30, 8) DEFAULT 0,
  price_change_24h DECIMAL(10, 2) DEFAULT 0,
  volume_24h DECIMAL(30, 8) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read access tokens" ON public.tokens FOR SELECT USING (true);
CREATE POLICY "Anyone can insert tokens" ON public.tokens FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update tokens" ON public.tokens FOR UPDATE USING (true);

-- Candles table for OHLCV data
CREATE TABLE IF NOT EXISTS public.candles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id UUID REFERENCES public.tokens(id) ON DELETE CASCADE,
  timeframe TEXT NOT NULL,
  open_price DECIMAL(30, 8) NOT NULL,
  high_price DECIMAL(30, 8) NOT NULL,
  low_price DECIMAL(30, 8) NOT NULL,
  close_price DECIMAL(30, 8) NOT NULL,
  volume DECIMAL(30, 8) NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(token_id, timeframe, timestamp)
);

CREATE INDEX idx_candles_token_timeframe ON public.candles(token_id, timeframe, timestamp DESC);

ALTER TABLE public.candles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read access candles" ON public.candles FOR SELECT USING (true);
CREATE POLICY "Anyone can insert candles" ON public.candles FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update candles" ON public.candles FOR UPDATE USING (true);

-- Orders table
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id),
  token_id UUID REFERENCES public.tokens(id) ON DELETE CASCADE,
  order_type TEXT NOT NULL CHECK (order_type IN ('market', 'limit')),
  side TEXT NOT NULL CHECK (side IN ('buy', 'sell')),
  price DECIMAL(30, 8),
  amount DECIMAL(30, 8) NOT NULL,
  filled_amount DECIMAL(30, 8) DEFAULT 0,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'filled', 'cancelled', 'partial')),
  is_bot BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_orders_token_status ON public.orders(token_id, status);
CREATE INDEX idx_orders_user ON public.orders(user_id);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read access orders" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Anyone can insert orders" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update orders" ON public.orders FOR UPDATE USING (true);

-- Trades table
CREATE TABLE IF NOT EXISTS public.trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id UUID REFERENCES public.tokens(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES public.users(id),
  seller_id UUID REFERENCES public.users(id),
  price DECIMAL(30, 8) NOT NULL,
  amount DECIMAL(30, 8) NOT NULL,
  total DECIMAL(30, 8) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_trades_token ON public.trades(token_id, created_at DESC);

ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read access trades" ON public.trades FOR SELECT USING (true);
CREATE POLICY "Anyone can insert trades" ON public.trades FOR INSERT WITH CHECK (true);

-- Enable realtime for all tables
ALTER TABLE public.users REPLICA IDENTITY FULL;
ALTER TABLE public.tokens REPLICA IDENTITY FULL;
ALTER TABLE public.candles REPLICA IDENTITY FULL;
ALTER TABLE public.orders REPLICA IDENTITY FULL;
ALTER TABLE public.trades REPLICA IDENTITY FULL;

-- Add tables to realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tokens;
ALTER PUBLICATION supabase_realtime ADD TABLE public.candles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trades;

-- Insert default token (BTC/USDT)
INSERT INTO public.tokens (symbol, name, total_supply, circulating_supply, current_price, market_cap, liquidity)
VALUES ('BTC', 'Bitcoin', 21000000, 19000000, 91377.1, 1735165090000, 5000000)
ON CONFLICT (symbol) DO NOTHING;