-- =============================================
-- MINING SYSTEM REDESIGN: Sustainable Staking Pool
-- =============================================

-- 1. Platform Revenue Tracker
CREATE TABLE IF NOT EXISTS public.platform_revenue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL, -- 'trading', 'card_war', 'coin_flip', 'lottery', 'spread'
  amount numeric NOT NULL DEFAULT 0,
  mining_pool_allocation numeric NOT NULL DEFAULT 0, -- 30% of amount
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.platform_revenue ENABLE ROW LEVEL SECURITY;

-- Admin can view all revenue
CREATE POLICY "Anyone can view platform revenue" ON public.platform_revenue
  FOR SELECT USING (true);

-- 2. Mining Pool Configuration (singleton)
CREATE TABLE IF NOT EXISTS public.mining_pool_config (
  id uuid PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001',
  platform_fee_percent numeric DEFAULT 0.20, -- 20% platform takes from investments
  pool_allocation_percent numeric DEFAULT 0.30, -- 30% of platform fees go to pool
  min_lock_hours integer DEFAULT 24, -- 24 hour minimum lock
  max_daily_apy numeric DEFAULT 0.02, -- 2% max daily
  min_daily_apy numeric DEFAULT 0.005, -- 0.5% min daily
  updated_at timestamptz DEFAULT now()
);

