-- Create savings_deposits table for user savings
CREATE TABLE public.savings_deposits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  duration_days INTEGER NOT NULL CHECK (duration_days IN (7, 30, 90)),
  interest_rate NUMERIC NOT NULL DEFAULT 0.05,
  expected_profit NUMERIC NOT NULL DEFAULT 0,
  start_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  end_date TIMESTAMP WITH TIME ZONE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'withdrawn')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create loans table for user loans
CREATE TABLE public.loans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  interest_rate NUMERIC NOT NULL DEFAULT 0.12,
  daily_interest NUMERIC NOT NULL DEFAULT 0,
  duration_days INTEGER NOT NULL DEFAULT 30,
  repayment_date TIMESTAMP WITH TIME ZONE NOT NULL,
  total_repayment NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'repaid', 'defaulted')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create savings_pool table to track total pool and interest rates
CREATE TABLE public.savings_pool (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  total_deposits NUMERIC NOT NULL DEFAULT 0,
  total_loans NUMERIC NOT NULL DEFAULT 0,
  saving_interest_rate NUMERIC NOT NULL DEFAULT 0.05,
  loan_interest_rate NUMERIC NOT NULL DEFAULT 0.12,
  min_pool_threshold NUMERIC NOT NULL DEFAULT 0.20,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Insert initial pool record
INSERT INTO public.savings_pool (total_deposits, total_loans, saving_interest_rate, loan_interest_rate)
VALUES (0, 0, 0.05, 0.12);

-- Enable RLS
ALTER TABLE public.savings_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_pool ENABLE ROW LEVEL SECURITY;

-- RLS policies for savings_deposits
CREATE POLICY "Users can view own savings"
  ON public.savings_deposits FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own savings"
  ON public.savings_deposits FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own savings"
  ON public.savings_deposits FOR UPDATE
  USING (auth.uid() = user_id);

-- RLS policies for loans
CREATE POLICY "Users can view own loans"
  ON public.loans FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own loans"
  ON public.loans FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own loans"
  ON public.loans FOR UPDATE
  USING (auth.uid() = user_id);

-- RLS policies for savings_pool (public read)
CREATE POLICY "Anyone can view savings pool"
  ON public.savings_pool FOR SELECT
  USING (true);

CREATE POLICY "System can update savings pool"
  ON public.savings_pool FOR UPDATE
  USING (true);