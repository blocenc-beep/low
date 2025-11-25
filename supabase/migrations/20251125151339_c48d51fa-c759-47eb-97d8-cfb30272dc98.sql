-- Add launch pool fields to tokens table
ALTER TABLE tokens 
ADD COLUMN launch_pool_active boolean DEFAULT false,
ADD COLUMN launch_pool_end_time timestamp with time zone,
ADD COLUMN launch_pool_duration integer DEFAULT 0,
ADD COLUMN status text DEFAULT 'listed';

-- Create index for launch pool queries
CREATE INDEX idx_tokens_launch_pool ON tokens(launch_pool_active) WHERE launch_pool_active = true;