# KẾ HOẠCH KIỂM THỬ: GIAO DIỆN CLAYMORPHISM TOÀN DIỆN (CLAYMORPHISM UI TEST PLAN)

**Dự án:** CosRent — Hệ thống Thuê Trang Phục & Phụ Kiện Cosplay  
**Tài liệu thiết kế quy chuẩn:** [`update.md`](file:///d:/Work/Cos-app/update.md)  
**Tài liệu gốc (Single Source of Truth):** [`Claude.md`](file:///d:/Work/Cos-app/Claude.md)  
**Môi trường thử nghiệm:** Local Dev (`http://localhost:3000`), Next.js 14.2 App Router, Tailwind CSS 3.4.1.

---

## 1. MỤC TIÊU & PHẠM VI KIỂM THỬ
- **Mục tiêu:** Xác minh toàn bộ các trang, thành phần giao diện đã được chuyển đổi thành công sang ngôn ngữ thiết kế **Claymorphism** (khối nổi 3D, khay chứa bo cong lớn, đệm màu pastel, rãnh chìm inset well, nút điều khiển con nhộng pill tactile), đồng thời **giữ nguyên 100% logic nghiệp vụ** (tách giá thuê/cọc, chống trùng lịch thuê calendar buffer days, thanh toán VNPay, upload KYC CCCD, chat realtime).
- **Phạm vi giao diện kiểm thử:**
  1. **Nền tảng & Token toàn cục:** Biến CSS `:root` và `.dark`, font chữ `Instrument Sans` / `Be Vietnam Pro`, viền focus trợ năng 3px.
  2. **Điều hướng & Bố cục:** Header Navbar khay nổi, theme switcher 3D tròn, profile & notification dropdown, mobile floating bar.
  3. **Trang chủ & Danh mục:** Hero banner đệm hồng lớn, 3 đệm hỗ trợ pastel, thanh tìm kiếm rãnh chìm, thẻ trang phục 3D, modal xem nhanh.
  4. **Chi tiết trang phục & Đặt thuê:** Thư viện ảnh rãnh chìm, khay lịch chọn ngày mint/pink/lavender/warm, kệ so sánh giá gói Test vs Fes, modal đặt cọc.
  5. **Giỏ hàng & Thanh toán:** Drawer giỏ hàng trượt khay cong lớn, trang checkout, biểu mẫu người nhận & đơn vị vận chuyển.
  6. **Hồ sơ cá nhân & Đơn hàng:** Thẻ thông tin khách hàng, upload CCCD rãnh chìm, thẻ hành trình 6 bước, modal xác nhận nhận đồ unbox.
  7. **Tra cứu đơn hàng (Guest Tracking):** Khay tìm kiếm trực tuyến, thẻ kết quả vận chuyển, đơn vị vận chuyển bên thứ 3.
  8. **Bảng điều khiển quản trị (Admin Dashboard):** 5 đệm thống kê pastel, bộ chuyển tab con nhộng, danh sách kho đồ & duyệt KYC.
  9. **Khung chat tư vấn trực tuyến (Realtime Chat):** Bong bóng nổi hình cầu 3D, cửa sổ chat khay nổi, bong bóng tin nhắn đệm hồng & trắng ngà, ô nhập liệu rãnh chìm.
  10. **Trang xác thực (Login & Register):** Khay đăng nhập/đăng ký bo cong lớn, thanh đo độ mạnh mật khẩu rãnh chìm.

---

## 2. MA TRẬN TEST CASE CHI TIẾT (TEST SPECIFICATION)

| Testcase ID | Khu vực kiểm thử | Mô tả ca kiểm thử | Các bước thực hiện | Kết quả mong đợi | Mức độ ưu tiên | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| **TC-CLAY-01** | Global Design Tokens | Kiểm tra hiển thị nền, font chữ và màu sắc theo chuẩn Claymorphism | 1. Mở trang chủ trên trình duyệt<br>2. Kiểm tra màu nền kem ngà `#fffdf7`<br>3. Kiểm tra font `Instrument Sans` | Nền kem ấm, chữ `#383139`, font chữ hiển thị chuẩn nét mượt mà, hỗ trợ tiếng Việt đầy đủ không lỗi dấu. | **P0** | ⏳ Chờ test |
| **TC-CLAY-02** | Theme Toggle | Kiểm tra chuyển đổi Sáng / Tối (Dark Claymorphism) | 1. Bấm nút chuyển theme trên Header<br>2. Quan sát hiệu ứng chuyển đổi | Nút chuyển theme có bóng nổi 3D; chuyển sang Dark Claymorphism (`#1e1926`), các khối đệm có inner bevels mềm mại, chữ sáng rõ nét. | **P0** | ⏳ Chờ test |
| **TC-CLAY-03** | Navbar & Navigation | Kiểm tra Header khay nổi và thanh điều hướng di động | 1. Cuộn trang kiểm tra sticky navbar<br>2. Mở cart badge, notification bell, profile menu<br>3. Kiểm tra trên màn hình mobile | Header khay nổi bo cong mềm mại, bóng đổ 3 chiều; menu dropdown mở ra dạng `clay-surface`; thanh mobile bar nổi phía dưới. | **P0** | ⏳ Chờ test |
| **TC-CLAY-04** | Home Page & Hero | Kiểm tra Hero Banner và các đệm pastel | 1. Xem Hero banner chính<br>2. Xem 3 thẻ tính năng hỗ trợ | Hero banner nổi dạng Đệm Hồng (`clay-cushion-pink`); 3 thẻ dịch vụ hiển thị các màu Mint, Lavender, Warm với viền sáng/tối 3D. | **P0** | ⏳ Chờ test |
| **TC-CLAY-05** | Catalog & Search | Kiểm tra thanh tìm kiếm rãnh chìm và thẻ trang phục | 1. Nhập tìm kiếm vào ô search<br>2. Bấm chọn các tab danh mục con nhộng<br>3. Hover vào thẻ trang phục | Ô input chìm rãnh (`clay-inset-well`); tab danh mục nén/nhả đàn hồi (`clay-pill`); thẻ sản phẩm dạng `clay-surface` nổi nhẹ khi hover. | **P0** | ⏳ Chờ test |
| **TC-CLAY-06** | Product Quick Modal | Kiểm tra modal xem nhanh sản phẩm | 1. Bấm nút "Xem nhanh" trên thẻ trang phục | Modal xuất hiện dạng khay nổi lớn (`clay-tray rounded-tray`), ảnh lọt trong rãnh chìm, 2 kệ giá Test vs Fes hiển thị pastel tương phản. | **P1** | ⏳ Chờ test |
| **TC-CLAY-07** | Product Detail View | Kiểm tra chi tiết sản phẩm và kệ so sánh giá | 1. Truy cập `/products/[id]`<br>2. Xem gallery ảnh & thumbnail tray<br>3. Xem 2 gói Test Nhà vs Fes | Thư viện ảnh dạng rãnh chìm; thumbnail tray dạng khay nổi; bảng giá phân tách rõ ràng; nút "Thuê đồ ngay" dạng pill nổi bật. | **P0** | ⏳ Chờ test |
| **TC-CLAY-08** | Booking Calendar Engine | Kiểm tra lịch chống trùng lặp và buffer days | 1. Mở xem lịch thuê<br>2. Chọn ngày thuê<br>3. Kiểm tra hiển thị ngày đệm và ngày bận | Khung lịch dạng `clay-tray`, ngày khả dụng dạng đệm mint (`clay-cushion-mint`), ngày đã đặt dạng đệm lavender, ngày đệm buffer dạng warm. | **P0** | ⏳ Chờ test |
| **TC-CLAY-09** | Cart Drawer | Kiểm tra ngăn kéo giỏ hàng trượt | 1. Bấm icon giỏ hàng trên Header | Drawer trượt vào từ cạnh phải với viền trái bo cong lớn (`rounded-l-tray`), danh sách đồ thuê dạng `clay-surface`, nút thanh toán dạng pill. | **P0** | ⏳ Chờ test |
| **TC-CLAY-10** | Checkout Page | Kiểm tra trang thanh toán và biểu mẫu | 1. Vào `/checkout`<br>2. Điền thông tin giao hàng<br>3. Xem tóm tắt chi phí | Toàn bộ các box thông tin đặt trong khay nổi `clay-tray`, input chìm rãnh, phân tách chi phí thuê và tiền cọc rõ ràng. | **P0** | ⏳ Chờ test |
| **TC-CLAY-11** | User Profile & KYC | Kiểm tra trang cá nhân và thẻ CCCD | 1. Truy cập `/profile`<br>2. Kiểm tra thông tin & trạng thái KYC | Thẻ profile dạng cushion nổi, khung upload CCCD dạng rãnh chìm, các tab switcher con nhộng hoạt động mượt mà. | **P1** | ⏳ Chờ test |
| **TC-CLAY-12** | Booking History & Tracking | Kiểm tra lịch sử đơn thuê và modal unbox | 1. Truy cập `/profile/bookings`<br>2. Xem stepper tiến trình 6 bước<br>3. Mở modal xác nhận đã nhận hàng | Thẻ đơn hàng dạng khay nổi; các hạt tiến trình stepper dạng cushion; modal xác nhận nhận đồ có hướng dẫn ấm áp và vùng upload ảnh chìm rãnh. | **P0** | ⏳ Chờ test |
| **TC-CLAY-13** | Guest Order Tracking | Kiểm tra trang tra cứu đơn hàng vãng lai | 1. Truy cập `/tracking`<br>2. Nhập mã đơn và SĐT tra cứu | Khay tìm kiếm nổi bật; thẻ kết quả hiển thị thông tin ĐVVC và nút bấm tra cứu trực tiếp dạng pill tactile. | **P1** | ⏳ Chờ test |
| **TC-CLAY-14** | Admin Dashboard | Kiểm tra bảng điều khiển quản trị | 1. Đăng nhập tài khoản Admin vào `/dashboard`<br>2. Xem 5 thẻ thống kê<br>3. Kiểm tra danh sách kho đồ | 5 thẻ stats hiển thị 5 màu đệm pastel (Lavender, Cool, Warm, Mint, Pink); tab switcher dạng pill; thẻ trang phục nổi khối 3D. | **P0** | ⏳ Chờ test |
| **TC-CLAY-15** | Floating Chat Widget | Kiểm tra nút chat nổi và khung trò chuyện | 1. Bấm bong bóng chat nổi tròn 3D góc phải<br>2. Xem cửa sổ chat khay nổi<br>3. Gửi tin nhắn và ảnh | Nút chat nổi dạng cầu 3D đàn hồi; cửa sổ chat khay nổi; bong bóng chat người gửi dạng đệm hồng, shop dạng kem ngà; ô nhập chìm rãnh. | **P0** | ⏳ Chờ test |
| **TC-CLAY-16** | Auth Pages (Login & Register) | Kiểm tra trang đăng nhập và đăng ký | 1. Truy cập `/login` và `/register`<br>2. Kiểm tra input & thanh đo mật khẩu | Khay đăng nhập/đăng ký `clay-tray` giữa màn hình, icon thương hiệu đệm tròn, input rãnh chìm, nút submit con nhộng nổi bật. | **P1** | ⏳ Chờ test |
| **TC-CLAY-17** | Accessibility & Focus Ring | Kiểm tra phím Tab và vòng viền focus | 1. Dùng phím Tab duyệt qua các phần tử<br>2. Kiểm tra viền focus | Tất cả nút bấm, link, ô input hiển thị viền focus 3px nổi bật (`3px solid var(--focus)`), đảm bảo chuẩn tiếp cận WCAG. | **P1** | ⏳ Chờ test |
| **TC-CLAY-18** | Responsive Scaling | Kiểm tra độ bo cong góc trên màn hình nhỏ | 1. Thu nhỏ màn hình xuống kích thước mobile (< 640px)<br>2. Kiểm tra độ cong viền các khay | Độ bo cong tự động giảm từ 70px xuống 36px cho khay (`tray`), và từ 38px xuống 26px cho bề mặt (`surface`), giao diện cân đối không bị thô. | **P1** | ⏳ Chờ test |

---

## 3. CHECKPOINT BẮT BUỘC (MANDATORY WORKFLOW CHECKPOINT)
Theo quy định hệ sinh thái:
1. Giai đoạn lập trình (Phase 3) đã hoàn thành và toàn bộ mã nguồn đã biên dịch thành công qua `npx tsc --noEmit` & `npm run build` (0 lỗi).
2. Đã thiết lập tài liệu kiểm thử chi tiết `TEST_PLAN.md` (Phase 4).
3. **⛔ DỪNG LẠI TẠI ĐÂY để xin ý kiến phê duyệt của bạn đối với Kế Hoạch Kiểm Thử trước khi khởi chạy kiểm thử thực tế.**
