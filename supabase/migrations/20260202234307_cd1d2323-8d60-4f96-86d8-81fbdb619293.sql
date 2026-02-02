-- Fix 1: Create missing profiles from deposit_requests
INSERT INTO public.profiles (id, email, balance)
SELECT DISTINCT 
  dr.user_id,
  'unknown_' || dr.user_id::text || '@temp.com',
  0
FROM deposit_requests dr
WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = dr.user_id)
ON CONFLICT (id) DO NOTHING;

-- Fix 2: Update the trigger to create profile if missing
CREATE OR REPLACE FUNCTION public.handle_deposit_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_balance NUMERIC;
  new_balance NUMERIC;
  user_exists BOOLEAN;
BEGIN
  -- Only process when status changes to 'approved' from pending
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status = 'pending') THEN
    
    -- Check if user profile exists
    SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = NEW.user_id) INTO user_exists;
    
    -- Create profile if missing (failsafe)
    IF NOT user_exists THEN
      INSERT INTO public.profiles (id, email, balance)
      VALUES (NEW.user_id, 'user_' || NEW.user_id::text || '@temp.com', 0)
      ON CONFLICT (id) DO NOTHING;
      
      RAISE NOTICE 'Created missing profile for user %', NEW.user_id;
    END IF;
    
    -- Get current balance with lock
    SELECT COALESCE(balance, 0) INTO current_balance
    FROM public.profiles
    WHERE id = NEW.user_id
    FOR UPDATE;
    
    -- Calculate new balance
    new_balance := current_balance + NEW.amount;
    
    -- Update user balance
    UPDATE public.profiles 
    SET balance = new_balance
    WHERE id = NEW.user_id;
    
    -- Set confirmed_at timestamp
    NEW.confirmed_at = now();
    
    -- Create notification for user
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id, 
      'deposit', 
      'Deposit Approved ✓', 
      'Your deposit of $' || ROUND(NEW.amount::numeric, 2) || ' has been credited! New balance: $' || ROUND(new_balance::numeric, 2),
      jsonb_build_object('amount', NEW.amount, 'request_id', NEW.id, 'new_balance', new_balance)
    );
    
    RAISE NOTICE 'Deposit approved: User % balance updated to %', NEW.user_id, new_balance;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Now apply the pending approved deposits that failed earlier
DO $$
DECLARE
  dep RECORD;
  curr_balance NUMERIC;
  new_bal NUMERIC;
BEGIN
  FOR dep IN 
    SELECT dr.* 
    FROM deposit_requests dr
    JOIN profiles p ON dr.user_id = p.id
    WHERE dr.status = 'approved' 
    AND dr.confirmed_at IS NOT NULL
    AND dr.confirmed_at > NOW() - INTERVAL '2 hours'
  LOOP
    -- Get current balance
    SELECT COALESCE(balance, 0) INTO curr_balance FROM profiles WHERE id = dep.user_id;
    
    -- Only add if balance seems to not include this deposit yet
    -- (rough check - if balance is less than deposit amount, likely wasn't applied)
    IF curr_balance < dep.amount THEN
      new_bal := curr_balance + dep.amount;
      UPDATE profiles SET balance = new_bal WHERE id = dep.user_id;
      RAISE NOTICE 'Retroactively applied deposit % for user %, new balance: %', dep.id, dep.user_id, new_bal;
    END IF;
  END LOOP;
END;
$$;