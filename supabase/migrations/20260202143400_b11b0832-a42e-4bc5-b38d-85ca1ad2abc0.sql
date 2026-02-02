-- Create token_requests table for admin approval workflow
CREATE TABLE public.token_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  symbol TEXT NOT NULL,
  total_supply NUMERIC NOT NULL,
  market_cap NUMERIC NOT NULL,
  owner_reserve_percent NUMERIC DEFAULT 0,
  bot_percent NUMERIC DEFAULT 0,
  logo_url TEXT,
  total_cost NUMERIC NOT NULL,
  algorithm_config JSONB,
  status TEXT NOT NULL DEFAULT 'pending',
  admin_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reviewed_by UUID
);

-- Add user email for easier admin view
ALTER TABLE public.token_requests ADD COLUMN user_email TEXT;

-- Enable Row Level Security
ALTER TABLE public.token_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can view their own requests
CREATE POLICY "Users can view own token requests" 
ON public.token_requests 
FOR SELECT 
USING (auth.uid() = user_id);

-- Users can create requests
CREATE POLICY "Users can create token requests" 
ON public.token_requests 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

-- Admins can view all requests
CREATE POLICY "Admins can view all token requests" 
ON public.token_requests 
FOR SELECT 
USING (public.has_role(auth.uid(), 'admin'));

-- Admins can update requests
CREATE POLICY "Admins can update token requests" 
ON public.token_requests 
FOR UPDATE 
USING (public.has_role(auth.uid(), 'admin'));

-- Create index for faster queries
CREATE INDEX idx_token_requests_status ON public.token_requests(status);
CREATE INDEX idx_token_requests_user_id ON public.token_requests(user_id);

-- Function to process token request approval
CREATE OR REPLACE FUNCTION public.process_token_request_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Only process when status changes to 'rejected'
  IF NEW.status = 'rejected' AND (OLD.status IS NULL OR OLD.status != 'rejected') THEN
    -- Refund the user
    UPDATE public.profiles 
    SET balance = COALESCE(balance, 0) + NEW.total_cost
    WHERE id = NEW.user_id;
    
    -- Set reviewed timestamp
    NEW.reviewed_at = now();
    
    -- Create notification for user
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id, 
      'token_rejected', 
      'Token Request Rejected', 
      'Your token "' || NEW.name || '" request was rejected. $' || NEW.total_cost || ' has been refunded.',
      jsonb_build_object('amount', NEW.total_cost, 'request_id', NEW.id, 'reason', NEW.admin_notes)
    );
  END IF;
  
  -- When approved, just set timestamp (token creation handled by edge function)
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
    NEW.reviewed_at = now();
    
    -- Create notification for user
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id, 
      'token_approved', 
      'Token Request Approved', 
      'Your token "' || NEW.name || '" has been approved and is now listed!',
      jsonb_build_object('request_id', NEW.id)
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger
CREATE TRIGGER on_token_request_status_change
  BEFORE UPDATE ON public.token_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.process_token_request_approval();