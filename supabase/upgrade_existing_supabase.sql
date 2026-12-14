-- ==============================================================================
-- COSRENT SUPABASE IN-PLACE UPGRADE SCRIPT (ZERO DATA LOSS / IDEMPOTENT)
-- Dán trực tiếp toàn bộ file này vào: Supabase Dashboard -> SQL Editor -> Run
-- Mục đích: Đồng bộ database Supabase đang chạy với migrations 001–005 mới nhất:
--   1. Bổ sung cột/bảng/ràng buộc còn thiếu & chuẩn hóa FK/CHECK (không mất dữ liệu)
--   2. Xóa các index trùng lặp cũ & tạo bộ index hiệu năng sạch (kèm partial index)
--   3. Cập nhật Functions & Triggers bảo mật + check lịch 2 chiều + tính phí trễ hạn test/fes
--   4. Dọn policy RLS cũ trùng lặp & chuẩn hóa RLS dùng (SELECT auth.uid())
--   5. Đồng bộ Storage Buckets, Storage Policies, Realtime Publication & reload schema cache
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- SECTION 1: EXTENSIONS, ENUMS, COLUMNS & CONSTRAINTS ALIGNMENT
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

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

-- Đảm bảo đủ giá trị enum nếu DB được tạo từ bản rất cũ
ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'shipping';
ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'overdue';

-- Tạo các bảng bổ trợ nếu project Supabase từng bỏ sót migration cũ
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

-- Bổ sung cột còn thiếu trên các bảng hiện có
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

ALTER TABLE public.costumes
  ADD COLUMN IF NOT EXISTS brand TEXT,
  ADD COLUMN IF NOT EXISTS rent_price_fes NUMERIC(12, 0) NOT NULL DEFAULT 210000;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS guest_name TEXT,
  ADD COLUMN IF NOT EXISTS guest_phone TEXT,
  ADD COLUMN IF NOT EXISTS rental_type TEXT NOT NULL DEFAULT 'fes',
  ADD COLUMN IF NOT EXISTS carrier_name TEXT,
  ADD COLUMN IF NOT EXISTS tracking_number TEXT,
  ADD COLUMN IF NOT EXISTS tracking_url TEXT,
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_images TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS received_note TEXT,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

-- Cho phép đặt đơn không cần đăng nhập (guest bookings)
ALTER TABLE public.bookings
  ALTER COLUMN user_id DROP NOT NULL;

-- Chuẩn hóa buffer_days tối thiểu 3 ngày để kịp giặt/sấy/kiểm đồ
ALTER TABLE public.costumes
  ALTER COLUMN buffer_days SET DEFAULT 3;

UPDATE public.costumes
SET buffer_days = 3
WHERE buffer_days < 3;

-- Sửa ràng buộc ngày thuê: cho phép thuê trong ngày (end_date >= start_date)
ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS end_after_start;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'end_on_or_after_start'
      AND conrelid = 'public.bookings'::regclass
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT end_on_or_after_start CHECK (end_date >= start_date) NOT VALID;
  END IF;

  BEGIN
    ALTER TABLE public.bookings VALIDATE CONSTRAINT end_on_or_after_start;
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Skipped VALIDATE CONSTRAINT end_on_or_after_start due to legacy rows';
  END;
END $$;

-- Đảm bảo đơn thuê phải thuộc về user hoặc có đầy đủ thông tin khách vãng lai
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_customer_identity'
      AND conrelid = 'public.bookings'::regclass
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT booking_customer_identity CHECK (
        user_id IS NOT NULL OR (guest_name IS NOT NULL AND guest_phone IS NOT NULL)
      ) NOT VALID;
  END IF;

  BEGIN
    ALTER TABLE public.bookings VALIDATE CONSTRAINT booking_customer_identity;
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Skipped VALIDATE CONSTRAINT booking_customer_identity due to legacy rows';
  END;
END $$;

-- Đảm bảo rental_type hợp lệ trên bookings
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookings_rental_type_check'
      AND conrelid = 'public.bookings'::regclass
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_rental_type_check CHECK (rental_type IN ('test', 'fes')) NOT VALID;
  END IF;

  BEGIN
    ALTER TABLE public.bookings VALIDATE CONSTRAINT bookings_rental_type_check;
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Skipped VALIDATE CONSTRAINT bookings_rental_type_check due to legacy rows';
  END;
END $$;

-- Dọn FK trùng trên profile_change_requests (chỉ giữ 1 FK tới public.profiles để PostgREST join chính xác)
ALTER TABLE public.profile_change_requests
  DROP CONSTRAINT IF EXISTS profile_change_requests_user_id_fkey;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profile_change_requests_profiles_fk'
      AND conrelid = 'public.profile_change_requests'::regclass
  ) THEN
    ALTER TABLE public.profile_change_requests
      ADD CONSTRAINT profile_change_requests_profiles_fk
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE NOT VALID;
  END IF;

  BEGIN
    ALTER TABLE public.profile_change_requests VALIDATE CONSTRAINT profile_change_requests_profiles_fk;
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'Skipped VALIDATE CONSTRAINT profile_change_requests_profiles_fk due to orphan rows';
  END;
