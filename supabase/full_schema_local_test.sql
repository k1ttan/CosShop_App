-- ==============================================================================
-- COSRENT — CONSOLIDATED FULL SCHEMA & SEED (Supabase PostgreSQL)
-- File: supabase/full_schema_local_test.sql
-- Consolidated cleanly from migrations 001..005 + seed.sql
-- ==============================================================================

-- ──────────────────────────────────────────────────────────────────────────────
-- 1. EXTENSIONS
-- ──────────────────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ──────────────────────────────────────────────────────────────────────────────
-- 2. ENUMS
-- ──────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE kyc_status AS ENUM ('unsubmitted', 'pending', 'verified', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE costume_status AS ENUM ('available', 'rented', 'cleaning', 'broken', 'hidden');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE booking_status AS ENUM (
    'pending', 'confirmed', 'shipping', 'renting',
    'returned', 'inspecting', 'deposit_refunded', 'deposit_withheld',
    'cancelled', 'overdue'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('unpaid', 'deposit_paid', 'fully_paid', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE shipping_method AS ENUM ('self_pickup', 'shop_delivery', 'third_party_courier');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE cancelled_by AS ENUM ('user', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE refund_status AS ENUM ('not_applicable', 'pending_refund', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ──────────────────────────────────────────────────────────────────────────────
-- 3. TABLES
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  default_address TEXT,
  avatar_url TEXT,
  cccd_image_url TEXT,
  kyc_status kyc_status NOT NULL DEFAULT 'unsubmitted',
  kyc_rejection_reason TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.costumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  series TEXT NOT NULL,
  character TEXT NOT NULL,
  brand TEXT,
  description TEXT,
  status costume_status NOT NULL DEFAULT 'available',
  rent_price_per_day NUMERIC(12, 0) NOT NULL CHECK (rent_price_per_day > 0),
  rent_price_fes NUMERIC(12, 0) NOT NULL DEFAULT 210000 CHECK (rent_price_fes > 0),
  deposit_price NUMERIC(12, 0) NOT NULL CHECK (deposit_price > 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  buffer_days INTEGER NOT NULL DEFAULT 3 CHECK (buffer_days >= 0),
  late_fee_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.5 CHECK (late_fee_multiplier >= 1),
  weight_kg DOUBLE PRECISION CHECK (weight_kg IS NULL OR weight_kg > 0),
  image_urls TEXT[] NOT NULL DEFAULT '{}',
  tags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  guest_name TEXT,
  guest_phone TEXT,
  costume_id UUID NOT NULL REFERENCES public.costumes(id) ON DELETE RESTRICT,
  rental_type TEXT NOT NULL DEFAULT 'fes' CHECK (rental_type IN ('test', 'fes')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status booking_status NOT NULL DEFAULT 'pending',
  total_rent_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (total_rent_fee >= 0),
  deposit_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (deposit_fee >= 0),
  shipping_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  late_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (late_fee >= 0),
  total_amount NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_status payment_status NOT NULL DEFAULT 'unpaid',
  shipping_method shipping_method NOT NULL,
  shipping_address TEXT,
  cancelled_by cancelled_by,
  refund_status refund_status,
  carrier_name TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  shipped_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  received_images TEXT[] NOT NULL DEFAULT '{}',
  received_note TEXT,
  condition_on_return TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT end_on_or_after_start CHECK (end_date >= start_date),
  CONSTRAINT booking_customer_identity CHECK (
    user_id IS NOT NULL OR (guest_name IS NOT NULL AND guest_phone IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.profile_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_full_name TEXT,
  requested_phone TEXT,
  requested_default_address TEXT,
  requested_avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'delivery' CHECK (type IN ('delivery', 'booking_status', 'general', 'chat')),
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  costume_id UUID NOT NULL REFERENCES public.costumes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  images TEXT[] NOT NULL DEFAULT '{}',
  rental_type TEXT NOT NULL DEFAULT 'fes' CHECK (rental_type IN ('test', 'fes')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_preview TEXT,
  user_unread_count INTEGER NOT NULL DEFAULT 0 CHECK (user_unread_count >= 0),
  admin_unread_count INTEGER NOT NULL DEFAULT 0 CHECK (admin_unread_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'admin')),
  content TEXT,
  image_urls TEXT[] NOT NULL DEFAULT '{}',
  reply_to_id UUID REFERENCES public.chat_messages(id) ON DELETE SET NULL,
  context_type TEXT CHECK (context_type IN ('costume', 'booking')),
  context_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ──────────────────────────────────────────────────────────────────────────────
-- 4. CLEAN INDEXES (No Duplicates)
-- ──────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_costumes_series ON public.costumes (series);
CREATE INDEX IF NOT EXISTS idx_costumes_status ON public.costumes (status);

CREATE INDEX IF NOT EXISTS idx_bookings_costume_schedule ON public.bookings (costume_id, start_date, end_date, status);
CREATE INDEX IF NOT EXISTS idx_bookings_user_created ON public.bookings (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings (status);
CREATE INDEX IF NOT EXISTS idx_bookings_is_archived ON public.bookings (is_archived, status);

CREATE INDEX IF NOT EXISTS idx_profile_change_requests_user_id ON public.profile_change_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_profile_change_requests_status ON public.profile_change_requests (status);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications (user_id, is_read) WHERE is_read = FALSE;

CREATE INDEX IF NOT EXISTS idx_reviews_costume_created ON public.reviews (costume_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews (user_id);

CREATE INDEX IF NOT EXISTS idx_conversations_user_status ON public.conversations (user_id, status);
CREATE INDEX IF NOT EXISTS idx_conversations_last_message_at ON public.conversations (last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created ON public.chat_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_reply_to ON public.chat_messages (reply_to_id) WHERE reply_to_id IS NOT NULL;

-- ──────────────────────────────────────────────────────────────────────────────
-- 5. FUNCTIONS & TRIGGERS
-- ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_admin FROM public.profiles WHERE id = auth.uid()),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin BOOLEAN := FALSE;
  v_full_name TEXT;
  v_phone TEXT;
  v_default_address TEXT;
BEGIN
  IF NEW.raw_app_meta_data IS NOT NULL AND (NEW.raw_app_meta_data->>'is_admin') IS NOT NULL THEN
    v_is_admin := (NEW.raw_app_meta_data->>'is_admin')::boolean;
  ELSIF NEW.raw_user_meta_data IS NOT NULL AND (NEW.raw_user_meta_data->>'is_admin') IS NOT NULL THEN
    v_is_admin := (NEW.raw_user_meta_data->>'is_admin')::boolean;
  END IF;

  IF NEW.raw_user_meta_data IS NOT NULL THEN
    v_full_name := NEW.raw_user_meta_data->>'full_name';
    v_phone := NEW.raw_user_meta_data->>'phone';
    v_default_address := NEW.raw_user_meta_data->>'default_address';
  END IF;

  INSERT INTO public.profiles (
    id, full_name, phone, default_address, is_admin, kyc_status
  )
  VALUES (
    NEW.id, v_full_name, v_phone, v_default_address, v_is_admin,
    CASE WHEN v_is_admin THEN 'verified'::kyc_status ELSE 'unsubmitted'::kyc_status END
  )
  ON CONFLICT (id) DO UPDATE
  SET
    full_name       = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    phone           = COALESCE(EXCLUDED.phone, public.profiles.phone),
    default_address = COALESCE(EXCLUDED.default_address, public.profiles.default_address),
    is_admin        = EXCLUDED.is_admin,
    kyc_status      = CASE WHEN EXCLUDED.is_admin THEN 'verified'::kyc_status ELSE public.profiles.kyc_status END;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user error for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'authenticated' AND NOT public.is_current_user_admin() THEN
    IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
      RAISE EXCEPTION 'Only administrators can change is_admin';
    END IF;

    IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status
       AND NEW.kyc_status IN ('verified', 'rejected') THEN
      RAISE EXCEPTION 'Only administrators can approve or reject KYC';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

CREATE OR REPLACE FUNCTION public.handle_new_chat_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_preview TEXT;
BEGIN
  SELECT user_id INTO v_user_id
  FROM public.conversations
  WHERE id = NEW.conversation_id;

  IF NEW.content IS NOT NULL AND TRIM(NEW.content) <> '' THEN
    v_preview := SUBSTRING(NEW.content, 1, 100);
  ELSIF array_length(NEW.image_urls, 1) > 0 THEN
    v_preview := '📷 [Hình ảnh]';
  ELSE
    v_preview := 'Tin nhắn mới';
  END IF;

  IF NEW.sender_role = 'admin' THEN
    UPDATE public.conversations
    SET
      last_message_at = NEW.created_at,
      last_message_preview = v_preview,
      user_unread_count = user_unread_count + 1,
      updated_at = NOW()
    WHERE id = NEW.conversation_id;

    IF v_user_id IS NOT NULL THEN
      INSERT INTO public.notifications (
        user_id, title, message, type, link, is_read, created_at
      ) VALUES (
        v_user_id, '🌸 Tin nhắn mới từ Shop CosRent', v_preview, 'chat', '#chat', FALSE, NOW()
      );
    END IF;
  ELSE
    UPDATE public.conversations
    SET
      last_message_at = NEW.created_at,
      last_message_preview = v_preview,
      admin_unread_count = admin_unread_count + 1,
      updated_at = NOW()
    WHERE id = NEW.conversation_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_chat_message_insert ON public.chat_messages;
CREATE TRIGGER trg_chat_message_insert
  AFTER INSERT ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_chat_message();

CREATE OR REPLACE FUNCTION public.check_booking_availability(
  p_costume_id UUID,
  p_start_date DATE,
  p_end_date DATE,
  p_exclude_booking_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quantity INTEGER;
  v_buffer_days INTEGER;
  v_overlapping_count INTEGER;
  v_has_prev_conflict BOOLEAN;
  v_has_next_conflict BOOLEAN;
BEGIN
  IF p_end_date < p_start_date THEN
    RETURN FALSE;
  END IF;

  SELECT quantity, GREATEST(3, COALESCE(buffer_days, 3))
  INTO v_quantity, v_buffer_days
  FROM public.costumes
  WHERE id = p_costume_id
  FOR SHARE;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  SELECT COUNT(*)
  INTO v_overlapping_count
  FROM public.bookings
  WHERE costume_id = p_costume_id
    AND status IN ('confirmed', 'shipping', 'renting', 'overdue')
    AND (p_exclude_booking_id IS NULL OR id <> p_exclude_booking_id)
    AND start_date <= p_end_date
    AND end_date >= p_start_date;

  IF v_quantity > 1 THEN
    RETURN v_overlapping_count < v_quantity;
  END IF;

  IF v_overlapping_count > 0 THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.bookings
    WHERE costume_id = p_costume_id
      AND status IN ('confirmed', 'shipping', 'renting', 'overdue', 'returned', 'inspecting')
      AND (p_exclude_booking_id IS NULL OR id <> p_exclude_booking_id)
      AND end_date < p_start_date
      AND end_date >= (p_start_date - v_buffer_days)
  ) INTO v_has_prev_conflict;

  IF v_has_prev_conflict THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.bookings
    WHERE costume_id = p_costume_id
      AND status IN ('confirmed', 'shipping', 'renting', 'overdue')
      AND (p_exclude_booking_id IS NULL OR id <> p_exclude_booking_id)
      AND start_date > p_end_date
      AND start_date <= (p_end_date + v_buffer_days)
  ) INTO v_has_next_conflict;

  RETURN NOT v_has_next_conflict;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_overdue_bookings()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.bookings b
  SET
    status = 'overdue',
    late_fee = (CURRENT_DATE - b.end_date)
      * (CASE
          WHEN b.rental_type = 'fes' THEN COALESCE(c.rent_price_fes, c.rent_price_per_day)
          ELSE c.rent_price_per_day
        END)
      * c.late_fee_multiplier,
    total_amount = b.total_rent_fee + b.deposit_fee + b.shipping_fee
      + (CURRENT_DATE - b.end_date)
      * (CASE
          WHEN b.rental_type = 'fes' THEN COALESCE(c.rent_price_fes, c.rent_price_per_day)
          ELSE c.rent_price_per_day
        END)
      * c.late_fee_multiplier
  FROM public.costumes c
  WHERE b.costume_id = c.id
    AND b.status IN ('renting', 'overdue')
    AND b.end_date < CURRENT_DATE;
END;
$$;

-- ──────────────────────────────────────────────────────────────────────────────
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ──────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.costumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;

CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_admin_all"
  ON public.profiles FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- Costumes
DROP POLICY IF EXISTS "costumes_select_available" ON public.costumes;
DROP POLICY IF EXISTS "costumes_admin_all" ON public.costumes;

CREATE POLICY "costumes_select_available"
  ON public.costumes FOR SELECT TO public
  USING (status != 'hidden');

CREATE POLICY "costumes_admin_all"
  ON public.costumes FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- Bookings
DROP POLICY IF EXISTS "bookings_select_own" ON public.bookings;
DROP POLICY IF EXISTS "bookings_select_public_schedule" ON public.bookings;
DROP POLICY IF EXISTS "bookings_insert_all" ON public.bookings;
DROP POLICY IF EXISTS "bookings_update_own_pending" ON public.bookings;
DROP POLICY IF EXISTS "bookings_update_own" ON public.bookings;
DROP POLICY IF EXISTS "bookings_admin_all" ON public.bookings;

CREATE POLICY "bookings_select_own"
  ON public.bookings FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "bookings_select_public_schedule"
  ON public.bookings FOR SELECT TO public
  USING (status IN ('confirmed', 'shipping', 'renting', 'overdue', 'returned', 'inspecting'));

CREATE POLICY "bookings_insert_all"
  ON public.bookings FOR INSERT TO public
  WITH CHECK (
    (auth.role() = 'authenticated' AND (SELECT auth.uid()) = user_id)
    OR (user_id IS NULL AND guest_name IS NOT NULL AND guest_phone IS NOT NULL)
  );

CREATE POLICY "bookings_update_own"
  ON public.bookings FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id AND status IN ('pending', 'shipping'))
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "bookings_admin_all"
  ON public.bookings FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- Profile Change Requests
DROP POLICY IF EXISTS "profile_requests_select_own" ON public.profile_change_requests;
DROP POLICY IF EXISTS "profile_requests_insert_own" ON public.profile_change_requests;
DROP POLICY IF EXISTS "profile_requests_admin_all" ON public.profile_change_requests;

CREATE POLICY "profile_requests_select_own"
  ON public.profile_change_requests FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "profile_requests_insert_own"
  ON public.profile_change_requests FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "profile_requests_admin_all"
  ON public.profile_change_requests FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- Notifications
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_own_or_admin" ON public.notifications;
DROP POLICY IF EXISTS "notifications_admin_all" ON public.notifications;

CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "notifications_insert_own_or_admin"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_current_user_admin());

CREATE POLICY "notifications_admin_all"
  ON public.notifications FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- Reviews
DROP POLICY IF EXISTS "reviews_select_all" ON public.reviews;
DROP POLICY IF EXISTS "reviews_insert_verified_renter" ON public.reviews;
DROP POLICY IF EXISTS "reviews_delete_own_or_admin" ON public.reviews;

CREATE POLICY "reviews_select_all"
  ON public.reviews FOR SELECT TO public
  USING (true);

CREATE POLICY "reviews_insert_verified_renter"
  ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.user_id = (SELECT auth.uid())
        AND b.costume_id = reviews.costume_id
        AND b.status IN ('returned', 'deposit_refunded', 'inspecting')
    )
  );

CREATE POLICY "reviews_delete_own_or_admin"
  ON public.reviews FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_current_user_admin());

-- Conversations
DROP POLICY IF EXISTS "conversations_user_select" ON public.conversations;
DROP POLICY IF EXISTS "conversations_user_insert" ON public.conversations;
DROP POLICY IF EXISTS "conversations_user_update" ON public.conversations;
DROP POLICY IF EXISTS "conversations_admin_all" ON public.conversations;

CREATE POLICY "conversations_user_select"
  ON public.conversations FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_user_insert"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_user_update"
  ON public.conversations FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_admin_all"
  ON public.conversations FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- Chat Messages
DROP POLICY IF EXISTS "chat_messages_user_select" ON public.chat_messages;
DROP POLICY IF EXISTS "chat_messages_user_insert" ON public.chat_messages;
DROP POLICY IF EXISTS "chat_messages_admin_all" ON public.chat_messages;

CREATE POLICY "chat_messages_user_select"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "chat_messages_user_insert"
  ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_role = 'user'
    AND (SELECT auth.uid()) = sender_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND c.user_id = (SELECT auth.uid())
        AND c.status = 'active'
    )
  );

CREATE POLICY "chat_messages_admin_all"
  ON public.chat_messages FOR ALL TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- ──────────────────────────────────────────────────────────────────────────────
-- 7. STORAGE BUCKETS & POLICIES
-- ──────────────────────────────────────────────────────────────────────────────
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

DROP POLICY IF EXISTS "Public view costume images" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload costume images" ON storage.objects;
DROP POLICY IF EXISTS "Admin update costume images" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete costume images" ON storage.objects;
CREATE POLICY "Public view costume images" ON storage.objects FOR SELECT TO public USING (bucket_id = 'costumes');
CREATE POLICY "Admin upload costume images" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'costumes' AND public.is_current_user_admin());
CREATE POLICY "Admin update costume images" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'costumes' AND public.is_current_user_admin());
CREATE POLICY "Admin delete costume images" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'costumes' AND public.is_current_user_admin());

