-- Bot learning memory table for self-learning AI bots
CREATE TABLE IF NOT EXISTS public.bot_learning_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id TEXT NOT NULL,
  token_id UUID REFERENCES public.tokens(id) ON DELETE CASCADE,
  
  -- Trade outcome tracking
  total_trades INTEGER DEFAULT 0,
  profitable_trades INTEGER DEFAULT 0,
  total_pnl DECIMAL DEFAULT 0,
  
  -- Pattern effectiveness (e.g., {"double_bottom": {"trades": 10, "wins": 8}})
  pattern_success JSONB DEFAULT '{}',
  
  -- Market condition learning (e.g., {"bullish_volatile": {"trades": 20, "success": 0.6}})
  optimal_conditions JSONB DEFAULT '{}',
  
  -- Time-based learning (e.g., {"9": {"trades": 50, "success": 0.65}})
  best_hours JSONB DEFAULT '{}',
  
  -- Last trade info for PnL tracking
  last_entry_price DECIMAL DEFAULT 0,
  last_entry_side TEXT DEFAULT 'buy',
  last_entry_amount DECIMAL DEFAULT 0,
  
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  
  UNIQUE(bot_id, token_id)
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_bot_memory_bot_token ON public.bot_learning_memory(bot_id, token_id);
CREATE INDEX IF NOT EXISTS idx_bot_memory_pnl ON public.bot_learning_memory(total_pnl DESC);

-- Enable RLS
ALTER TABLE public.bot_learning_memory ENABLE ROW LEVEL SECURITY;

-- Public read policy (for edge functions)
CREATE POLICY "Allow service role full access on bot_learning_memory" 
ON public.bot_learning_memory 
FOR ALL 
USING (true) 
WITH CHECK (true);

-- Trigger for updated_at
CREATE TRIGGER update_bot_learning_memory_updated_at
BEFORE UPDATE ON public.bot_learning_memory
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();