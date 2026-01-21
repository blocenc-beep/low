-- Add algorithm config columns to tokens table
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS algorithm_config jsonb DEFAULT '{}'::jsonb;

-- Algorithm config will store unique parameters per token:
-- spread_multiplier: 0.5-2.0 (tighter/wider spreads)
-- volatility_factor: 0.5-2.0 (price movement intensity)
-- whale_activity: 0.5-2.0 (whale order frequency)
-- wash_trade_interval: 20-60 seconds
-- bot_aggression: 0.5-2.0 (how aggressively bots trade)
-- trend_bias: -0.5 to 0.5 (bearish to bullish tendency)
-- liquidity_depth: 0.5-2.0 (orderbook depth)
-- order_levels: array of custom pyramid levels

COMMENT ON COLUMN public.tokens.algorithm_config IS 'Unique per-token trading algorithm parameters';