END $$;

-- Đảm bảo notifications.type cho phép giá trị 'chat'
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT conname INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.notifications'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%delivery%'
    AND pg_get_constraintdef(oid) NOT LIKE '%chat%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.notifications DROP CONSTRAINT %I', v_conname);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.notifications'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%chat%'
  ) THEN
    ALTER TABLE public.notifications
      ADD CONSTRAINT notifications_type_check
      CHECK (type IN ('delivery', 'booking_status', 'general', 'chat')) NOT VALID;
  END IF;

  BEGIN
    ALTER TABLE public.notifications VALIDATE CONSTRAINT notifications_type_check;
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Skipped VALIDATE CONSTRAINT notifications_type_check due to legacy rows';
  END;
END $$;


-- ------------------------------------------------------------------------------
-- SECTION 2: DROP REDUNDANT LEGACY INDEXES & CREATE CLEAN INDEXES
-- ------------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_bookings_overlap;
DROP INDEX IF EXISTS public.idx_bookings_user_id;
DROP INDEX IF EXISTS public.idx_notifications_user_id;
DROP INDEX IF EXISTS public.idx_notifications_is_read;
DROP INDEX IF EXISTS public.idx_reviews_costume_id;
DROP INDEX IF EXISTS public.idx_conversations_user_id;
DROP INDEX IF EXISTS public.idx_chat_messages_reply_to;

CREATE INDEX IF NOT EXISTS idx_costumes_series
  ON public.costumes (series);

CREATE INDEX IF NOT EXISTS idx_costumes_status
  ON public.costumes (status);

CREATE INDEX IF NOT EXISTS idx_bookings_costume_schedule
  ON public.bookings (costume_id, start_date, end_date, status);

CREATE INDEX IF NOT EXISTS idx_bookings_user_created
  ON public.bookings (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_status
  ON public.bookings (status);

CREATE INDEX IF NOT EXISTS idx_bookings_is_archived
  ON public.bookings (is_archived, status);

CREATE INDEX IF NOT EXISTS idx_profile_change_requests_user_id
  ON public.profile_change_requests (user_id);

CREATE INDEX IF NOT EXISTS idx_profile_change_requests_status
  ON public.profile_change_requests (status);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read)
  WHERE is_read = FALSE;

