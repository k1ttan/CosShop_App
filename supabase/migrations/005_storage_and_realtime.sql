-- ==============================================================================
-- MIGRATION 005: SUPABASE STORAGE BUCKETS, POLICIES & REALTIME PUBLICATION
-- ==============================================================================

-- 1. Create / Update Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('costumes', 'costumes', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]),
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]),
  ('booking-proofs', 'booking-proofs', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]),
  ('chat-attachments', 'chat-attachments', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]),
  ('kyc-documents', 'kyc-documents', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']::text[])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage Policies

-- 2.1. Costumes (Public read, Admin-only write/update/delete)
DROP POLICY IF EXISTS "Public view costume images" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload costume images" ON storage.objects;
DROP POLICY IF EXISTS "Admin update costume images" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete costume images" ON storage.objects;

CREATE POLICY "Public view costume images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'costumes');

CREATE POLICY "Admin upload costume images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'costumes' AND public.is_current_user_admin());

CREATE POLICY "Admin update costume images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'costumes' AND public.is_current_user_admin());

CREATE POLICY "Admin delete costume images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'costumes' AND public.is_current_user_admin());

-- 2.2. Avatars (Public read, authenticated upload/update)
DROP POLICY IF EXISTS "Avatar images are publicly viewable" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own avatar" ON storage.objects;

CREATE POLICY "Avatar images are publicly viewable"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload own avatar"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'avatars');

CREATE POLICY "Users can update own avatar"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'avatars');

-- 2.3. Booking Proofs (Public read, Guest & Member upload)
DROP POLICY IF EXISTS "booking_proofs_public_select" ON storage.objects;
DROP POLICY IF EXISTS "booking_proofs_insert" ON storage.objects;

CREATE POLICY "booking_proofs_public_select"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'booking-proofs');

CREATE POLICY "booking_proofs_insert"
  ON storage.objects FOR INSERT
  TO public
  WITH CHECK (bucket_id = 'booking-proofs');

-- 2.4. Chat Attachments (Public read, Authenticated upload)
DROP POLICY IF EXISTS "chat_attachments_public_select" ON storage.objects;
DROP POLICY IF EXISTS "chat_attachments_auth_insert" ON storage.objects;

CREATE POLICY "chat_attachments_public_select"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'chat-attachments');

CREATE POLICY "chat_attachments_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'chat-attachments');

-- 2.5. KYC Documents (Private: only owner folder or Admin)
DROP POLICY IF EXISTS "kyc_documents_owner_or_admin_select" ON storage.objects;
DROP POLICY IF EXISTS "kyc_documents_owner_insert" ON storage.objects;

CREATE POLICY "kyc_documents_owner_or_admin_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'kyc-documents'
    AND (
      (SELECT auth.uid())::text = (storage.foldername(name))[1]
      OR public.is_current_user_admin()
    )
  );

CREATE POLICY "kyc_documents_owner_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'kyc-documents'
    AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  );

-- 3. Supabase Realtime Publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'chat_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'conversations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;
