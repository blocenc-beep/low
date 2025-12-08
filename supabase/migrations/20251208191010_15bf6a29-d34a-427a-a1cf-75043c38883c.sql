-- Drop foreign key constraints that are causing issues with bot users
ALTER TABLE IF EXISTS public.orders DROP CONSTRAINT IF EXISTS orders_user_id_fkey;
ALTER TABLE IF EXISTS public.trades DROP CONSTRAINT IF EXISTS trades_buyer_id_fkey;
ALTER TABLE IF EXISTS public.trades DROP CONSTRAINT IF EXISTS trades_seller_id_fkey;
ALTER TABLE IF EXISTS public.holdings DROP CONSTRAINT IF EXISTS holdings_user_id_fkey;

-- Now orders, trades, and holdings can work with both real users (from profiles) and bot users (from users table)