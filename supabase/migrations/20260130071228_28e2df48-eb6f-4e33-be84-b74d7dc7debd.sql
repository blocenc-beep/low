-- Card War Game Tables

-- Main game table
CREATE TABLE public.card_war_games (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'waiting', -- waiting, playing, completed
  entry_fee NUMERIC NOT NULL DEFAULT 5,
  max_players INTEGER NOT NULL DEFAULT 4,
  min_players INTEGER NOT NULL DEFAULT 2,
  total_pot NUMERIC NOT NULL DEFAULT 0,
  winner_id UUID,
  winner_card TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  game_deadline TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Player entries in each game
CREATE TABLE public.card_war_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  game_id UUID REFERENCES public.card_war_games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  card_value INTEGER, -- 1-52 (assigned when game starts)
  card_display TEXT, -- e.g., "A♠", "K♥", "10♣"
  status TEXT NOT NULL DEFAULT 'joined', -- joined, won, lost
  payout NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.card_war_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_war_entries ENABLE ROW LEVEL SECURITY;

-- RLS Policies for card_war_games
CREATE POLICY "Anyone can view card war games"
  ON public.card_war_games
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create games"
  ON public.card_war_games
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "System can update games"
  ON public.card_war_games
  FOR UPDATE
  USING (true);

-- RLS Policies for card_war_entries
CREATE POLICY "Anyone can view entries"
  ON public.card_war_entries
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can join games"
  ON public.card_war_entries
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can update entries"
  ON public.card_war_entries
  FOR UPDATE
  USING (true);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.card_war_games;
ALTER PUBLICATION supabase_realtime ADD TABLE public.card_war_entries;

-- Create index for faster queries
CREATE INDEX idx_card_war_games_status ON public.card_war_games(status);
CREATE INDEX idx_card_war_entries_game_id ON public.card_war_entries(game_id);
CREATE INDEX idx_card_war_entries_user_id ON public.card_war_entries(user_id);