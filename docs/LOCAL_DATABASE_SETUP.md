# HƯỚNG DẪN KHỞI TẠO DATABASE MỚI ĐỂ CHẠY TEST LOCAL
**CosRent — Cosplay Costume Rental Web Application**

Tài liệu này hướng dẫn cách chạy migration toàn diện cho một database PostgreSQL / Supabase mới để phục vụ quá trình test local, kiểm thử tính năng và phát triển ứng dụng.

---

## 1. File Migration Toàn Diện (All-In-One)

Toàn bộ cấu trúc cơ sở dữ liệu mới nhất đã được gom thành một file duy nhất:
👉 **[`supabase/full_schema_local_test.sql`](file:///d:/Work/Cos-app/supabase/full_schema_local_test.sql)**

### File này bao gồm:
1. **Extensions**: `uuid-ossp`, `pgcrypto`.
2. **Enums**: `kyc_status`, `costume_status`, `booking_status`, `payment_status`, `shipping_method`, `cancelled_by`, `refund_status`.
3. **8 Bảng dữ liệu chuẩn**:
   - `profiles`: Hồ sơ người dùng liên kết với Supabase Auth, hỗ trợ avatar, CCCD, KYC, role Admin.
   - `costumes`: Danh mục trang phục với 2 mức giá (Test & Fes), hãng sản xuất (`brand`), số lượng, ngày đệm (`buffer_days = 3`), tags, hình ảnh.
   - `bookings`: Quản lý đơn thuê, hỗ trợ cả user đã đăng nhập & khách vãng lai (Guest Booking), loại thuê (`test`/`fes`), mã vận đơn hãng chuyển phát bên thứ 3, bằng chứng nhận hàng (`received_images`), lưu kho (`is_archived`).
   - `profile_change_requests`: Đổi thông tin tài khoản tự phục vụ có Admin phê duyệt.
   - `notifications`: Hệ thống thông báo In-App thời gian thực.
   - `reviews`: Đánh giá, sao rating và phản hồi từ khách thuê đã hoàn tất đơn.
   - `conversations`: Quản lý các phiên trò chuyện khách hàng - shop.
   - `chat_messages`: Tin nhắn realtime, hỗ trợ trả lời quote, đính kèm ngữ cảnh sản phẩm/đơn hàng, gửi hình ảnh.
4. **4 Storage Buckets & Policies**:
   - `costumes`: Lưu ảnh trang phục (Public read, Admin upload/quản lý).
   - `avatars`: Lưu ảnh đại diện người dùng (Public read, Authenticated upload).
   - `booking-proofs`: Lưu ảnh chụp lúc unbox nhận hàng (Public read, Upload công khai).
   - `chat-attachments`: Lưu ảnh gửi trong khung chat (Public read, Authenticated upload).
5. **Functions & Triggers**:
   - `is_current_user_admin()`: Kiểm tra quyền Admin bảo mật, chống lặp đệ quy RLS.
   - `handle_new_user()`: Tự động khởi tạo profile khi user đăng ký mới.
   - `handle_new_chat_message()`: Tự động cập nhật thời gian, trích xuất tin nhắn và gửi thông báo in-app.
   - `check_booking_availability()`: Thuật toán kiểm tra lịch trống nguyên tử (có buffer days và khóa hàng).
   - `update_overdue_bookings()`: Tự động tính phí phạt trễ hạn khi quá ngày trả đồ.
6. **Supabase Realtime**:
   - Kích hoạt publication cho `chat_messages`, `conversations`, `notifications`.
7. **Seed Data Test Sẵn Có**:
   - 3 tài khoản mẫu đã hash mật khẩu tương thích 100% với Supabase GoTrue Auth (không lỗi token NULL).
   - 8 bộ trang phục cao cấp phong phú nhiều bộ anime/game thịnh hành.
   - Đơn hàng mẫu (đang xác nhận & đã hoàn tất).
   - Đánh giá mẫu, phiên trò chuyện mẫu và thông báo mẫu.

---

## 2. Các Cách Áp Dụng Migration Vào Database Mới

### Cách 1: Sử dụng Supabase Dashboard / Studio (Đơn giản & Nhanh nhất)
1. Mở **Supabase Studio**:
   - Nếu dùng Supabase Cloud: truy cập `https://supabase.com/dashboard/project/<PROJECT_ID>/sql`
   - Nếu dùng Supabase Local (Docker): truy cập `http://localhost:54323` (mục SQL Editor).
2. Mở file [`supabase/full_schema_local_test.sql`](file:///d:/Work/Cos-app/supabase/full_schema_local_test.sql) trong IDE, sao chép toàn bộ nội dung (`Ctrl + A`, `Ctrl + C`).
3. Dán vào khung soạn thảo SQL Editor trên trình duyệt.
4. Bấm nút **RUN** (hoặc `Ctrl + Enter`).
5. Kết quả báo **Success** trong vài giây. Toàn bộ bảng, hàm, trigger, bucket và dữ liệu mẫu đã sẵn sàng!

---

### Cách 2: Sử dụng dòng lệnh `psql` (Dành cho PostgreSQL Docker / VPS)
Chạy lệnh sau trong PowerShell hoặc Terminal:
```bash
# Thay thế thông số kết nối của database mới của bạn
psql -h localhost -p 54322 -U postgres -d postgres -f supabase/full_schema_local_test.sql
```

---

### Cách 3: Sử dụng Supabase CLI
Nếu bạn đang sử dụng Supabase CLI cho local development:
```bash
# Khởi động hoặc reset database local
npx supabase start
# Hoặc nếu muốn reset sạch database
npx supabase db reset
```
*(Các file migration trong thư mục `supabase/migrations/` từ `001` đến `016` cũng đã được tối ưu và sửa lỗi token GoTrue để chạy tuần tự mượt mà)*.

---

## 3. Danh Sách Tài Khoản Mẫu Để Test Local

Tất cả tài khoản mẫu đều dùng chung mật khẩu: **`123456`**

| Vai trò | Email | Mật khẩu | Trạng thái KYC | Mục đích kiểm thử |
| :--- | :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@cosrent.vn` | `123456` | Đã xác minh | Đăng nhập vào `/dashboard`, duyệt đơn hàng, duyệt KYC, duyệt đổi thông tin, chat với khách hàng tại Admin Chat Studio, cập nhật mã vận đơn. |
| **Khách hàng 1 (Đã KYC)** | `user1@cosrent.vn` | `123456` | Đã xác minh (`verified`) | Test đặt thuê ngay không cần cọc thêm, test chat nổi với Admin, xem lịch sử đơn hàng tại `/profile/bookings`, test gửi đánh giá trang phục. |
| **Khách hàng 2 (Chờ duyệt KYC)** | `user2@cosrent.vn` | `123456` | Chờ duyệt (`pending`) | Test quy trình Admin duyệt/từ chối KYC trong trang Admin Dashboard. |
| **Khách vãng lai (Guest)** | *Không cần đăng nhập* | *Không cần* | *Không áp dụng* | Test luồng đặt trang phục nhanh tại trang thanh toán bằng cách nhập họ tên, SĐT, địa chỉ nhận hàng. |

---

## 4. Cấu Hình File Môi Trường `.env.local`

Sau khi tạo database mới, cập nhật các biến môi trường trong file `.env.local` ở thư mục gốc:

```env
# Supabase Local hoặc Supabase Project mới của bạn
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi... (lấy từ Supabase Studio / Settings > API)
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=eyJhbGciOi...

# Khóa Service Role (Dùng cho webhook thanh toán & admin server actions)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...

# VNPay Sandbox Test
VNPAY_TMN_CODE=TEST_CODE
VNPAY_HASH_SECRET=TEST_HASH_SECRET
VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 5. Kiểm Thử Các Tính Năng Sau Khi Khởi Tạo

1. **Khởi động ứng dụng**:
   ```bash
   npm run dev
   ```
2. **Kiểm tra Trang chủ (`http://localhost:3000`)**:
   - 8 bộ trang phục mẫu hiển thị đầy đủ hình ảnh, giá thuê Test và Fes, hãng sản xuất.
   - Thử bộ lọc series và thanh tìm kiếm.
3. **Kiểm tra Lịch trống & Buffer Days (`/products/[id]`)**:
   - Bộ *Raiden Shogun* đã có đơn thuê mẫu vào ngày tới, kiểm tra Schedule View xem các ô ngày bị khóa cùng ngày đệm buffer 3 ngày.
4. **Kiểm tra Chat Thời Gian Thực**:
   - Bấm vào bong bóng chat Claymorphism ở góc dưới bên phải màn hình.
   - Đăng nhập `user1@cosrent.vn` / `123456` và gửi tin nhắn đính kèm ảnh hoặc quote tin nhắn.
   - Đăng nhập `admin@cosrent.vn` trên tab trình duyệt ẩn danh vào `/dashboard` > Admin Chat Studio để phản hồi thời gian thực.
5. **Kiểm tra Tra cứu vận đơn & Bằng chứng nhận hàng (`/tracking`)**:
   - Tra cứu mã đơn hàng mẫu `GHN88291024VN` để xem tiến trình giao hàng và nút upload ảnh unbox.
