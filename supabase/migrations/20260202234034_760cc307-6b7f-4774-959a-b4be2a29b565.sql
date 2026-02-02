-- Drop duplicate triggers (keep only one)
DROP TRIGGER IF EXISTS on_deposit_approved ON public.deposit_requests;
DROP TRIGGER IF EXISTS trigger_deposit_approval ON public.deposit_requests;

-- Drop old functions
DROP FUNCTION IF EXISTS public.handle_deposit_approval();
DROP FUNCTION IF EXISTS public.process_deposit_approval();

-- Create a single, robust deposit approval function
CREATE OR REPLACE FUNCTION public.handle_deposit_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_balance NUMERIC;
  new_balance NUMERIC;
BEGIN
  -- Only process when status changes to 'approved' from pending
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status = 'pending') THEN
    
    -- Get current balance first (with lock for safety)
    SELECT balance INTO current_balance
    FROM public.profiles
    WHERE id = NEW.user_id
    FOR UPDATE;
    
    -- Check if user exists
    IF current_balance IS NULL THEN
      -- User might not exist - log and skip
      RAISE WARNING 'User % not found in profiles for deposit %', NEW.user_id, NEW.id;
      RETURN NEW;
    END IF;
    
    -- Calculate new balance
    new_balance := COALESCE(current_balance, 0) + NEW.amount;
    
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
    
    RAISE NOTICE 'Deposit approved: User % balance updated from % to %', NEW.user_id, current_balance, new_balance;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create the trigger (BEFORE UPDATE so we can modify NEW.confirmed_at)
CREATE TRIGGER on_deposit_status_change
  BEFORE UPDATE ON public.deposit_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_deposit_status_change();

-- Enable the trigger explicitly
ALTER TABLE public.deposit_requests ENABLE TRIGGER on_deposit_status_change;