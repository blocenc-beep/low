-- Add fake_txid_count to user_restrictions for 3-strike tracking
ALTER TABLE public.user_restrictions 
ADD COLUMN IF NOT EXISTS fake_txid_count INTEGER DEFAULT 0;

-- Add unique constraint on transaction_id to prevent duplicates at database level
ALTER TABLE public.deposit_requests 
ADD CONSTRAINT deposit_requests_transaction_id_unique UNIQUE (transaction_id);

-- Create function to increment fake TxID count and auto-flag after 3 strikes
CREATE OR REPLACE FUNCTION public.increment_fake_txid_count(p_user_id uuid, p_admin_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_current_count INTEGER;
  v_restriction_id UUID;
BEGIN
  -- Get or create user restriction record
  SELECT id, COALESCE(fake_txid_count, 0) INTO v_restriction_id, v_current_count
  FROM user_restrictions
  WHERE user_id = p_user_id AND is_active = true
  LIMIT 1;

  IF v_restriction_id IS NULL THEN
    -- Create new restriction record
    INSERT INTO user_restrictions (user_id, restriction_type, reason, restricted_by, is_active, fake_txid_count)
    VALUES (p_user_id, 'fake_txid_warning', p_reason, p_admin_id, true, 1)
    RETURNING id INTO v_restriction_id;
    v_current_count := 1;
  ELSE
    -- Increment count
    v_current_count := v_current_count + 1;
    UPDATE user_restrictions
    SET fake_txid_count = v_current_count,
        reason = p_reason,
        restricted_at = now()
    WHERE id = v_restriction_id;
  END IF;

  -- Auto-flag as suspicious after 3 strikes
  IF v_current_count >= 3 THEN
    UPDATE user_restrictions
    SET restriction_type = 'suspicious_account',
        reason = '3+ fake TxID attempts detected. Deposit/Withdraw disabled.',
        is_active = true
    WHERE id = v_restriction_id;

    -- Create notification for user
    INSERT INTO notifications (user_id, type, title, message, data)
    VALUES (
      p_user_id,
      'account_restricted',
      'Account Restricted',
      'Your account has been flagged due to multiple invalid transaction submissions. Deposit and withdrawal features are disabled.',
      jsonb_build_object('fake_txid_count', v_current_count)
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'fake_txid_count', v_current_count,
    'is_suspended', v_current_count >= 3
  );
END;
$$;

-- Create function to check if user is restricted from deposits
CREATE OR REPLACE FUNCTION public.check_user_deposit_restriction(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_restriction RECORD;
BEGIN
  SELECT * INTO v_restriction
  FROM user_restrictions
  WHERE user_id = p_user_id 
    AND is_active = true
    AND (restriction_type = 'suspicious_account' OR fake_txid_count >= 3)
  LIMIT 1;

  IF v_restriction.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'is_restricted', true,
      'reason', v_restriction.reason,
      'fake_txid_count', COALESCE(v_restriction.fake_txid_count, 0)
    );
  END IF;

  RETURN jsonb_build_object('is_restricted', false);
END;
$$;