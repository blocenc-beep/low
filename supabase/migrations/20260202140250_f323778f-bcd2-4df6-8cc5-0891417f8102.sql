-- =============================================
-- FULL CONTROL COMMAND CENTER - DATABASE SCHEMA
-- =============================================

-- 1. Payment Gateways Table (Admin CRUD for payment methods)
CREATE TABLE public.payment_gateways (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  gateway_type TEXT NOT NULL,
  account_number TEXT,
  account_name TEXT,
  is_active BOOLEAN DEFAULT true,
  daily_limit NUMERIC DEFAULT 0,
  daily_used NUMERIC DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Exchange Rates Table (Live rate management)
CREATE TABLE public.exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  currency_pair TEXT NOT NULL UNIQUE,
  buy_rate NUMERIC NOT NULL,
  sell_rate NUMERIC NOT NULL,
  is_active BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID
);

-- Enable RLS
ALTER TABLE public.payment_gateways ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;

-- RLS Policies for payment_gateways (Admin only)
CREATE POLICY "Admin full access to payment_gateways"
  ON public.payment_gateways
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for exchange_rates (Public read, Admin write)
CREATE POLICY "Public can read active exchange rates"
  ON public.exchange_rates
  FOR SELECT
  TO authenticated
  USING (is_active = true);

CREATE POLICY "Admin can manage exchange rates"
  ON public.exchange_rates
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Enable realtime for exchange_rates
ALTER PUBLICATION supabase_realtime ADD TABLE public.exchange_rates;

-- 3. Manual Balance Adjustment Function
CREATE OR REPLACE FUNCTION public.adjust_user_balance(
  p_user_id UUID,
  p_amount NUMERIC,
  p_admin_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_balance NUMERIC;
  v_new_balance NUMERIC;
BEGIN
  -- Verify admin role
  IF NOT public.has_role(p_admin_id, 'admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;
  
  -- Get current balance
  SELECT COALESCE(balance, 0) INTO v_old_balance FROM profiles WHERE id = p_user_id;
  
  IF v_old_balance IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found');
  END IF;
  
  -- Calculate new balance
  v_new_balance := v_old_balance + p_amount;
  
  -- Prevent negative balance
  IF v_new_balance < 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;
  
  -- Update balance
  UPDATE profiles SET balance = v_new_balance WHERE id = p_user_id;
  
  -- Log audit
  INSERT INTO admin_audit_logs (admin_id, action_type, target_table, target_id, old_value, new_value)
  VALUES (
    p_admin_id, 
    'manual_balance_adjust', 
    'profiles', 
    p_user_id::text,
    jsonb_build_object('balance', v_old_balance),
    jsonb_build_object('balance', v_new_balance, 'reason', p_reason, 'adjustment', p_amount)
  );
  
  -- Create notification for user
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    p_user_id,
    'balance_adjustment',
    CASE WHEN p_amount > 0 THEN 'Balance Added' ELSE 'Balance Deducted' END,
    CASE WHEN p_amount > 0 
      THEN '৳' || ABS(p_amount)::text || ' has been added to your account.'
      ELSE '৳' || ABS(p_amount)::text || ' has been deducted from your account.'
    END,
    jsonb_build_object('amount', p_amount, 'reason', p_reason)
  );
  
  RETURN jsonb_build_object(
    'success', true, 
    'old_balance', v_old_balance,
    'new_balance', v_new_balance
  );
END;
$$;

-- 4. Get User Statistics Function
CREATE OR REPLACE FUNCTION public.get_user_stats(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lifetime_deposits NUMERIC;
  v_total_deposit_count INTEGER;
  v_member_since TIMESTAMPTZ;
  v_is_restricted BOOLEAN;
BEGIN
  -- Get deposit stats
  SELECT COALESCE(SUM(amount), 0), COUNT(*)
  INTO v_lifetime_deposits, v_total_deposit_count
  FROM deposit_requests 
  WHERE user_id = p_user_id AND status = 'approved';
  
  -- Get member since
  SELECT created_at INTO v_member_since FROM profiles WHERE id = p_user_id;
  
  -- Check restrictions
  SELECT EXISTS (
    SELECT 1 FROM user_restrictions 
    WHERE user_id = p_user_id AND is_active = true
  ) INTO v_is_restricted;
  
  RETURN jsonb_build_object(
    'lifetime_deposits', v_lifetime_deposits,
    'total_trades', v_total_deposit_count,
    'member_since', v_member_since,
    'is_restricted', COALESCE(v_is_restricted, false)
  );
END;
$$;

-- 5. Insert default admin settings if not exist
INSERT INTO public.admin_settings (setting_key, setting_value, description)
VALUES 
  ('maintenance_mode', '{"enabled": false, "message": "System maintenance in progress. Please check back soon."}'::jsonb, 'Site-wide maintenance mode toggle'),
  ('global_notice', '{"enabled": false, "text": "", "type": "info"}'::jsonb, 'Global notice marquee for all users')
ON CONFLICT (setting_key) DO NOTHING;

-- 6. Insert default exchange rates
INSERT INTO public.exchange_rates (currency_pair, buy_rate, sell_rate, is_active)
VALUES 
  ('USD_BDT', 119.50, 120.50, true),
  ('USDT_BDT', 118.00, 119.00, true)
ON CONFLICT (currency_pair) DO NOTHING;

-- 7. Add admin write policy for admin_settings
CREATE POLICY "Admin can manage settings"
  ON public.admin_settings
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));