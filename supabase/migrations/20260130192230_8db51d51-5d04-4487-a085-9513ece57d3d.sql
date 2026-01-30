-- First, clean up existing duplicate active rounds (keep newest only)
WITH ranked_rounds AS (
  SELECT id, round_number, status, created_at,
         ROW_NUMBER() OVER (PARTITION BY round_number ORDER BY created_at DESC) as rn
  FROM lottery_rounds
  WHERE status = 'active'
)
UPDATE lottery_rounds 
SET status = 'finished'
WHERE id IN (SELECT id FROM ranked_rounds WHERE rn > 1);

-- Also clean up any duplicate round_numbers where we have multiple "active" status
WITH duplicate_active AS (
  SELECT id, round_number,
         ROW_NUMBER() OVER (ORDER BY created_at DESC) as rn
  FROM lottery_rounds
  WHERE status = 'active'
)
UPDATE lottery_rounds 
SET status = 'finished'
WHERE id IN (SELECT id FROM duplicate_active WHERE rn > 1);

-- Create a partial unique index to prevent duplicate active rounds
-- This ensures only ONE active round can exist at a time for any round_number
CREATE UNIQUE INDEX IF NOT EXISTS lottery_rounds_active_round_unique 
ON lottery_rounds (round_number) 
WHERE status = 'active';