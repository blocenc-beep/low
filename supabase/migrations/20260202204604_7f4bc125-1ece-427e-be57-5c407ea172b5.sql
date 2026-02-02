-- Add algorithm_version and spread parameters to legacy tokens that are missing them
-- This preserves existing market_state and other config values
UPDATE tokens
SET algorithm_config = COALESCE(algorithm_config, '{}'::jsonb) || jsonb_build_object(
  'algorithm_version', 'v2-unique',
  'spread_multiplier', 1.0,
  'volatility_factor', 1.0,
  'whale_activity', 1.0,
  'bot_aggression', 1.0,
  'trade_frequency', 1.0,
  'trend_bias', 0,
  'momentum_factor', 1.0,
  'liquidity_depth', 1.0
)
WHERE algorithm_config IS NULL 
   OR algorithm_config->>'algorithm_version' IS NULL;