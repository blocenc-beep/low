-- Gift Items Table (Pre-defined gift types)
CREATE TABLE public.gift_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  emoji TEXT NOT NULL,
  name TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  resale_value NUMERIC(10,2) NOT NULL,
  commission_percent NUMERIC(5,2) DEFAULT 20,
  rarity TEXT DEFAULT 'common',
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Insert default gifts (20% commission = 80% resale)
INSERT INTO public.gift_items (emoji, name, price, resale_value, rarity, sort_order) VALUES
  ('🌟', 'Star', 1.00, 0.80, 'common', 1),
  ('❤️', 'Heart', 2.00, 1.60, 'common', 2),
  ('🎂', 'Cake', 3.00, 2.40, 'common', 3),
  ('💎', 'Diamond', 5.00, 4.00, 'rare', 4),
  ('🚀', 'Rocket', 8.00, 6.40, 'rare', 5),
  ('🔥', 'Fire', 10.00, 8.00, 'rare', 6),
  ('🌈', 'Rainbow', 15.00, 12.00, 'epic', 7),
  ('👑', 'Crown', 20.00, 16.00, 'legendary', 8),
  ('🦄', 'Unicorn', 50.00, 40.00, 'legendary', 9),
  ('💫', 'Cosmic', 100.00, 80.00, 'mythic', 10);

-- RLS Policies for gift_items
ALTER TABLE public.gift_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read gifts" ON public.gift_items FOR SELECT USING (true);

-- User Gifts Table (Gift Inventory)
CREATE TABLE public.user_gifts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  gift_item_id UUID NOT NULL REFERENCES public.gift_items(id),
  sender_id UUID,
  sender_email TEXT,
  quantity INTEGER DEFAULT 1,
  received_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS Policies for user_gifts
ALTER TABLE public.user_gifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own gifts" ON public.user_gifts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "System can insert gifts" ON public.user_gifts FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own gifts" ON public.user_gifts FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own gifts" ON public.user_gifts FOR DELETE USING (auth.uid() = user_id);

-- Gift Transactions Table (History)
CREATE TABLE public.gift_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID NOT NULL,
  recipient_id UUID NOT NULL,
  gift_item_id UUID NOT NULL REFERENCES public.gift_items(id),
  quantity INTEGER DEFAULT 1,
  total_value NUMERIC(10,2) NOT NULL,
  commission NUMERIC(10,2) DEFAULT 0,
  transaction_type TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS Policies for gift_transactions
ALTER TABLE public.gift_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own transactions" ON public.gift_transactions 
  FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = recipient_id);
CREATE POLICY "System can insert transactions" ON public.gift_transactions 
  FOR INSERT WITH CHECK (true);