-- Add logo_url column to tokens table
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS logo_url TEXT;

-- Create storage bucket for token logos
INSERT INTO storage.buckets (id, name, public)
VALUES ('token-logos', 'token-logos', true)
ON CONFLICT (id) DO NOTHING;

-- Allow anyone to view token logos
CREATE POLICY "Token logos are publicly viewable"
ON storage.objects FOR SELECT
USING (bucket_id = 'token-logos');

-- Allow authenticated users to upload token logos
CREATE POLICY "Users can upload token logos"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'token-logos' AND auth.uid() IS NOT NULL);

-- Allow users to update their own uploaded logos
CREATE POLICY "Users can update their token logos"
ON storage.objects FOR UPDATE
USING (bucket_id = 'token-logos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Allow users to delete their own uploaded logos
CREATE POLICY "Users can delete their token logos"
ON storage.objects FOR DELETE
USING (bucket_id = 'token-logos' AND auth.uid()::text = (storage.foldername(name))[1]);