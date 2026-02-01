
-- =============================================
-- INVESTMENT QUEUE MINING SYSTEM - FIFO MLM
-- =============================================

-- Table 1: Investment Queue (tracks all investments)
CREATE TABLE public.investment_queue (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  amount numeric NOT NULL CHECK (amount >= 1),
  target_payout numeric NOT NULL,
  hash_rate numeric NOT NULL DEFAULT 0,
  queue_position integer,
  amount_paid numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'completed')),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone
);

-- Table 2: Investment Pool (global stats - single row)
CREATE TABLE public.investment_pool (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  total_invested numeric NOT NULL DEFAULT 0,
  total_paid_out numeric NOT NULL DEFAULT 0,
  pool_balance numeric NOT NULL DEFAULT 0,
  active_queue_count integer NOT NULL DEFAULT 0,
  global_hash_rate numeric NOT NULL DEFAULT 0,
  last_payout_at timestamp with time zone,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Table 3: Investment Payouts (payout history)
CREATE TABLE public.investment_payouts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  investment_id uuid NOT NULL REFERENCES public.investment_queue(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL,
  amount numeric NOT NULL,
  from_investment_id uuid REFERENCES public.investment_queue(id),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Initialize pool with single row
INSERT INTO public.investment_pool (id, total_invested, total_paid_out, pool_balance, active_queue_count, global_hash_rate)
VALUES ('00000000-0000-0000-0000-000000000001', 0, 0, 0, 0, 0);

-- Create indexes for performance
CREATE INDEX idx_investment_queue_user_id ON public.investment_queue(user_id);
CREATE INDEX idx_investment_queue_status ON public.investment_queue(status);
CREATE INDEX idx_investment_queue_position ON public.investment_queue(queue_position) WHERE status IN ('pending', 'partial');
CREATE INDEX idx_investment_payouts_recipient ON public.investment_payouts(recipient_id);
CREATE INDEX idx_investment_payouts_created ON public.investment_payouts(created_at DESC);

-- Enable RLS
ALTER TABLE public.investment_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investment_pool ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investment_payouts ENABLE ROW LEVEL SECURITY;

-- RLS Policies for investment_queue
CREATE POLICY "Users can view all queue entries" ON public.investment_queue
  FOR SELECT USING (true);

CREATE POLICY "Users can insert own investments" ON public.investment_queue
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own investments" ON public.investment_queue
  FOR UPDATE USING (auth.uid() = user_id);

-- RLS Policies for investment_pool (everyone can read, updates via functions)
CREATE POLICY "Anyone can view pool stats" ON public.investment_pool
  FOR SELECT USING (true);

CREATE POLICY "Authenticated users can update pool" ON public.investment_pool
  FOR UPDATE USING (auth.uid() IS NOT NULL);

-- RLS Policies for investment_payouts
CREATE POLICY "Users can view all payouts" ON public.investment_payouts
  FOR SELECT USING (true);

CREATE POLICY "Authenticated users can insert payouts" ON public.investment_payouts
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Enable realtime for live updates
ALTER PUBLICATION supabase_realtime ADD TABLE public.investment_queue;
ALTER PUBLICATION supabase_realtime ADD TABLE public.investment_pool;
ALTER PUBLICATION supabase_realtime ADD TABLE public.investment_payouts;

-- Function to calculate next queue position
CREATE OR REPLACE FUNCTION public.get_next_queue_position()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(MAX(queue_position), 0) + 1 FROM investment_queue WHERE status IN ('pending', 'partial');
$$;

-- Function to process investment and distribute payouts (FIFO)
CREATE OR REPLACE FUNCTION public.process_investment(
  p_user_id uuid,
  p_amount numeric,
  p_target_payout numeric,
  p_hash_rate numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_balance numeric;
  v_new_investment_id uuid;
  v_queue_position integer;
  v_pool_balance numeric;
  v_pending_investment RECORD;
  v_payout_amount numeric;
  v_remaining_pool numeric;
  v_total_distributed numeric := 0;
BEGIN
  -- 1. Check user balance
  SELECT balance INTO v_user_balance FROM profiles WHERE id = p_user_id;
  
  IF v_user_balance IS NULL OR v_user_balance < p_amount THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
  END IF;
  
  -- 2. Deduct user balance
  UPDATE profiles SET balance = balance - p_amount WHERE id = p_user_id;
  
  -- 3. Get next queue position
  SELECT COALESCE(MAX(queue_position), 0) + 1 INTO v_queue_position 
  FROM investment_queue WHERE status IN ('pending', 'partial');
  
  -- 4. Create investment entry
  INSERT INTO investment_queue (user_id, amount, target_payout, hash_rate, queue_position, status)
  VALUES (p_user_id, p_amount, p_target_payout, p_hash_rate, v_queue_position, 'pending')
  RETURNING id INTO v_new_investment_id;
  
  -- 5. Add to pool and update stats
  UPDATE investment_pool 
  SET 
    total_invested = total_invested + p_amount,
    pool_balance = pool_balance + p_amount,
    active_queue_count = active_queue_count + 1,
    global_hash_rate = global_hash_rate + p_hash_rate,
    updated_at = now()
  WHERE id = '00000000-0000-0000-0000-000000000001'
  RETURNING pool_balance INTO v_remaining_pool;
  
  -- 6. Distribute to queue (FIFO)
  FOR v_pending_investment IN 
    SELECT * FROM investment_queue 
    WHERE status IN ('pending', 'partial') 
    AND id != v_new_investment_id
    ORDER BY queue_position ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_remaining_pool <= 0;
    
    -- Calculate how much this investment still needs
    v_payout_amount := LEAST(
      v_remaining_pool,
      v_pending_investment.target_payout - v_pending_investment.amount_paid
    );
    
    IF v_payout_amount > 0 THEN
      -- Update the investment
      UPDATE investment_queue 
      SET 
        amount_paid = amount_paid + v_payout_amount,
        status = CASE 
          WHEN amount_paid + v_payout_amount >= target_payout THEN 'completed'
          ELSE 'partial'
        END,
        completed_at = CASE 
          WHEN amount_paid + v_payout_amount >= target_payout THEN now()
          ELSE NULL
        END
      WHERE id = v_pending_investment.id;
      
      -- Credit the investor's balance
      UPDATE profiles 
      SET balance = balance + v_payout_amount 
      WHERE id = v_pending_investment.user_id;
      
      -- Record payout
      INSERT INTO investment_payouts (investment_id, recipient_id, amount, from_investment_id)
      VALUES (v_pending_investment.id, v_pending_investment.user_id, v_payout_amount, v_new_investment_id);
      
      -- Update remaining pool
      v_remaining_pool := v_remaining_pool - v_payout_amount;
      v_total_distributed := v_total_distributed + v_payout_amount;
      
      -- Update pool stats
      UPDATE investment_pool 
      SET 
        pool_balance = v_remaining_pool,
        total_paid_out = total_paid_out + v_payout_amount,
        last_payout_at = now(),
        active_queue_count = (SELECT COUNT(*) FROM investment_queue WHERE status IN ('pending', 'partial'))
      WHERE id = '00000000-0000-0000-0000-000000000001';
    END IF;
  END LOOP;
  
  RETURN jsonb_build_object(
    'success', true,
    'investment_id', v_new_investment_id,
    'queue_position', v_queue_position,
    'distributed', v_total_distributed
  );
END;
$$;

-- Function to withdraw earnings
CREATE OR REPLACE FUNCTION public.withdraw_investment_earnings(
  p_user_id uuid,
  p_investment_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_investment RECORD;
  v_withdrawable numeric;
BEGIN
  -- Get investment
  SELECT * INTO v_investment 
  FROM investment_queue 
  WHERE id = p_investment_id AND user_id = p_user_id;
  
  IF v_investment IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Investment not found');
  END IF;
  
  v_withdrawable := v_investment.amount_paid;
  
  IF v_withdrawable <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'No earnings to withdraw');
  END IF;
  
  -- Balance already credited in process_investment, just mark as withdrawn
  -- Update investment record
  UPDATE investment_queue 
  SET amount_paid = 0
  WHERE id = p_investment_id;
  
  RETURN jsonb_build_object(
    'success', true,
    'withdrawn', v_withdrawable
  );
END;
$$;
