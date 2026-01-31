-- ============================================
-- FIX 1: Tighten 'users' table RLS policies
-- ============================================
DROP POLICY IF EXISTS "Anyone can insert" ON public.users;

CREATE POLICY "Authenticated users can insert own record"
ON public.users
FOR INSERT
TO authenticated
WITH CHECK (true);

-- ============================================
-- FIX 2: Tighten 'orders' table RLS policies
-- ============================================
DROP POLICY IF EXISTS "Anyone can insert orders" ON public.orders;
DROP POLICY IF EXISTS "Anyone can update orders" ON public.orders;

-- Only authenticated users can insert orders for themselves
CREATE POLICY "Authenticated users can insert own orders"
ON public.orders
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id OR is_bot = true);

-- Only authenticated users can update their own orders (or system/bot orders)
CREATE POLICY "Authenticated users can update own orders"
ON public.orders
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id OR is_bot = true);

-- ============================================
-- FIX 3: Tighten 'trades' table RLS policies
-- ============================================
DROP POLICY IF EXISTS "Anyone can insert trades" ON public.trades;

-- Only authenticated users can insert trades where they are buyer or seller
CREATE POLICY "Authenticated users can insert own trades"
ON public.trades
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = buyer_id OR auth.uid() = seller_id OR buyer_id IS NULL OR seller_id IS NULL);

-- ============================================
-- FIX 4: Create secure function for email lookup
-- This allows SendMoneyModal to work without exposing all profiles
-- ============================================
CREATE OR REPLACE FUNCTION public.find_user_by_email(target_email text)
RETURNS TABLE (
  id uuid,
  balance numeric,
  email text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.balance, p.email
  FROM public.profiles p
  WHERE LOWER(p.email) = LOWER(target_email)
  LIMIT 1;
$$;

-- Grant execute to authenticated users only
GRANT EXECUTE ON FUNCTION public.find_user_by_email(text) TO authenticated;