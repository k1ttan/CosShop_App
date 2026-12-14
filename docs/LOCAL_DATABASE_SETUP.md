# HƯỚNG DẪN CẤU HÌNH & NÂNG CẤP DATABASE SUPABASE
**CosRent — Cosplay Costume Rental Web Application**

Tài liệu này hướng dẫn 2 kịch bản làm việc với PostgreSQL trên **Supabase** (Cloud hoặc Supabase Local CLI):
- **Trường hợp 1 (Khuyên dùng cho DB đã có sẵn):** Nâng cấp schema, index, trigger, RPC & RLS mới nhất **không mất dữ liệu** bằng [`supabase/upgrade_existing_supabase.sql`](file:///d:/Work/Cos-app/supabase/upgrade_existing_supabase.sql).
- **Trường hợp 2 (Khởi tạo mới hoàn toàn):** Chạy tuần tự 5 migration chuẩn hóa trong `supabase/migrations/` + `supabase/seed.sql` (hoặc chạy 1 lần file gộp `supabase/full_schema_local_test.sql`).

---

## 1. Nâng cấp Database Supabase Đang Chạy (Không Mất Dữ Liệu)

Mở **Supabase Dashboard → SQL Editor → New query**, dán toàn bộ nội dung file [`supabase/upgrade_existing_supabase.sql`](file:///d:/Work/Cos-app/supabase/upgrade_existing_supabase.sql) và bấm **Run**:
1. Bổ sung các enum/cột/bảng còn thiếu (`brand`, `rent_price_fes`, `guest_name`, `guest_phone`, `rental_type`, `tracking_*`, `received_*`, `is_archived`, `reviews`, `conversations`, `chat_messages`, `notifications`, `profile_change_requests`), chuẩn hóa `buffer_days >= 3` và ràng buộc `end_date >= start_date`.
2. Dọn các FK/index/policy RLS cũ trùng lặp để tối ưu hiệu năng truy vấn (`idx_notifications_user_unread`, `idx_chat_messages_reply_to`, `(SELECT auth.uid())`).
3. Cập nhật `check_booking_availability` (buffer 2 chiều + khóa `FOR SHARE`), `update_overdue_bookings` (phân biệt gói `test`/`fes`), trigger bảo vệ `protect_profile_privileged_fields` và `handle_new_chat_message`.
4. Đồng bộ Storage Buckets, Storage Policies, Realtime Publication và thực thi `NOTIFY pgrst, 'reload schema'`.

---

## 2. Khởi Tạo Mới Từ Đầu (Supabase Project Mới / Local CLI)

### 2.1. Các file SQL chuẩn hóa
- **Chạy tuần tự từng bước (`supabase/migrations/`):**
  1. [`001_core_schema.sql`](file:///d:/Work/Cos-app/supabase/migrations/001_core_schema.sql) — Extensions, 7 Enums, `profiles`, `costumes`, `bookings` và indexes.
  2. [`002_community_and_workflow.sql`](file:///d:/Work/Cos-app/supabase/migrations/002_community_and_workflow.sql) — `profile_change_requests`, `notifications`, `reviews`, `conversations`, `chat_messages`.
  3. [`003_functions_and_triggers.sql`](file:///d:/Work/Cos-app/supabase/migrations/003_functions_and_triggers.sql) — `is_current_user_admin`, `handle_new_user`, `protect_profile_privileged_fields`, `handle_new_chat_message`, `check_booking_availability`, `update_overdue_bookings`.
  4. [`004_rls_policies.sql`](file:///d:/Work/Cos-app/supabase/migrations/004_rls_policies.sql) — Row Level Security toàn bộ 8 bảng.
  5. [`005_storage_and_realtime.sql`](file:///d:/Work/Cos-app/supabase/migrations/005_storage_and_realtime.sql) — 5 Storage Buckets (`costumes`, `avatars`, `booking-proofs`, `chat-attachments`, `kyc-documents` private) và Realtime publication.
  6. [`supabase/seed.sql`](file:///d:/Work/Cos-app/supabase/seed.sql) — Dữ liệu mẫu kiểm thử.
- **Hoặc chạy gộp 1 lần:** [`supabase/full_schema_local_test.sql`](file:///d:/Work/Cos-app/supabase/full_schema_local_test.sql) (bao gồm `001`–`005` + `seed.sql`).

### 2.2. Biến môi trường `.env.local` (Supabase)
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

VNPAY_TMN_CODE=TEST_CODE
VNPAY_HASH_SECRET=TEST_HASH_SECRET
VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 3. Tài Khoản Mẫu Kiểm Thử (Sau Khi Chạy `seed.sql`)

Tất cả tài khoản mẫu dùng chung mật khẩu: **`123456`**

| Vai trò | Email | Mật khẩu | Trạng thái KYC | Mục đích kiểm thử |
| :--- | :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@cosrent.vn` | `123456` | `verified` | Đăng nhập `/dashboard`, duyệt đơn hàng, duyệt KYC, duyệt đổi hồ sơ, Chat Studio, cập nhật mã vận đơn. |
| **Khách hàng 1 (Đã KYC)** | `user1@cosrent.vn` | `123456` | `verified` | Đặt thuê ngay, chat nổi với Admin, xem `/profile/bookings`, gửi đánh giá trang phục. |
| **Khách hàng 2 (Chờ KYC)** | `user2@cosrent.vn` | `123456` | `pending` | Test quy trình Admin duyệt/từ chối KYC & duyệt thay đổi hồ sơ. |
| **Khách vãng lai (Guest)** | *Không cần đăng nhập* | *Không cần* | *Không áp dụng* | Test đặt nhanh tại giỏ hàng/checkout và tra cứu đơn tại `/tracking`. |