DROP POLICY IF EXISTS "Avatar images are publicly viewable" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own avatar" ON storage.objects;
CREATE POLICY "Avatar images are publicly viewable" ON storage.objects FOR SELECT TO public USING (bucket_id = 'avatars');
CREATE POLICY "Users can upload own avatar" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Users can update own avatar" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "booking_proofs_public_select" ON storage.objects;
DROP POLICY IF EXISTS "booking_proofs_insert" ON storage.objects;
CREATE POLICY "booking_proofs_public_select" ON storage.objects FOR SELECT TO public USING (bucket_id = 'booking-proofs');
CREATE POLICY "booking_proofs_insert" ON storage.objects FOR INSERT TO public WITH CHECK (bucket_id = 'booking-proofs');

DROP POLICY IF EXISTS "chat_attachments_public_select" ON storage.objects;
DROP POLICY IF EXISTS "chat_attachments_auth_insert" ON storage.objects;
CREATE POLICY "chat_attachments_public_select" ON storage.objects FOR SELECT TO public USING (bucket_id = 'chat-attachments');
CREATE POLICY "chat_attachments_auth_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'chat-attachments');

DROP POLICY IF EXISTS "kyc_documents_owner_or_admin_select" ON storage.objects;
DROP POLICY IF EXISTS "kyc_documents_owner_insert" ON storage.objects;
CREATE POLICY "kyc_documents_owner_or_admin_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'kyc-documents' AND ((SELECT auth.uid())::text = (storage.foldername(name))[1] OR public.is_current_user_admin()));
CREATE POLICY "kyc_documents_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'kyc-documents' AND (SELECT auth.uid())::text = (storage.foldername(name))[1]);