-- Insert default config
INSERT INTO public.mining_pool_config (id) 
VALUES ('00000000-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- Enable RLS
ALTER TABLE public.mining_pool_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view mining config" ON public.mining_pool_config
  FOR SELECT USING (true);

-- 3. Add lock_until to investment_queue
ALTER TABLE public.investment_queue 
ADD COLUMN IF NOT EXISTS lock_until timestamptz;

-- 4. Add earnings tracking columns to investment_pool
ALTER TABLE public.investment_pool
ADD COLUMN IF NOT EXISTS total_platform_revenue numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS pending_distribution numeric DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_distribution_at timestamptz;

-- 5. New function to record platform revenue
CREATE OR REPLACE FUNCTION public.record_platform_revenue(
  p_source text,
  p_amount numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_pool_allocation numeric;
BEGIN
  -- Calculate 30% allocation to mining pool
  v_pool_allocation := p_amount * 0.30;
  
  -- Record the revenue
  INSERT INTO platform_revenue (source, amount, mining_pool_allocation)
  VALUES (p_source, p_amount, v_pool_allocation);
  
  -- Update investment pool with pending distribution
  UPDATE investment_pool
  SET 
    pending_distribution = pending_distribution + v_pool_allocation,
    total_platform_revenue = total_platform_revenue + p_amount,
    updated_at = now()
  WHERE id = '00000000-0000-0000-0000-000000000001';
END;
$$;

-- 6. New staking investment function (replaces old ponzi model)
CREATE OR REPLACE FUNCTION public.stake_investment(
  p_user_id uuid,
  p_amount numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_balance numeric;
  v_platform_fee numeric;
  v_stake_amount numeric;
  v_investment_id uuid;
  v_queue_position integer;
  v_lock_until timestamptz;
  v_hash_rate numeric;
BEGIN
  -- 1. Check user balance
  SELECT balance INTO v_user_balance FROM profiles WHERE id = p_user_id;
  
  IF v_user_balance IS NULL OR v_user_balance < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;
  
  -- 2. Calculate fees (20% platform fee)
  v_platform_fee := p_amount * 0.20;
  v_stake_amount := p_amount - v_platform_fee;
  
  -- 3. Calculate hash rate (100 H/s per $1 staked)
  v_hash_rate := v_stake_amount * 100;
  
  -- 4. Set lock period (24 hours)
  v_lock_until := now() + interval '24 hours';
  
  -- 5. Deduct user balance
  UPDATE profiles SET balance = balance - p_amount WHERE id = p_user_id;
  
  -- 6. Get next queue position
  SELECT COALESCE(MAX(queue_position), 0) + 1 INTO v_queue_position 
  FROM investment_queue WHERE status IN ('pending', 'partial');
  
  -- 7. Create staking entry (no target_payout - earnings are variable)
  INSERT INTO investment_queue (
    user_id, 
    amount, 
    target_payout, -- Set to 0, earnings are variable now
    hash_rate, 
    queue_position, 
    status,
    lock_until
  )
  VALUES (
    p_user_id, 
    v_stake_amount, 
    0, -- No fixed target
    v_hash_rate, 
    v_queue_position, 
    'pending',
    v_lock_until
  )
  RETURNING id INTO v_investment_id;
  
  -- 8. Update pool stats
  UPDATE investment_pool 
  SET 
    total_invested = total_invested + v_stake_amount,
    pool_balance = pool_balance + v_stake_amount,
    active_queue_count = active_queue_count + 1,
    global_hash_rate = global_hash_rate + v_hash_rate,
    updated_at = now()
  WHERE id = '00000000-0000-0000-0000-000000000001';
  
  -- 9. Record platform fee as revenue
  PERFORM record_platform_revenue('staking_fee', v_platform_fee);
  
  RETURN jsonb_build_object(
    'success', true,
    'investment_id', v_investment_id,
    'staked_amount', v_stake_amount,
    'platform_fee', v_platform_fee,
    'hash_rate', v_hash_rate,
    'lock_until', v_lock_until,
    'queue_position', v_queue_position
  );
END;
$$;

-- 7. Function to distribute earnings to stakers (called by edge function)
CREATE OR REPLACE FUNCTION public.distribute_staking_earnings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_pending numeric;
  v_platform_cut numeric;
  v_distributable numeric;
  v_total_hash_rate numeric;
  v_staker RECORD;
  v_staker_share numeric;
  v_staker_earnings numeric;
  v_total_distributed numeric := 0;
  v_stakers_paid integer := 0;
BEGIN
  -- Get pending distribution amount
  SELECT pending_distribution, global_hash_rate 
  INTO v_pending, v_total_hash_rate
  FROM investment_pool 
  WHERE id = '00000000-0000-0000-0000-000000000001';
  
  IF v_pending <= 0 OR v_total_hash_rate <= 0 THEN
    RETURN jsonb_build_object(
      'success', true,
      'message', 'Nothing to distribute',
      'pending', v_pending,
      'total_hash_rate', v_total_hash_rate
    );
  END IF;
  
  -- Platform takes 20% of earnings
  v_platform_cut := v_pending * 0.20;
  v_distributable := v_pending - v_platform_cut;
  
  -- Distribute to all active stakers based on hash rate
  FOR v_staker IN 
    SELECT id, user_id, hash_rate, amount_paid
    FROM investment_queue 
    WHERE status IN ('pending', 'partial')
    AND hash_rate > 0
  LOOP
    -- Calculate share based on hash rate
    v_staker_share := v_staker.hash_rate / v_total_hash_rate;
    v_staker_earnings := v_distributable * v_staker_share;
    
    IF v_staker_earnings > 0.001 THEN -- Min $0.001 to avoid dust
      -- Update staker's earnings
      UPDATE investment_queue 
      SET amount_paid = amount_paid + v_staker_earnings
      WHERE id = v_staker.id;
      
      -- Record payout
      INSERT INTO investment_payouts (investment_id, recipient_id, amount)
      VALUES (v_staker.id, v_staker.user_id, v_staker_earnings);
      
      v_total_distributed := v_total_distributed + v_staker_earnings;
      v_stakers_paid := v_stakers_paid + 1;
    END IF;
  END LOOP;
  
  -- Update pool stats
  UPDATE investment_pool
  SET 
    pending_distribution = 0,
    total_paid_out = total_paid_out + v_total_distributed,
    last_distribution_at = now(),
    last_payout_at = now(),
    updated_at = now()
  WHERE id = '00000000-0000-0000-0000-000000000001';
  
  -- Record platform cut as revenue
  PERFORM record_platform_revenue('staking_commission', v_platform_cut);
  
  RETURN jsonb_build_object(
    'success', true,
    'distributed', v_total_distributed,
    'platform_cut', v_platform_cut,
    'stakers_paid', v_stakers_paid
  );
END;
$$;

-- 8. Function to withdraw stake (with lock check)
CREATE OR REPLACE FUNCTION public.withdraw_stake(
  p_user_id uuid,
  p_investment_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_investment RECORD;
  v_total_return numeric;
BEGIN
  -- Get investment
  SELECT * INTO v_investment 
  FROM investment_queue 
  WHERE id = p_investment_id AND user_id = p_user_id;
  
  IF v_investment IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Investment not found');
  END IF;
  
  -- Check lock period
  IF v_investment.lock_until IS NOT NULL AND v_investment.lock_until > now() THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Investment is locked',
      'lock_until', v_investment.lock_until
    );
  END IF;
  
  -- Calculate total return (principal + earnings)
  v_total_return := v_investment.amount + v_investment.amount_paid;
  
  -- Credit user balance
  UPDATE profiles SET balance = balance + v_total_return WHERE id = p_user_id;
  
  -- Update pool stats
  UPDATE investment_pool 
  SET 
    pool_balance = pool_balance - v_investment.amount,
    active_queue_count = active_queue_count - 1,
    global_hash_rate = global_hash_rate - v_investment.hash_rate,
    updated_at = now()
  WHERE id = '00000000-0000-0000-0000-000000000001';
  
  -- Mark investment as completed
  UPDATE investment_queue 
  SET 
    status = 'completed',
    completed_at = now(),
    amount_paid = 0
  WHERE id = p_investment_id;
  
  RETURN jsonb_build_object(
    'success', true,
    'principal', v_investment.amount,
    'earnings', v_investment.amount_paid,
    'total_withdrawn', v_total_return
  );
END;
$$;

-- 9. Function to claim earnings only (keep stake active)
CREATE OR REPLACE FUNCTION public.claim_staking_earnings(
  p_user_id uuid,
  p_investment_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_investment RECORD;
  v_earnings numeric;
BEGIN
  -- Get investment
  SELECT * INTO v_investment 
  FROM investment_queue 
  WHERE id = p_investment_id AND user_id = p_user_id;
  
  IF v_investment IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Investment not found');
  END IF;
  
  v_earnings := v_investment.amount_paid;
  
  IF v_earnings <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'No earnings to claim');
  END IF;
  
  -- Credit user balance
  UPDATE profiles SET balance = balance + v_earnings WHERE id = p_user_id;
  
  -- Reset earnings (keep stake active)
  UPDATE investment_queue 
  SET amount_paid = 0
  WHERE id = p_investment_id;
  
  RETURN jsonb_build_object(
    'success', true,
    'claimed', v_earnings
  );
END;
$$;