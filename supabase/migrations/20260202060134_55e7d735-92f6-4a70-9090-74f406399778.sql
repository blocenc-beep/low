-- Create withdrawal_requests table if not exists
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  amount NUMERIC NOT NULL,
  wallet_address TEXT NOT NULL,
  network VARCHAR NOT NULL DEFAULT 'TRC20',
  status VARCHAR NOT NULL DEFAULT 'pending',
  admin_notes TEXT,
  confirmed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on withdrawal_requests
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;

-- RLS policies for withdrawal_requests
CREATE POLICY "Users can create their own withdrawal requests" 
ON public.withdrawal_requests 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own withdrawal requests" 
ON public.withdrawal_requests 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all withdrawal requests" 
ON public.withdrawal_requests 
FOR SELECT 
USING (true);

CREATE POLICY "Admins can update withdrawal requests" 
ON public.withdrawal_requests 
FOR UPDATE 
USING (true);

-- Function to process deposit approval
CREATE OR REPLACE FUNCTION public.process_deposit_approval()
RETURNS TRIGGER AS $$
BEGIN
  -- Only process when status changes to 'approved'
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
    -- Update user balance
    UPDATE public.profiles 
    SET balance = COALESCE(balance, 0) + NEW.amount
    WHERE id = NEW.user_id;
    
    -- Set confirmed_at timestamp
    NEW.confirmed_at = now();
    
    -- Create notification for user
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id, 
      'deposit', 
      'Deposit Approved', 
      'Your deposit of $' || NEW.amount || ' has been approved!',
      jsonb_build_object('amount', NEW.amount, 'request_id', NEW.id)
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Function to process withdrawal approval
CREATE OR REPLACE FUNCTION public.process_withdrawal_approval()
RETURNS TRIGGER AS $$
DECLARE
  current_balance NUMERIC;
BEGIN
  -- Only process when status changes to 'approved'
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
    -- Get current balance
    SELECT COALESCE(balance, 0) INTO current_balance
    FROM public.profiles
    WHERE id = NEW.user_id;
    
    -- Check if user has sufficient balance
    IF current_balance < NEW.amount THEN
      RAISE EXCEPTION 'Insufficient balance for withdrawal';
    END IF;
    
    -- Deduct from user balance
    UPDATE public.profiles 
    SET balance = balance - NEW.amount
    WHERE id = NEW.user_id;
    
    -- Set confirmed_at timestamp
    NEW.confirmed_at = now();
    
    -- Create notification for user
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id, 
      'withdrawal', 
      'Withdrawal Approved', 
      'Your withdrawal of $' || NEW.amount || ' has been processed!',
      jsonb_build_object('amount', NEW.amount, 'request_id', NEW.id)
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Drop existing triggers if they exist
DROP TRIGGER IF EXISTS trigger_deposit_approval ON public.deposit_requests;
DROP TRIGGER IF EXISTS trigger_withdrawal_approval ON public.withdrawal_requests;

-- Create triggers
CREATE TRIGGER trigger_deposit_approval
BEFORE UPDATE ON public.deposit_requests
FOR EACH ROW
EXECUTE FUNCTION public.process_deposit_approval();

CREATE TRIGGER trigger_withdrawal_approval
BEFORE UPDATE ON public.withdrawal_requests
FOR EACH ROW
EXECUTE FUNCTION public.process_withdrawal_approval();