CREATE INDEX IF NOT EXISTS idx_reviews_costume_created
  ON public.reviews (costume_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_user_id
  ON public.reviews (user_id);

CREATE INDEX IF NOT EXISTS idx_conversations_user_status
  ON public.conversations (user_id, status);

CREATE INDEX IF NOT EXISTS idx_conversations_last_message_at
  ON public.conversations (last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created
  ON public.chat_messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_chat_messages_reply_to
  ON public.chat_messages (reply_to_id)
  WHERE reply_to_id IS NOT NULL;


-- ------------------------------------------------------------------------------
-- SECTION 3: FUNCTIONS & TRIGGERS (SECURITY + ATOMIC SCHEDULE + OVERDUE FEE)
-- ------------------------------------------------------------------------------

-- 1. Admin Helper Function (prevents RLS recursion)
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

-- 2. Auto-create/sync Profile on auth.users signup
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
    id,
    full_name,
    phone,
    default_address,
    is_admin,
    kyc_status
  )
  VALUES (
    NEW.id,
    v_full_name,
    v_phone,
    v_default_address,
    v_is_admin,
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

-- 3. Protect privileged profile fields (is_admin, verified/rejected kyc_status) from non-admin users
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

-- 4. Handle new chat message (Update conversation counters + notify customer on admin reply)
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
        user_id,
        title,
        message,
        type,
        link,
        is_read,
        created_at
      ) VALUES (
        v_user_id,
        '🌸 Tin nhắn mới từ Shop CosRent',
        v_preview,
        'chat',
        '#chat',
        FALSE,
        NOW()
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

-- 5. Atomic Booking Availability Check (Matches src/lib/utils/booking-logic.ts 2-way buffer rule)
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

  -- Direct date overlap check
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

  -- Quantity = 1: check previous booking buffer (end_date within buffer_days before p_start_date)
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

  -- Quantity = 1: check next booking buffer (start_date within buffer_days after p_end_date)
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

-- 6. Auto-update overdue bookings & late fees (respects rental_type 'test' vs 'fes')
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


-- ------------------------------------------------------------------------------
-- SECTION 4: ROW LEVEL SECURITY (RLS) POLICIES (DROP LEGACY + CREATE CLEAN)
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.costumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- 4.1 PROFILES RLS
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins have full profile access" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;

CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_admin_all"
  ON public.profiles FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 4.2 COSTUMES RLS
DROP POLICY IF EXISTS "Anyone can view available costumes" ON public.costumes;
DROP POLICY IF EXISTS "Only admins can manage costumes" ON public.costumes;
DROP POLICY IF EXISTS "costumes_select_available" ON public.costumes;
DROP POLICY IF EXISTS "costumes_admin_all" ON public.costumes;

CREATE POLICY "costumes_select_available"
  ON public.costumes FOR SELECT
  TO public
  USING (status != 'hidden');

CREATE POLICY "costumes_admin_all"
  ON public.costumes FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 4.3 BOOKINGS RLS
DROP POLICY IF EXISTS "Users can view own bookings" ON public.bookings;
DROP POLICY IF EXISTS "Users can insert own bookings" ON public.bookings;
DROP POLICY IF EXISTS "Users can cancel own pending bookings" ON public.bookings;
DROP POLICY IF EXISTS "Admins have full booking access" ON public.bookings;
DROP POLICY IF EXISTS "bookings_select_own" ON public.bookings;
DROP POLICY IF EXISTS "bookings_select_public_schedule" ON public.bookings;
DROP POLICY IF EXISTS "bookings_insert_own" ON public.bookings;
DROP POLICY IF EXISTS "bookings_insert_all" ON public.bookings;
DROP POLICY IF EXISTS "bookings_update_own_pending" ON public.bookings;
DROP POLICY IF EXISTS "bookings_update_own" ON public.bookings;
DROP POLICY IF EXISTS "bookings_admin_all" ON public.bookings;

CREATE POLICY "bookings_select_own"
  ON public.bookings FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "bookings_select_public_schedule"
  ON public.bookings FOR SELECT
  TO public
  USING (
    status IN ('confirmed', 'shipping', 'renting', 'overdue', 'returned', 'inspecting')
  );

CREATE POLICY "bookings_insert_all"
  ON public.bookings FOR INSERT
  TO public
  WITH CHECK (
    (auth.role() = 'authenticated' AND (SELECT auth.uid()) = user_id)
    OR
    (user_id IS NULL AND guest_name IS NOT NULL AND guest_phone IS NOT NULL)
  );

CREATE POLICY "bookings_update_own"
  ON public.bookings FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id AND status IN ('pending', 'shipping'))
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "bookings_admin_all"
  ON public.bookings FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 4.4 PROFILE_CHANGE_REQUESTS RLS
DROP POLICY IF EXISTS "Users can view own change requests" ON public.profile_change_requests;
DROP POLICY IF EXISTS "Users can create change requests" ON public.profile_change_requests;
DROP POLICY IF EXISTS "Admins have full access to change requests" ON public.profile_change_requests;
DROP POLICY IF EXISTS "profile_requests_select_own" ON public.profile_change_requests;
DROP POLICY IF EXISTS "profile_requests_insert_own" ON public.profile_change_requests;
DROP POLICY IF EXISTS "profile_requests_admin_all" ON public.profile_change_requests;

CREATE POLICY "profile_requests_select_own"
  ON public.profile_change_requests FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "profile_requests_insert_own"
  ON public.profile_change_requests FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "profile_requests_admin_all"
  ON public.profile_change_requests FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 4.5 NOTIFICATIONS RLS
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_admin_all" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_all" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_own_or_admin" ON public.notifications;

CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "notifications_insert_own_or_admin"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_current_user_admin());

CREATE POLICY "notifications_admin_all"
  ON public.notifications FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 4.6 REVIEWS RLS
DROP POLICY IF EXISTS "reviews_select_all" ON public.reviews;
DROP POLICY IF EXISTS "reviews_insert_verified_renter" ON public.reviews;
DROP POLICY IF EXISTS "reviews_delete_own_or_admin" ON public.reviews;

CREATE POLICY "reviews_select_all"
  ON public.reviews FOR SELECT
  TO public
  USING (true);

CREATE POLICY "reviews_insert_verified_renter"
  ON public.reviews FOR INSERT
  TO authenticated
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
  ON public.reviews FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR public.is_current_user_admin()
  );

-- 4.7 CONVERSATIONS RLS
DROP POLICY IF EXISTS "conversations_user_select" ON public.conversations;
DROP POLICY IF EXISTS "conversations_user_insert" ON public.conversations;
DROP POLICY IF EXISTS "conversations_user_update" ON public.conversations;
DROP POLICY IF EXISTS "conversations_admin_all" ON public.conversations;

CREATE POLICY "conversations_user_select"
  ON public.conversations FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_user_insert"
  ON public.conversations FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_user_update"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_admin_all"
  ON public.conversations FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 4.8 CHAT_MESSAGES RLS
DROP POLICY IF EXISTS "chat_messages_user_select" ON public.chat_messages;
DROP POLICY IF EXISTS "chat_messages_user_insert" ON public.chat_messages;
DROP POLICY IF EXISTS "chat_messages_admin_all" ON public.chat_messages;

CREATE POLICY "chat_messages_user_select"
  ON public.chat_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "chat_messages_user_insert"
  ON public.chat_messages FOR INSERT
  TO authenticated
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
  ON public.chat_messages FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());


-- ------------------------------------------------------------------------------
-- SECTION 5: STORAGE BUCKETS, POLICIES, REALTIME & SCHEMA CACHE RELOAD
-- ------------------------------------------------------------------------------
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

-- Costumes storage policies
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

-- Avatars storage policies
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

-- Booking proofs storage policies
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

-- Chat attachments storage policies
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

-- KYC documents private storage policies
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

-- Realtime publication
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

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
