DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.tokens;
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
END;
$$;