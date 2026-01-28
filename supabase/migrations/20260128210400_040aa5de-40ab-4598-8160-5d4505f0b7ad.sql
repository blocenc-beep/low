-- Create coin flip games table
CREATE TABLE public.coin_flip_games (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'waiting', -- waiting, matching, playing, completed, cancelled
  entry_fee NUMERIC NOT NULL DEFAULT 5,
  total_pot NUMERIC NOT NULL DEFAULT 0,
  winner_side TEXT, -- 'heads' or 'tails'
  heads_players UUID[] DEFAULT '{}',
  tails_players UUID[] DEFAULT '{}',
  winner_ids UUID[] DEFAULT '{}',
  loser_ids UUID[] DEFAULT '{}',
  matching_deadline TIMESTAMP WITH TIME ZONE,
  game_deadline TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Create coin flip player entries table
CREATE TABLE public.coin_flip_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  game_id UUID REFERENCES public.coin_flip_games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  side TEXT NOT NULL, -- 'heads' or 'tails'
  entry_fee NUMERIC NOT NULL DEFAULT 5,
  payout NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, won, lost, refunded
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.coin_flip_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_flip_entries ENABLE ROW LEVEL SECURITY;

-- RLS policies for coin_flip_games
CREATE POLICY "Anyone can view games" ON public.coin_flip_games
  FOR SELECT USING (true);

CREATE POLICY "Authenticated users can create games" ON public.coin_flip_games
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "System can update games" ON public.coin_flip_games
  FOR UPDATE USING (true);

-- RLS policies for coin_flip_entries  
CREATE POLICY "Anyone can view entries" ON public.coin_flip_entries
  FOR SELECT USING (true);

CREATE POLICY "Authenticated users can create entries" ON public.coin_flip_entries
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can update entries" ON public.coin_flip_entries
  FOR UPDATE USING (true);

-- Enable realtime for both tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.coin_flip_games;
ALTER PUBLICATION supabase_realtime ADD TABLE public.coin_flip_entries;

-- Create index for faster queries
CREATE INDEX idx_coin_flip_games_status ON public.coin_flip_games(status);
CREATE INDEX idx_coin_flip_entries_game ON public.coin_flip_entries(game_id);
CREATE INDEX idx_coin_flip_entries_user ON public.coin_flip_entries(user_id);