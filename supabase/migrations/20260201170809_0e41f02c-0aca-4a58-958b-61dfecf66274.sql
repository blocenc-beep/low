-- Enable realtime publication for core trading tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.tokens;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.candles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trades;