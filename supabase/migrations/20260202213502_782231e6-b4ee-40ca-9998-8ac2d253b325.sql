
-- Function to update user balance when deposit is approved
CREATE OR REPLACE FUNCTION public.handle_deposit_approval()
RETURNS TRIGGER AS $$
BEGIN
  -- Only process when status changes to 'approved'
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status = 'pending') THEN
    -- Add the deposit amount to user's balance
    UPDATE public.profiles
    SET balance = COALESCE(balance, 0) + NEW.amount
    WHERE id = NEW.user_id;
    
    -- Log the balance update
    RAISE NOTICE 'Updated balance for user % by adding %', NEW.user_id, NEW.amount;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger for deposit approvals
DROP TRIGGER IF EXISTS on_deposit_approved ON public.deposit_requests;
CREATE TRIGGER on_deposit_approved
  AFTER UPDATE ON public.deposit_requests
  FOR EACH ROW
  WHEN (NEW.status = 'approved' AND OLD.status = 'pending')
  EXECUTE FUNCTION public.handle_deposit_approval();

-- Function to handle withdraw approval (deduct balance)
CREATE OR REPLACE FUNCTION public.handle_withdraw_approval()
RETURNS TRIGGER AS $$
BEGIN
  -- Only process when status changes to 'approved'
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status = 'pending') THEN
    -- Deduct the withdraw amount from user's balance
    UPDATE public.profiles
    SET balance = COALESCE(balance, 0) - NEW.amount
    WHERE id = NEW.user_id;
    
    RAISE NOTICE 'Deducted balance for user % by %', NEW.user_id, NEW.amount;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger for withdraw approvals
DROP TRIGGER IF EXISTS on_withdraw_approved ON public.withdraw_requests;
CREATE TRIGGER on_withdraw_approved
  AFTER UPDATE ON public.withdraw_requests
  FOR EACH ROW
  WHEN (NEW.status = 'approved' AND OLD.status = 'pending')
  EXECUTE FUNCTION public.handle_withdraw_approval();

-- Function to handle withdraw rejection (refund balance that was held)
CREATE OR REPLACE FUNCTION public.handle_withdraw_rejection()
RETURNS TRIGGER AS $$
BEGIN
  -- Only process when status changes to 'rejected' and balance was already deducted
  IF NEW.status = 'rejected' AND OLD.status = 'pending' THEN
    -- If balance was already deducted when request was created, add it back
    -- Note: This depends on your flow - if balance is deducted at request time
    -- Currently we'll skip this since balance is deducted on approval
    NULL;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
