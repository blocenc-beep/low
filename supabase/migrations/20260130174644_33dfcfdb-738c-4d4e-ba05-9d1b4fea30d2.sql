-- Add collateral columns to loans table
ALTER TABLE loans ADD COLUMN IF NOT EXISTS collateral_amount numeric DEFAULT 0;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS collateral_status text DEFAULT 'none';

-- Create collateral locks table
CREATE TABLE IF NOT EXISTS collateral_locks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  loan_id uuid REFERENCES loans(id),
  amount numeric NOT NULL,
  status text DEFAULT 'locked',
  locked_at timestamptz DEFAULT now(),
  release_date timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE collateral_locks ENABLE ROW LEVEL SECURITY;

-- Policies for collateral_locks
CREATE POLICY "Users can view own collateral" ON collateral_locks 
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can lock collateral" ON collateral_locks 
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "System can update collateral" ON collateral_locks 
  FOR UPDATE USING (true);

-- Add withdrawn_early and withdrawal_penalty to savings_deposits if not exists
ALTER TABLE savings_deposits ADD COLUMN IF NOT EXISTS withdrawn_early boolean DEFAULT false;
ALTER TABLE savings_deposits ADD COLUMN IF NOT EXISTS withdrawal_penalty numeric DEFAULT 0;

-- Enable realtime for collateral_locks
ALTER PUBLICATION supabase_realtime ADD TABLE collateral_locks;