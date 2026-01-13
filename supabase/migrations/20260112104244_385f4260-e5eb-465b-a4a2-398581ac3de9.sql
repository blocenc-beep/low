-- Delete ALL excess bot users (keep only 100)
-- First delete their holdings
DELETE FROM holdings WHERE user_id IN (
  SELECT id FROM users 
  WHERE wallet_address LIKE 'bot-%'
  OFFSET 100
);

-- Delete their orders
DELETE FROM orders WHERE user_id IN (
  SELECT id FROM users 
  WHERE wallet_address LIKE 'bot-%'
  OFFSET 100
);

-- Delete excess bot users
DELETE FROM users WHERE id IN (
  SELECT id FROM users 
  WHERE wallet_address LIKE 'bot-%'
  OFFSET 100
);

-- Archive old chat messages (older than 24 hours)
INSERT INTO chat_messages_archive (id, sender_id, message, gift_amount, gift_recipient_id, created_at)
SELECT id, sender_id, message, gift_amount, gift_recipient_id, created_at
FROM chat_messages 
WHERE created_at < NOW() - INTERVAL '24 hours'
ON CONFLICT (id) DO NOTHING;

DELETE FROM chat_messages 
WHERE created_at < NOW() - INTERVAL '24 hours';

-- Cleanup old filled/cancelled orders
DELETE FROM orders WHERE status IN ('filled', 'cancelled');

-- Limit candles to last 500 per token per timeframe (cost optimization)
DELETE FROM candles WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY token_id, timeframe 
      ORDER BY timestamp DESC
    ) as rn
    FROM candles
  ) ranked
  WHERE rn > 500
);

-- Limit trades to last 300 per token
DELETE FROM trades WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY token_id 
      ORDER BY created_at DESC
    ) as rn
    FROM trades
  ) ranked
  WHERE rn > 300
);