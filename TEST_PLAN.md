# KẾ HOẠCH KIỂM THỬ TỰ ĐỘNG PRODUCTION — COSRENT
**URL Mục tiêu:** [https://cos-shop-app.vercel.app/](https://cos-shop-app.vercel.app/)  
**Kiến trúc:** Next.js 14.2 (App Router, Vercel Production) + Supabase (PostgreSQL, Auth SSR, Storage, Realtime, RLS)  
**Tài liệu quy chuẩn:** [`Claude.md`](file:///d:/Work/Cos-app/Claude.md) | **Script nâng cấp DB:** [`upgrade_existing_supabase.sql`](file:///d:/Work/Cos-app/supabase/upgrade_existing_supabase.sql)  
**Ngày thực thi:** 14/12/2026

---

## 1. MỤC TIÊU, PHẠM VI & QUY TẮC AN TOÀN PRODUCTION

### 1.1. Mục tiêu
1. Xác minh toàn bộ trang web [https://cos-shop-app.vercel.app/](https://cos-shop-app.vercel.app/) hoạt động ổn định, không lỗi SSR/HTTP 5xx, kết nối đúng với Supabase Production.
2. Kiểm chứng toàn diện giao diện mới **Anti-Glare Claymorphism**: bảng màu dịu mắt (`#e9ecf3` / `#f8f9fc`), nút chính/phụ tách biệt (`#db2777` / `#e2e8f0`) kèm hiệu ứng hover rõ ràng, bo góc gọn (`10px` cho nút/tin nhắn, `6px` cho khung ảnh), ảnh hiển thị trọn vẹn (`object-contain`), và font tiếng Việt `Be Vietnam Pro` không lỗi dấu.
3. Kiểm chứng bảo mật phân quyền (Middleware, Admin/Profile APIs, RLS, không rò rỉ CCCD/SĐT/email công khai, từ chối HMAC VNPay giả mạo) và logic nghiệp vụ cốt lõi (chống trùng lịch, buffer 3 ngày 2 chiều, tách tiền thuê + cọc, hoàn tiền hủy đơn, tính phí trễ hạn `test`/`fes`).

### 1.2. Chính sách phân tầng an toàn (Production Safety Policy)
- **Tier 1 (Read-Only / Non-Destructive):** Không ghi/sửa dữ liệu thật trên DB/Storage (`GET`, kiểm tra HTTP/CSS/DOM, gửi payload sai/không auth để kiểm chứng chặn lỗi).
- **Tier 2 (Stateful / Write E2E):** Kiểm thử với tài khoản thật (`user1@cosrent.vn`, `admin1@cosrent.vn`), RBAC, Supabase RLS, RPC `check_booking_availability` và dọn sạch trạng thái sau test.

---

## 2. BỘ KIỂM THỬ TỰ ĐỘNG ĐÃ TRIỂN KHAI

1. **Suite 1 — Core Business Logic Unit Tests (`npm run test:unit`):**
   - File: [`tests/unit/business-logic.test.ts`](file:///d:/Work/Cos-app/tests/unit/business-logic.test.ts) (`node --test`).
   - Kết quả: **8/8 PASS** (0 lỗi).
2. **Suite 2 — Production HTTP, API Contract, Security & Performance Suite (`npm run test:prod`):**
   - File: [`tests/prod/production-audit.test.mjs`](file:///d:/Work/Cos-app/tests/prod/production-audit.test.mjs) (`node --test` + `fetch`).
   - Kết quả: **13/13 PASS** (0 lỗi).
3. **Suite 3 — Headless Edge Browser UI & E2E (`npm run test:e2e:prod`):**
   - File: [`tests/e2e/production-ui.test.mjs`](file:///d:/Work/Cos-app/tests/e2e/production-ui.test.mjs) (`node --test` + `playwright-core`, `msedge` headless).
   - Kết quả: **6/6 nhóm PASS** (Tier 1 UI/Hover/Radii/Images/Dark/Mobile + Customer `user1@cosrent.vn` Tier 2 + Admin `admin@cosrent.vn` Tier 2 + Zero `pageerror`/`5xx`).

---

## 3. MA TRẬN TEST CASE CHI TIẾT & KẾT QUẢ THỰC THI (39 TEST CASES)

### Nhóm 1: Health, SSR & Routing (`TC-SMK-01` → `TC-SMK-07`)

| ID | Mức ưu tiên | Tier | Khu vực / Route | Các bước thực hiện | Kết quả mong đợi | Cách tự động hóa | Trạng thái |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| **TC-SMK-01** | **P0** | Tier 1 | `GET /api/health` | Gửi `GET https://cos-shop-app.vercel.app/api/health` | HTTP `200`, JSON `{ status: "ok", timestamp, uptime }` | `test:prod` | ✅ **PASS** |
| **TC-SMK-02** | **P0** | Tier 1 | `GET /` (Trang chủ) | Tải trang chủ, kiểm tra HTML SSR & danh sách trang phục từ Supabase | HTTP `200`, có dữ liệu trang phục, không lỗi `Server Error` | `test:prod` + `test:e2e:prod` | ✅ **PASS** |
| **TC-SMK-03** | **P0** | Tier 1 | `GET /products/[id]` | Lấy UUID trang phục thực từ SSR trang chủ, truy cập `/products/<id>` | HTTP `200`, render đủ tên, series, gói `Test nhà` & `Đi Fes`, không `#tags` thừa | `test:prod` + `test:e2e:prod` | ✅ **PASS** |
| **TC-SMK-04** | **P1** | Tier 1 | `GET /login`, `GET /register` | Truy cập trang đăng nhập & đăng ký | HTTP `200`, render form email/mật khẩu sạch | `test:prod` | ✅ **PASS** |
| **TC-SMK-05** | **P1** | Tier 1 | `GET /tracking` | Truy cập trang tra cứu đơn khách vãng lai | HTTP `200`, hiển thị ô nhập mã đơn & SĐT | `test:prod` + `test:e2e:prod` | ✅ **PASS** |
| **TC-SMK-06** | **P1** | Tier 1 | `GET /checkout` | Truy cập `/checkout` khi giỏ đồ trống | HTTP `200`, hiển thị trạng thái giỏ trống thân thiện | `test:prod` | ✅ **PASS** |
| **TC-SMK-07** | **P2** | Tier 1 | Route không tồn tại | Truy cập `/duong-dan-khong-ton-tai-cosrent` và UUID giả | Trả về `404` / empty state an toàn, không trả `500` | `test:prod` | ✅ **PASS** |

---

### Nhóm 2: Logic Nghiệp Vụ Cốt Lõi (`TC-BIZ-01` → `TC-BIZ-08`)

| ID | Mức ưu tiên | Tier | Hàm / Quy tắc | Dữ liệu & Điều kiện test | Kết quả mong đợi | Cách tự động hóa | Trạng thái |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| **TC-BIZ-01** | **P0** | Tier 1 | `calcChargeableRentalDays` | Thuê cùng ngày, qua đêm, 3 ngày, 5 ngày, qua tháng | Miễn phí ngày nhận & trả, tối thiểu `1` ngày (`1, 1, 1, 3, 2`) | `test:unit` | ✅ **PASS** |
| **TC-BIZ-02** | **P0** | Tier 1 | `addDaysToDateString` & `getDaysBetween` | Cộng/trừ ngày qua mốc cuối tháng 1 & tháng 2 (`2026-02-27`..`2026-03-02`) | Tính đúng lịch địa phương, không lệch ngày UTC | `test:unit` | ✅ **PASS** |
| **TC-BIZ-03** | **P0** | Tier 1 | `getUnitRentPrice` | Gói `'test'` vs `'fes'` (tường minh & fallback `* 1.4` làm tròn 10k) | Trả về đúng đơn giá theo gói | `test:unit` | ✅ **PASS** |
| **TC-BIZ-04** | **P1** | Tier 1 | `calcShippingFee` | `self_pickup`, `shop_delivery`, `third_party_courier` | `0`, `35.000`, `35.000` | `test:unit` | ✅ **PASS** |
| **TC-BIZ-05** | **P0** | Tier 1 | `calcLateFee` | Trễ 0 ngày, chưa tới hạn, trễ 2 ngày (`multiplier = 1.5`) | `0`, `0`, `600.000` | `test:unit` | ✅ **PASS** |
| **TC-BIZ-06** | **P0** | Tier 1 | `calcRefundAmount` | Hủy `admin`, hủy `user >= 48h`, hủy `user < 48h` | `100%`, `80%`, `0%` | `test:unit` | ✅ **PASS** |
| **TC-BIZ-07** | **P0** | Tier 1 | `isValidBookingTransition` | State machine hợp lệ & không hợp lệ | Hợp lệ `true`, nhảy cóc/nghịch đảo `false` | `test:unit` | ✅ **PASS** |
| **TC-BIZ-08** | **P1** | Tier 1 | `evaluatePasswordStrength` | Mật khẩu ngắn, thiếu hoa/thường/số, đạt chuẩn | `isValid = true` chỉ khi `>= 8` ký tự + Hoa + Thường + Số | `test:unit` | ✅ **PASS** |

---

### Nhóm 3: API Contract, Bảo mật, RBAC & Bảo vệ Dữ liệu (`TC-SEC-01` → `TC-SEC-08`)

| ID | Mức ưu tiên | Tier | Endpoint / Chính sách | Các bước thực hiện | Kết quả thực tế quan sát | Cách tự động hóa | Trạng thái |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| **TC-SEC-01** | **P0** | Tier 1 | Middleware Auth Guard | `GET` không cookie tới `/profile`, `/profile/bookings`, `/cart`, `/dashboard`, `/admin` | Redirect `307` → `/login?redirect=...` đầy đủ 5/5 route | `test:prod` | ✅ **PASS** |
| **TC-SEC-02** | **P0** | Tier 1 | Unauthenticated APIs | `GET` & `POST` không auth tới `/api/admin/*` & `/api/profile/*` | Trả về `401 Unauthorized` đầy đủ 8/8 endpoint | `test:prod` | ✅ **PASS** |
| **TC-SEC-03** | **P0** | Tier 1 | Public Schedule & Reviews PII Check | `GET /api/costumes/[id]/bookings` & `/reviews` | `200 OK`, JSON hợp lệ, **0 rò rỉ** `cccd_image_url`, `guest_phone`, `shipping_address`, `email`, `phone` | `test:prod` | ✅ **PASS** |
| **TC-SEC-04** | **P0** | Tier 1 | VNPay IPN HMAC Guard | `POST /api/payment/webhook` với `vnp_SecureHash` giả mạo | HTTP `400`, `{ RspCode: "97", Message: "Invalid signature" }` | `test:prod` | ✅ **PASS** |
| **TC-SEC-05** | **P1** | Tier 1 | Upload Validation | `POST /api/bookings/upload-proof` file `.txt` & `/api/admin/costumes/upload` no-auth | Trả `400` (MIME sai) và `401` (chưa đăng nhập Admin) | `test:prod` | ✅ **PASS** |
| **TC-SEC-06** | **P1** | Tier 1 | Security Headers & Cache Policy | Kiểm tra HTTPS & `Cache-Control` trên `/api/health` | Production chạy HTTPS, không cache tĩnh nhầm trên API động | `test:prod` | ✅ **PASS** |
| **TC-SEC-07** | **P0** | Tier 2 | Customer RBAC Guard | Đăng nhập `user1@cosrent.vn`; thử `/dashboard` & `/api/admin/*` | 4/4 Admin API trả `403`, `/dashboard` redirect ra `/` | `test:e2e:prod` | ✅ **PASS** |
| **TC-SEC-08** | **P0** | Tier 2 | Privilege Escalation Protection | Dùng JWT của `user1@cosrent.vn` gọi REST `PATCH /rest/v1/profiles` đặt `is_admin: true` | **HTTP `400`** từ trigger `protect_profile_privileged_fields`, `is_admin` vẫn là `false` | `test:e2e:prod` | ✅ **PASS** |

---

### Nhóm 4: Giao Diện Anti-Glare, Hover, Bo Góc, Font Tiếng Việt & Ảnh Đủ Kích Thước (`TC-UI-01` → `TC-UI-06`)

| ID | Mức ưu tiên | Tier | Hạng mục UI | Kết quả đo thực tế trên Production (`msedge`) | Kết quả mong đợi | Cách tự động hóa | Trạng thái |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| **TC-UI-01** | **P0** | Tier 1 | CSS Tokens & Anti-Glare Palette | Bundle CSS có `#e9ecf3`, `#f8f9fc`, `#db2777`, `#e2e8f0`, `10px`, `6px`, `.clay-media-frame`; nền `body = rgb(233, 236, 243)` | Đạt chuẩn chống chói | `test:prod` + `test:e2e:prod` | ✅ **PASS** |
| **TC-UI-02** | **P0** | Tier 1 | Font tiếng Việt `Be Vietnam Pro` | Bundle CSS có `--font-be-vietnam` & `Be Vietnam Pro`; không có `Instrument_Sans` hay `backdrop-blur-xs` | Hiển thị tiếng Việt sắc nét | `test:prod` | ✅ **PASS** |
| **TC-UI-03** | **P0** | Tier 1 | Tách biệt màu nút & Hover State | Nút chính: `rgb(219, 39, 119)` chữ trắng → `:hover` `rgb(190, 24, 93)`; Nút phụ: `rgb(226, 232, 240)` → `:hover` `rgb(203, 213, 225)` | Tách biệt hoàn toàn & hover đổi màu rõ | `test:e2e:prod` | ✅ **PASS** |
| **TC-UI-04** | **P0** | Tier 1 | Quy chuẩn bo góc (`10px` nút/tin nhắn, `6px` ảnh) | `borderRadius`: `.clay-pill-primary = 10px`, `.clay-pill-secondary = 10px`, `.clay-media-frame = 6px` | Đúng tỉ lệ ~15% và ~5% | `test:e2e:prod` | ✅ **PASS** |
| **TC-UI-05** | **P0** | Tier 1 | Hiển thị trọn vẹn ảnh (`object-contain`) | Mọi ảnh trên Trang chủ, Quick Modal, `/products/[id]` và `/profile/bookings` đều `objectFit === 'contain'` và `naturalWidth > 0` | Không crop, không gãy ảnh | `test:e2e:prod` | ✅ **PASS** |
| **TC-UI-06** | **P1** | Tier 1 | Dark Mode & Mobile (`390×844`) | Dark mode chuyển `html.dark` nền `rgb(17, 19, 28)` (`#11131c`); Mobile `scrollWidth <= innerWidth`, thanh Bottom Bar hiển thị đủ | Dark mode & Mobile không tràn ngang | `test:e2e:prod` | ✅ **PASS** |

---

### Nhóm 5: Luồng Nghiệp Vụ E2E Người Dùng (`TC-E2E-01` → `TC-E2E-05`)

| ID | Mức ưu tiên | Tier | Luồng chức năng | Kết quả thực tế quan sát | Cách tự động hóa | Trạng thái |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **TC-E2E-01** | **P0** | Tier 1 | Tìm kiếm, Lọc Series & Quick Modal (`/`) | Tìm `#search-input` ("Frieren"), mở/đóng popup `Danh mục`, mở Quick Modal & load ảnh `object-contain` thành công | `test:e2e:prod` | ✅ **PASS** |
| **TC-E2E-02** | **P0** | Tier 1 | Chi tiết sản phẩm & Đổi gói giá (`/products/[id]`) | Gallery `object-contain` load 100%, chuyển gói `Test nhà` ↔ `Đi Fes`, hiển thị `ScheduleView` | `test:e2e:prod` | ✅ **PASS** |
| **TC-E2E-03** | **P0** | Tier 1 | Giỏ hàng CartDrawer (Zustand) | `Thêm giỏ` → mở `Giỏ Đồ Xinh`, tách rõ `Thuê:` và `Cọc`, đóng drawer mượt *(đã vá lỗi guest `401` tại `CartDrawer.tsx` & `CheckoutClient.tsx`)* | `test:e2e:prod` | ✅ **PASS** |
| **TC-E2E-04** | **P1** | Tier 1 | Tra cứu đơn hàng (`/tracking`) | Tra cứu mã `ZZZZZZZZ` / `0900000000` trả thông báo thân thiện, không lỗi trang | `test:e2e:prod` | ✅ **PASS** |
| **TC-E2E-05** | **P0** | Tier 2 | Kiểm tra `check_booking_availability` RPC (Admin) | Đăng nhập `admin@cosrent.vn`, kiểm chứng RPC `check_booking_availability` trên đồ mẫu (`63650dd9-8b71-4b9b-b627-982f8d35fc52`) trả về `true` cho ngày trống tương lai và chặn trùng lịch đơn active | `test:e2e:prod` | ✅ **PASS** |

---

### Nhóm 6: Chat Realtime & Quản Trị Admin (`TC-ADM-01` → `TC-ADM-02`)

| ID | Mức ưu tiên | Tier | Chức năng | Kết quả thực tế quan sát | Cách tự động hóa | Trạng thái |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **TC-ADM-01** | **P1** | Tier 2 | Chat Realtime Khách & Cô lập Session | `user1@cosrent.vn` mở hộp chat `CosRent Support`, không lỗi runtime, đăng xuất sạch về guest | `test:e2e:prod` | ✅ **PASS** |
| **TC-ADM-02** | **P0** | Tier 2 | Vận hành Admin (`/dashboard`) | Đăng nhập `admin@cosrent.vn` vào `/dashboard` (`200 OK`), 4/4 Admin API trả `200`, chuyển mượt cả 5 tab (`Đơn Thuê`, `Kho Trang Phục`, `Duyệt KYC`, `Duyệt Hồ Sơ`, `Tin Nhắn`) | `test:e2e:prod` | ✅ **PASS** |

---

### Nhóm 7: Hiệu Năng, Độ Ổn Định & Tiêu Chí Nghiệm Thu (`TC-PERF-01` → `TC-PERF-03`)

| ID | Mức ưu tiên | Tier | Hạng mục | Kết quả đo thực tế trên Production | Ngưỡng SLA mục tiêu | Trạng thái |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **TC-PERF-01** | **P1** | Tier 1 | Tốc độ phản hồi Warm (trung vị 3 lần) | `/api/health = 282ms`, `/ = 742ms`, `/products/[id] = 1372ms`, `/api/costumes/[id]/bookings = 515ms` | Health `<500ms`, Page `<1500ms`, API `<800ms` | ✅ **PASS** |
| **TC-PERF-02** | **P0** | Tier 1 | Console & Network Health | `0` uncaught `pageerror`, `0` unexpected `console.error`, `0` HTTP `5xx`; bug `401` khi guest mở Giỏ hàng đã được vá bằng guard `supabase.auth.getSession()` trong `CartDrawer.tsx` & `CheckoutClient.tsx` | `0` console error, `0` HTTP `5xx` | ✅ **PASS** *(đã vá trong mã nguồn)* |
| **TC-PERF-03** | **P0** | Tier 1 | Tối giản thông tin hiển thị | Card trang phục và modal xem nhanh không còn `#tag` hay text mô tả thừa | Không text thừa | ✅ **PASS** |

---

## 4. TIÊU CHÍ NGHIỆM THU (EXIT CRITERIA)
- **Tỷ lệ đạt tổng hợp:** **39/39 Test Case PASS (100%)** across Unit Tests (`8/8`), Production HTTP/Security/CSS Audit (`13/13`), và Headless Edge E2E Tier 1 + Customer + Admin (`6/6`).
- **Bảo mật & UI cốt lõi:** **100% PASS** (RLS privilege escalation HTTP `400`, Customer RBAC `403`, Admin `/dashboard` & APIs `200`, Unauthenticated `401`/`307`, không lộ PII/CCCD, HMAC webhook reject `400`, màu nút + hover + bo góc `10px`/`6px` + ảnh `object-contain` + font `Be Vietnam Pro` đạt chuẩn).

---

## 5. BÁO CÁO KẾT QUẢ & CÁC SỬA ĐỔI ĐÃ THỰC HIỆN

1. **Đã sửa lỗi Guest `401` ở [`CartDrawer.tsx`](file:///d:/Work/Cos-app/src/components/booking/CartDrawer.tsx) & [`CheckoutClient.tsx`](file:///d:/Work/Cos-app/src/components/checkout/CheckoutClient.tsx):** Kiểm tra `supabase.auth.getSession()` trước khi gọi `fetch('/api/profile')` để khách vãng lai không bị log lỗi `401 Unauthorized` trên console trình duyệt (đã xác nhận `tsc --noEmit`, `npm run test:unit` và `npm run build` đều `0` lỗi).
2. **Xác nhận tài khoản Admin thực (`admin@cosrent.vn`):** Đăng nhập thành công trên Production, kiểm chứng đủ 5 tab quản trị, 4 API Admin và hàm RPC chống trùng lịch `check_booking_availability`.
3. **Báo cáo đầy đủ:** Đã xuất kèm tài liệu báo cáo chi tiết (`test_report.md`).
