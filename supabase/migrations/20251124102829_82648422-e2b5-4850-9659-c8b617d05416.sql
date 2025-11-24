-- Complete system reset - Clear all trading data

-- Delete all candles
DELETE FROM candles;

-- Delete all trades
DELETE FROM trades;

-- Delete all orders
DELETE FROM orders;

-- Delete all holdings
DELETE FROM holdings;

-- Delete all tokens
DELETE FROM tokens;

-- Delete all bot users
DELETE FROM users WHERE wallet_address LIKE 'bot-wallet-%';

-- Reset all user balances to default 10000
UPDATE profiles SET balance = 10000;

-- Reset sequences if needed
ALTER SEQUENCE IF EXISTS candles_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS trades_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS orders_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS holdings_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS tokens_id_seq RESTART WITH 1;