-- ==============================================================================
-- COSRENT — DEVELOPMENT / TEST SEED DATA (Supabase PostgreSQL)
-- Run AFTER migrations 001 through 005. Idempotent (safe to re-run).
-- ==============================================================================

-- 1. Fix any NULL GoTrue string tokens in auth.users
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

-- 2. Seed Sample Accounts (Password for all: 123456)
DO $$
DECLARE
  v_admin_id UUID := '00000000-0000-0000-0000-000000000001';
  v_user1_id UUID := '00000000-0000-0000-0000-000000000002';
  v_user2_id UUID := '00000000-0000-0000-0000-000000000003';
  v_encrypted_pw TEXT;
BEGIN
  v_encrypted_pw := crypt('123456', gen_salt('bf'));

  -- (A) ADMIN: admin@cosrent.vn / 123456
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

  INSERT INTO public.profiles (
    id, full_name, phone, default_address, is_admin, kyc_status
  ) VALUES (
    v_admin_id, 'Quản Trị Viên CosRent', '0909000001',
    '72 Lê Thánh Tôn, Bến Nghé, Quận 1, TP. HCM', TRUE, 'verified'::kyc_status
  ) ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    default_address = EXCLUDED.default_address,
    is_admin = TRUE,
    kyc_status = 'verified'::kyc_status;

  -- (B) USER 1 (Verified KYC): user1@cosrent.vn / 123456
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

  INSERT INTO public.profiles (
    id, full_name, phone, default_address, is_admin, kyc_status
  ) VALUES (
    v_user1_id, 'Nguyễn Hà My', '0918123456',
    '123 Nguyễn Thị Minh Khai, Quận 3, TP. HCM', FALSE, 'verified'::kyc_status
  ) ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    default_address = EXCLUDED.default_address,
    kyc_status = 'verified'::kyc_status;

  -- (C) USER 2 (Pending KYC): user2@cosrent.vn / 123456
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

  INSERT INTO public.profiles (
    id, full_name, phone, default_address, is_admin, kyc_status
  ) VALUES (
    v_user2_id, 'Trần Minh Quân', '0987654321',
    '456 Lê Văn Sỹ, Quận Tân Bình, TP. HCM', FALSE, 'pending'::kyc_status
  ) ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    default_address = EXCLUDED.default_address,
    kyc_status = 'pending'::kyc_status;

  -- Sync any remaining existing auth.users into profiles
  INSERT INTO public.profiles (id, full_name, is_admin, kyc_status)
  SELECT
    u.id,
    COALESCE(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
    COALESCE((u.raw_app_meta_data->>'is_admin')::boolean, (u.raw_user_meta_data->>'is_admin')::boolean, FALSE),
    CASE
      WHEN COALESCE((u.raw_app_meta_data->>'is_admin')::boolean, (u.raw_user_meta_data->>'is_admin')::boolean, FALSE)
      THEN 'verified'::kyc_status
      ELSE 'unsubmitted'::kyc_status
    END
  FROM auth.users u
  WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
  ON CONFLICT (id) DO NOTHING;
END $$;

-- 3. Seed 8 Costumes (Fixed UUIDs, idempotent)
INSERT INTO public.costumes (
  id, name, series, character, brand, description,
  status, rent_price_per_day, rent_price_fes, deposit_price,
  quantity, buffer_days, late_fee_multiplier,
  weight_kg, image_urls, tags
) VALUES
(
  '11111111-1111-1111-1111-111111111111',
  'Raiden Shogun - Lôi Thần Ei (Full Set + Vũ Khí Trấn)',
  'Genshin Impact',
  'Raiden Shogun',
  'Uwowo Studio',
  'Set trang phục cao cấp thiết kế gấm dệt chỉ vàng, bao gồm trang phục, giáp vai kim loại, wig tạo kiểu chuẩn anime và vũ khí Đoạn Thảo Trường Đao (Engulfing Lightning) phát sáng.',
  'available',
  180000, 250000, 600000,
  2, 3, 1.5, 2.2,
  ARRAY[
    'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['HOT', 'Best Seller', 'Full Set', 'Size M']
),
(
  '22222222-2222-2222-2222-222222222222',
  'Frieren - Pháp Sư Ngàn Tuổi (Áo Choàng + Gậy Phép Thuật)',
  'Sousou no Frieren',
  'Frieren',
  'DokiDoki Cosplay',
  'Trang phục pháp sư Frieren chất liệu dạ tuyết cao cấp, kèm tai elf silicon y tế, tóc giả hai chùm bạch kim mềm mượt và trượng phép thuật dài 1m4 tháo lắp tiện lợi.',
  'available',
  140000, 200000, 450000,
  1, 3, 1.5, 1.8,
  ARRAY[
    'https://images.unsplash.com/photo-1563089145-599997674d42?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['MỚI', 'Trending', 'Phổ biến', 'Size S-M']
),
(
  '33333333-3333-3333-3333-333333333333',
  'Acheron - Hoàng Tuyền (Váy Dạ Chiến + Trường Kiếm Thệ Ước)',
  'Honkai: Star Rail',
  'Acheron',
  'Manmei',
  'Set cosplay siêu phẩm Honkai Star Rail chi tiết thêu vi tính sắc sảo, tà áo bất đối xứng, găng tay da lộn, bốt cao cổ và thanh Nodachi dài 1m6 cực ngầu.',
  'available',
  200000, 280000, 700000,
  1, 3, 1.8, 2.8,
  ARRAY[
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['VIP', 'Cực phẩm', 'Size M-L']
),
(
  '44444444-4444-4444-4444-444444444444',
  'Kamado Nezuko - Quỷ Muội (Kimono Hồng + Ống Tre + Wig Siêu Dài)',
  'Kimetsu no Yaiba',
  'Nezuko Kamado',
  'Miaocos',
  'Kimono hồng họa tiết asanoha truyền thống, obi kẻ caro đen trắng, haori đen lót lụa, ống tre ngậm chất liệu resin an toàn và tóc giả ombre cam tự nhiên.',
  'available',
  120000, 170000, 350000,
  3, 3, 1.5, 1.5,
  ARRAY[
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['Dễ mặc', 'Fes Favorite', 'Free size']
),
(
  '55555555-5555-5555-5555-555555555555',
  'Hatsune Miku - Ca Sĩ Ảo Quốc Dân (Bản Original 16th Anniversary)',
  'Vocaloid',
  'Hatsune Miku',
  'Taobao Studio',
  'Set Miku bản kỷ niệm phối màu bạc kim loại hologram tương lai, cà vạt xanh ngọc, tay áo rời có led viền phát sáng, tóc giả twin-tail xanh ngọc dài 1m2.',
  'available',
  160000, 220000, 500000,
  2, 3, 1.5, 1.6,
  ARRAY[
    'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['Biểu diễn', 'Hologram', 'Size S']
),
(
  '66666666-6666-6666-6666-666666666666',
  'Gojo Satoru - Chú Thuật Sư Mạnh Nhất (Đồng Phục Cao Chuyên + Bịt Mắt)',
  'Jujutsu Kaisen',
  'Gojo Satoru',
  'Uwowo Studio',
  'Áo khoác form rộng cổ cao chuẩn dáng mẫu, quần âu ống suông, bịt mắt da mềm thoáng khí kèm kính đen mát, tóc giả bạc vuốt form tự nhiên.',
  'available',
  130000, 180000, 400000,
  2, 3, 1.5, 1.4,
  ARRAY[
    'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['Nam', 'Cool ngầu', 'Size L-XL']
),
(
  '77777777-7777-7777-7777-777777777777',
  'Yor Forger - Điệp Viên Sát Thủ (Váy Đỏ + Vương Miện Gai)',
  'Spy x Family',
  'Yor Forger',
  'DokiDoki Cosplay',
  'Bộ váy đỏ sang trọng phong cách ám sát viên, vương miện gai bạc, long vũ đen mềm, và đôi bốt da cao cổ cực ấn tượng phù hợp chụp ảnh sự kiện.',
  'available',
  150000, 210000, 480000,
  1, 3, 1.5, 1.9,
  ARRAY[
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['MỚI', 'Nữ', 'Size S-M']
),
(
  '88888888-8888-8888-8888-888888888888',
  'Zero Two - Darling (Bộ đồ Hiro-Squad + Sừng Cứng)',
  'Darling in the FranXX',
  'Zero Two',
  'Manmei',
  'Bộ đồng phục phi công squad 13 màu đỏ trắng, sừng đỏ chụp đầu nhẹ nhàng, wig hồng dài lưng cực nổi bật tại mọi sự kiện cosplay.',
  'available',
  145000, 210000, 430000,
  1, 3, 1.5, 1.7,
  ARRAY[
    'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=800&auto=format&fit=crop&q=80'
  ],
  ARRAY['Biểu tượng', 'Nữ', 'Size M']
)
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

-- 4. Seed Sample Bookings
INSERT INTO public.bookings (
  id, user_id, guest_name, guest_phone, costume_id, start_date, end_date,
  status, rental_type, total_rent_fee, deposit_fee, shipping_fee, late_fee, total_amount,
  payment_status, shipping_method, shipping_address, carrier_name, tracking_number, tracking_url,
  created_at
) VALUES
(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '00000000-0000-0000-0000-000000000002',
  NULL, NULL,
  '11111111-1111-1111-1111-111111111111',
  CURRENT_DATE + 5,
  CURRENT_DATE + 7,
  'confirmed',
  'fes',
  250000, 600000, 40000, 0, 890000,
  'deposit_paid',
  'third_party_courier',
  '123 Nguyễn Thị Minh Khai, Quận 3, TP. HCM',
  'Giao Hàng Nhanh (GHN)',
  'GHN88291024VN',
  'https://donhang.ghn.vn/?order_code=GHN88291024VN',
  NOW() - INTERVAL '1 day'
),
(
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  '00000000-0000-0000-0000-000000000002',
  NULL, NULL,
  '22222222-2222-2222-2222-222222222222',
  CURRENT_DATE - 10,
  CURRENT_DATE - 8,
  'returned',
  'fes',
  200000, 450000, 35000, 0, 685000,
  'fully_paid',
  'third_party_courier',
  '123 Nguyễn Thị Minh Khai, Quận 3, TP. HCM',
  'Viettel Post',
  'VTP192837465',
  'https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?order_number=VTP192837465',
  NOW() - INTERVAL '12 days'
),
(
  '99999999-9999-9999-9999-999999999999',
  NULL,
  'Lê Thảo Vy (Khách vãng lai)',
  '0933112233',
  '44444444-4444-4444-4444-444444444444',
  CURRENT_DATE + 12,
  CURRENT_DATE + 14,
  'pending',
  'test',
  120000, 350000, 0, 0, 470000,
  'unpaid',
  'self_pickup',
  NULL,
  NULL, NULL, NULL,
  NOW() - INTERVAL '3 hours'
)
ON CONFLICT (id) DO NOTHING;

-- 5. Seed Sample Review
INSERT INTO public.reviews (
  id, costume_id, user_id, booking_id, rating, comment, rental_type, created_at
) VALUES (
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  '22222222-2222-2222-2222-222222222222',
  '00000000-0000-0000-0000-000000000002',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  5,
  'Bộ Frieren form dáng siêu chuẩn, chất vải dày dặn mịn màng. Gậy phép và tai elf kèm theo chụp lên hình cực kỳ lung linh!',
  'fes',
  NOW() - INTERVAL '5 days'
)
ON CONFLICT (id) DO NOTHING;

-- 6. Seed Sample Conversation & Messages
INSERT INTO public.conversations (
  id, user_id, status, last_message_at, last_message_preview, user_unread_count, admin_unread_count, created_at
) VALUES (
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  '00000000-0000-0000-0000-000000000002',
  'active',
  NOW() - INTERVAL '1 hour',
  'Dạ chào bạn, set Raiden Shogun bên mình full set gồm cả tất chân và phụ kiện giáp nhé!',
  0,
  0,
  NOW() - INTERVAL '2 days'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.chat_messages (
  id, conversation_id, sender_id, sender_role, content, is_read, created_at
) VALUES
(
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  '00000000-0000-0000-0000-000000000002',
  'user',
  'Chào shop, bộ Raiden Shogun có kèm sẵn bốt và tất không ạ?',
  true,
  NOW() - INTERVAL '2 hours'
),
(
  'ffffffff-ffff-ffff-ffff-ffffffffffff',
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  '00000000-0000-0000-0000-000000000001',
  'admin',
  'Dạ chào bạn, set Raiden Shogun bên mình full set gồm cả tất chân và phụ kiện giáp nhé! Riêng bốt bạn có thể ghi chú size giày để shop chuẩn bị vừa chân bạn nhất nha.',
  true,
  NOW() - INTERVAL '1 hour'
)
ON CONFLICT (id) DO NOTHING;

-- 7. Seed Sample Notification
INSERT INTO public.notifications (
  id, user_id, booking_id, title, message, type, link, is_read, created_at
) VALUES (
  '70000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '📦 Đơn hàng đã được xác nhận',
  'Đơn thuê Raiden Shogun của bạn đã được xác nhận. Shop đang chuẩn bị trang phục.',
  'delivery',
  '/profile/bookings',
  false,
  NOW() - INTERVAL '1 day'
)
ON CONFLICT (id) DO NOTHING;
