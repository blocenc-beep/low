-- Create bot_pool for GHF if it doesn't exist
INSERT INTO bot_pools (token_id, usdt_balance, token_balance, total_deposited, total_withdrawn, max_usdt_per_trade, max_token_per_trade)
SELECT 
  id,
  COALESCE(bot_initial_liquidity_usdt, 40000),
  COALESCE(total_supply * bot_token_allocation_percent / 100, 40000),
  COALESCE(bot_initial_liquidity_usdt, 40000),
  0,
  500,  -- Max $500 per buy trade
  500   -- Max 500 tokens per sell trade
FROM tokens 
WHERE symbol = 'GHF'
ON CONFLICT (token_id) DO UPDATE SET
  usdt_balance = COALESCE(EXCLUDED.usdt_balance, bot_pools.usdt_balance),
  token_balance = COALESCE(EXCLUDED.token_balance, bot_pools.token_balance);

-- Also create pools for any other tokens that don't have one
INSERT INTO bot_pools (token_id, usdt_balance, token_balance, total_deposited, total_withdrawn, max_usdt_per_trade, max_token_per_trade)
SELECT 
  id,
  COALESCE(bot_initial_liquidity_usdt, 10000),
  COALESCE(total_supply * COALESCE(bot_token_allocation_percent, 10) / 100, 10000),
  COALESCE(bot_initial_liquidity_usdt, 10000),
  0,
  500,
  500
FROM tokens 
WHERE id NOT IN (SELECT token_id FROM bot_pools)
ON CONFLICT (token_id) DO NOTHING;

-- Link market_maker_bots to their pools (if pool_id is null)
UPDATE market_maker_bots
SET pool_id = (SELECT id FROM bot_pools WHERE token_id = market_maker_bots.token_id)
WHERE pool_id IS NULL;