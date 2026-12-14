-- ==============================================================================
-- MIGRATION 003: FUNCTIONS & TRIGGERS
-- Admin helper, Auth profile sync, Profile privilege guard, Chat trigger,
-- Atomic 2-way buffer availability check, Rental-type-aware overdue calculation
-- ==============================================================================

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
