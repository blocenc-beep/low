-- Change default balance from 10000 to 0 for new users
ALTER TABLE public.profiles ALTER COLUMN balance SET DEFAULT 0;

-- Also update the handle_new_user function to use 0 balance
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, email, balance)
  VALUES (NEW.id, NEW.email, 0);  -- Start with $0 balance
  RETURN NEW;
END;
$function$;