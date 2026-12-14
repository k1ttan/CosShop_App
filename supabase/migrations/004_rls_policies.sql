-- ==============================================================================
-- MIGRATION 004: ROW LEVEL SECURITY (RLS) POLICIES
-- Unified admin checks via public.is_current_user_admin() & cached (SELECT auth.uid())
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.costumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- 1. PROFILES RLS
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

-- 2. COSTUMES RLS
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

-- 3. BOOKINGS RLS
DROP POLICY IF EXISTS "bookings_select_own" ON public.bookings;
DROP POLICY IF EXISTS "bookings_select_public_schedule" ON public.bookings;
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

-- Allow owners to cancel pending bookings or confirm delivery on shipping bookings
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

-- 4. PROFILE_CHANGE_REQUESTS RLS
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

-- 5. NOTIFICATIONS RLS (Tightened INSERT policy)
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

-- 6. REVIEWS RLS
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

-- 7. CONVERSATIONS RLS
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

-- 8. CHAT_MESSAGES RLS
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