-- ──────────────────────────────────────────────────────────────────────────────
-- 8. REALTIME PUBLICATION
-- ──────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'chat_messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'conversations') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ──────────────────────────────────────────────────────────────────────────────
-- 9. SEED DATA (DEV / TEST)
-- ──────────────────────────────────────────────────────────────────────────────
UPDATE auth.users
SET
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, '')
WHERE confirmation_token IS NULL
   OR recovery_token IS NULL
   OR email_change_token_new IS NULL
   OR email_change IS NULL;

DO $$
DECLARE
  v_admin_id UUID := '00000000-0000-0000-0000-000000000001';
  v_user1_id UUID := '00000000-0000-0000-0000-000000000002';
  v_user2_id UUID := '00000000-0000-0000-0000-000000000003';
  v_encrypted_pw TEXT;
BEGIN
  v_encrypted_pw := crypt('123456', gen_salt('bf'));

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@cosrent.vn') THEN
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'admin@cosrent.vn', v_encrypted_pw, NOW(),
      '{"provider":"email","providers":["email"],"is_admin":true}'::jsonb,
      '{"full_name":"Quản Trị Viên CosRent","phone":"0909000001","is_admin":true}'::jsonb,
      NOW(), NOW(), '', '', '', ''
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = v_encrypted_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"is_admin":true}'::jsonb,
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"is_admin":true}'::jsonb,
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, '')
    WHERE email = 'admin@cosrent.vn';
    SELECT id INTO v_admin_id FROM auth.users WHERE email = 'admin@cosrent.vn';
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, default_address, is_admin, kyc_status)
  VALUES (v_admin_id, 'Quản Trị Viên CosRent', '0909000001', '72 Lê Thánh Tôn, Bến Nghé, Quận 1, TP. HCM', TRUE, 'verified'::kyc_status)
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, default_address = EXCLUDED.default_address, is_admin = TRUE, kyc_status = 'verified'::kyc_status;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'user1@cosrent.vn') THEN
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      v_user1_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'user1@cosrent.vn', v_encrypted_pw, NOW(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Nguyễn Hà My","phone":"0918123456"}'::jsonb,
      NOW(), NOW(), '', '', '', ''
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = v_encrypted_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, '')
    WHERE email = 'user1@cosrent.vn';
    SELECT id INTO v_user1_id FROM auth.users WHERE email = 'user1@cosrent.vn';
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, default_address, is_admin, kyc_status)
  VALUES (v_user1_id, 'Nguyễn Hà My', '0918123456', '123 Nguyễn Thị Minh Khai, Quận 3, TP. HCM', FALSE, 'verified'::kyc_status)
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, default_address = EXCLUDED.default_address, kyc_status = 'verified'::kyc_status;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'user2@cosrent.vn') THEN
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      v_user2_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'user2@cosrent.vn', v_encrypted_pw, NOW(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Trần Minh Quân","phone":"0987654321"}'::jsonb,
      NOW(), NOW(), '', '', '', ''
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = v_encrypted_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, '')
    WHERE email = 'user2@cosrent.vn';
    SELECT id INTO v_user2_id FROM auth.users WHERE email = 'user2@cosrent.vn';
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, default_address, is_admin, kyc_status)
  VALUES (v_user2_id, 'Trần Minh Quân', '0987654321', '456 Lê Văn Sỹ, Quận Tân Bình, TP. HCM', FALSE, 'pending'::kyc_status)
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, default_address = EXCLUDED.default_address, kyc_status = 'pending'::kyc_status;

  INSERT INTO public.profiles (id, full_name, is_admin, kyc_status)
  SELECT
    u.id,
    COALESCE(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
    COALESCE((u.raw_app_meta_data->>'is_admin')::boolean, (u.raw_user_meta_data->>'is_admin')::boolean, FALSE),
    CASE
      WHEN COALESCE((u.raw_app_meta_data->>'is_admin')::boolean, (u.raw_user_meta_data->>'is_admin')::boolean, FALSE)
      THEN 'verified'::kyc_status ELSE 'unsubmitted'::kyc_status
    END
  FROM auth.users u
  WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
  ON CONFLICT (id) DO NOTHING;
END $$;

INSERT INTO public.costumes (
  id, name, series, character, brand, description,
  status, rent_price_per_day, rent_price_fes, deposit_price,
  quantity, buffer_days, late_fee_multiplier,
  weight_kg, image_urls, tags
) VALUES
('11111111-1111-1111-1111-111111111111', 'Raiden Shogun - Lôi Thần Ei (Full Set + Vũ Khí Trấn)', 'Genshin Impact', 'Raiden Shogun', 'Uwowo Studio', 'Set trang phục cao cấp thiết kế gấm dệt chỉ vàng, bao gồm trang phục, giáp vai kim loại, wig tạo kiểu chuẩn anime và vũ khí Đoạn Thảo Trường Đao (Engulfing Lightning) phát sáng.', 'available', 180000, 250000, 600000, 2, 3, 1.5, 2.2, ARRAY['https://images.unsplash.com/photo-1578632767115-351597cf2477?w=800&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=800&auto=format&fit=crop&q=80'], ARRAY['HOT', 'Best Seller', 'Full Set', 'Size M']),
('22222222-2222-2222-2222-222222222222', 'Frieren - Pháp Sư Ngàn Tuổi (Áo Choàng + Gậy Phép Thuật)', 'Sousou no Frieren', 'Frieren', 'DokiDoki Cosplay', 'Trang phục pháp sư Frieren chất liệu dạ tuyết cao cấp, kèm tai elf silicon y tế, tóc giả hai chùm bạch kim mềm mượt và trượng phép thuật dài 1m4 tháo lắp tiện lợi.', 'available', 140000, 200000, 450000, 1, 3, 1.5, 1.8, ARRAY['https://images.unsplash.com/photo-1563089145-599997674d42?w=800&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=800&auto=format&fit=crop&q=80'], ARRAY['MỚI', 'Trending', 'Phổ biến', 'Size S-M']),
('33333333-3333-3333-3333-333333333333', 'Acheron - Hoàng Tuyền (Váy Dạ Chiến + Trường Kiếm Thệ Ước)', 'Honkai: Star Rail', 'Acheron', 'Manmei', 'Set cosplay siêu phẩm Honkai Star Rail chi tiết thêu vi tính sắc sảo, tà áo bất đối xứng, găng tay da lộn, bốt cao cổ và thanh Nodachi dài 1m6 cực ngầu.', 'available', 200000, 280000, 700000, 1, 3, 1.8, 2.8, ARRAY['https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=800&auto=format&fit=crop&q=80'], ARRAY['VIP', 'Cực phẩm', 'Size M-L']),
('44444444-4444-4444-4444-444444444444', 'Kamado Nezuko - Quỷ Muội (Kimono Hồng + Ống Tre + Wig Siêu Dài)', 'Kimetsu no Yaiba', 'Nezuko Kamado', 'Miaocos', 'Kimono hồng họa tiết asanoha truyền thống, obi kẻ caro đen trắng, haori đen lót lụa, ống tre ngậm chất liệu resin an toàn và tóc giả ombre cam tự nhiên.', 'available', 120000, 170000, 350000, 3, 3, 1.5, 1.5, ARRAY['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop&q=80'], ARRAY['Dễ mặc', 'Fes Favorite', 'Free size']),
('55555555-5555-5555-5555-555555555555', 'Hatsune Miku - Ca Sĩ Ảo Quốc Dân (Bản Original 16th Anniversary)', 'Vocaloid', 'Hatsune Miku', 'Taobao Studio', 'Set Miku bản kỷ niệm phối màu bạc kim loại hologram tương lai, cà vạt xanh ngọc, tay áo rời có led viền phát sáng, tóc giả twin-tail xanh ngọc dài 1m2.', 'available', 160000, 220000, 500000, 2, 3, 1.5, 1.6, ARRAY['https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=800&auto=format&fit=crop&q=80'], ARRAY['Biểu diễn', 'Hologram', 'Size S']),
('66666666-6666-6666-6666-666666666666', 'Gojo Satoru - Chú Thuật Sư Mạnh Nhất (Đồng Phục Cao Chuyên + Bịt Mắt)', 'Jujutsu Kaisen', 'Gojo Satoru', 'Uwowo Studio', 'Áo khoác form rộng cổ cao chuẩn dáng mẫu, quần âu ống suông, bịt mắt da mềm thoáng khí kèm kính đen mát, tóc giả bạc vuốt form tự nhiên.', 'available', 130000, 180000, 400000, 2, 3, 1.5, 1.4, ARRAY['https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=800&auto=format&fit=crop&q=80'], ARRAY['Nam', 'Cool ngầu', 'Size L-XL']),
('77777777-7777-7777-7777-777777777777', 'Yor Forger - Điệp Viên Sát Thủ (Váy Đỏ + Vương Miện Gai)', 'Spy x Family', 'Yor Forger', 'DokiDoki Cosplay', 'Bộ váy đỏ sang trọng phong cách ám sát viên, vương miện gai bạc, long vũ đen mềm, và đôi bốt da cao cổ cực ấn tượng phù hợp chụp ảnh sự kiện.', 'available', 150000, 210000, 480000, 1, 3, 1.5, 1.9, ARRAY['https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop&q=80'], ARRAY['MỚI', 'Nữ', 'Size S-M']),
('88888888-8888-8888-8888-888888888888', 'Zero Two - Darling (Bộ đồ Hiro-Squad + Sừng Cứng)', 'Darling in the FranXX', 'Zero Two', 'Manmei', 'Bộ đồng phục phi công squad 13 màu đỏ trắng, sừng đỏ chụp đầu nhẹ nhàng, wig hồng dài lưng cực nổi bật tại mọi sự kiện cosplay.', 'available', 145000, 210000, 430000, 1, 3, 1.5, 1.7, ARRAY['https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=800&auto=format&fit=crop&q=80'], ARRAY['Biểu tượng', 'Nữ', 'Size M'])
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  series = EXCLUDED.series,
  character = EXCLUDED.character,
  brand = EXCLUDED.brand,
  description = EXCLUDED.description,
  rent_price_per_day = EXCLUDED.rent_price_per_day,
  rent_price_fes = EXCLUDED.rent_price_fes,
  deposit_price = EXCLUDED.deposit_price,
  buffer_days = EXCLUDED.buffer_days;

INSERT INTO public.bookings (
  id, user_id, guest_name, guest_phone, costume_id, start_date, end_date,
  status, rental_type, total_rent_fee, deposit_fee, shipping_fee, late_fee, total_amount,
  payment_status, shipping_method, shipping_address, carrier_name, tracking_number, tracking_url, created_at
) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000002', NULL, NULL, '11111111-1111-1111-1111-111111111111', CURRENT_DATE + 5, CURRENT_DATE + 7, 'confirmed', 'fes', 250000, 600000, 40000, 0, 890000, 'deposit_paid', 'third_party_courier', '123 Nguyễn Thị Minh Khai, Quận 3, TP. HCM', 'Giao Hàng Nhanh (GHN)', 'GHN88291024VN', 'https://donhang.ghn.vn/?order_code=GHN88291024VN', NOW() - INTERVAL '1 day'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000002', NULL, NULL, '22222222-2222-2222-2222-222222222222', CURRENT_DATE - 10, CURRENT_DATE - 8, 'returned', 'fes', 200000, 450000, 35000, 0, 685000, 'fully_paid', 'third_party_courier', '123 Nguyễn Thị Minh Khai, Quận 3, TP. HCM', 'Viettel Post', 'VTP192837465', 'https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?order_number=VTP192837465', NOW() - INTERVAL '12 days'),
('99999999-9999-9999-9999-999999999999', NULL, 'Lê Thảo Vy (Khách vãng lai)', '0933112233', '44444444-4444-4444-4444-444444444444', CURRENT_DATE + 12, CURRENT_DATE + 14, 'pending', 'test', 120000, 350000, 0, 0, 470000, 'unpaid', 'self_pickup', NULL, NULL, NULL, NULL, NOW() - INTERVAL '3 hours')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.reviews (id, costume_id, user_id, booking_id, rating, comment, rental_type, created_at)
VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc', '22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 5, 'Bộ Frieren form dáng siêu chuẩn, chất vải dày dặn mịn màng. Gậy phép và tai elf kèm theo chụp lên hình cực kỳ lung linh!', 'fes', NOW() - INTERVAL '5 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.conversations (id, user_id, status, last_message_at, last_message_preview, user_unread_count, admin_unread_count, created_at)
VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd', '00000000-0000-0000-0000-000000000002', 'active', NOW() - INTERVAL '1 hour', 'Dạ chào bạn, set Raiden Shogun bên mình full set gồm cả tất chân và phụ kiện giáp nhé!', 0, 0, NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.chat_messages (id, conversation_id, sender_id, sender_role, content, is_read, created_at)
VALUES
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '00000000-0000-0000-0000-000000000002', 'user', 'Chào shop, bộ Raiden Shogun có kèm sẵn bốt và tất không ạ?', true, NOW() - INTERVAL '2 hours'),
('ffffffff-ffff-ffff-ffff-ffffffffffff', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '00000000-0000-0000-0000-000000000001', 'admin', 'Dạ chào bạn, set Raiden Shogun bên mình full set gồm cả tất chân và phụ kiện giáp nhé! Riêng bốt bạn có thể ghi chú size giày để shop chuẩn bị vừa chân bạn nhất nha.', true, NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.notifications (id, user_id, booking_id, title, message, type, link, is_read, created_at)
VALUES ('70000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '📦 Đơn hàng đã được xác nhận', 'Đơn thuê Raiden Shogun của bạn đã được xác nhận. Shop đang chuẩn bị trang phục.', 'delivery', '/profile/bookings', false, NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;
