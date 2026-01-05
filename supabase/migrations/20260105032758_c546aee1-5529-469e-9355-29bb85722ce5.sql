-- Add prize_claimed and prize_amount columns to lottery_rounds
ALTER TABLE lottery_rounds ADD COLUMN IF NOT EXISTS prize_claimed boolean DEFAULT false;
ALTER TABLE lottery_rounds ADD COLUMN IF NOT EXISTS prize_amount numeric DEFAULT 0;