-- PHASE 1: Complete Bot Cleanup
-- Remove all bot holdings
DELETE FROM holdings WHERE user_id IN (SELECT id FROM users WHERE wallet_address LIKE 'bot-%');

-- Remove all bot orders
DELETE FROM orders WHERE is_bot = true;

-- Remove all bot users
DELETE FROM users WHERE wallet_address LIKE 'bot-%';

-- Drop bot_stats table if exists
DROP TABLE IF EXISTS bot_stats;

-- Remove launch_pool columns from tokens table
ALTER TABLE tokens 
DROP COLUMN IF EXISTS launch_pool_active,
DROP COLUMN IF EXISTS launch_pool_end_time,
DROP COLUMN IF EXISTS launch_pool_duration;