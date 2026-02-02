-- ধাপ ১: Role enum তৈরি
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

-- ধাপ ২: user_roles টেবিল তৈরি
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, role)
);

-- ধাপ ৩: RLS Enable
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- ধাপ ৪: Security Definer Function (Recursive RLS এড়াতে)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;