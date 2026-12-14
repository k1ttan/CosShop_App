# 🎨 KẾ HOẠCH NÂNG CẤP GIAO DIỆN TOÀN BỘ DỰ ÁN THEO PHONG CÁCH CLAYMORPHISM
# (COSPLAY RENTAL WEB APP - COSRENT)

> **Tài liệu tham chiếu thiết kế giao diện:** Lưu trữ và kế thừa toàn bộ quy tắc giao diện, tích hợp trực tiếp vào hệ thống tài liệu dự án CosRent (`update.md`).
> **Quy tắc bất biến:** Giữ nguyên 100% kiến trúc công nghệ (Next.js 15 App Router, TypeScript, Supabase, Zustand), logic nghiệp vụ (tách cọc/thuê, chống trùng lịch, buffer ngày, KYC CCCD, VNPay, Chat realtime), cấu trúc dữ liệu, routing và copy nội dung tiếng Việt. **Chỉ thay đổi và chuẩn hóa toàn bộ tầng CSS / Styling** theo hệ thống Claymorphism.

---

## 1. TỔNG QUAN & NGUYÊN TẮC THIẾT KẾ (DESIGN IDENTITY)

### 1.1. Bản Sắc Claymorphism (Claymorphism Identity)
- **Hình khối dẻo, phồng mềm (Soft, Inflated Forms):** Các khối giao diện tạo cảm giác như được đúc nặn bằng đất sét cao cấp (molded clay), có độ phồng ba chiều tự nhiên và bề mặt lì mờ (matte opaque), triệt tiêu các góc nhọn thô cứng và viền kim loại sắc bén.
- **Ánh sáng góc trên - bên trái (Broad Upper-Left Light):** Toàn bộ khay chứa (trays), đệm thẻ (cushions), nút bấm (pills) và ô chứa (wells) đều tuân thủ một nguồn sáng tự nhiên duy nhất chiếu từ góc Tây Bắc (Top-Left):
  - **Mép trên - bên trái:** Hứng sáng, tạo vệt sáng dập nổi viền trong (`inset light highlight`).
  - **Mép dưới - bên phải:** Khuất sáng, tạo độ sâu chìm êm dịu (`inset dark shade`).
  - **Bên ngoài khối:** Đổ bóng xốp, lan tỏa êm ái trên mặt sàn nền (`broad outer shadow`).
- **Màu chữ tương phản cao, sắc nét:** Chữ màu mận đen đậm (`--dp-color-ink: #383139`) và mận xám thứ cấp (`--dp-color-ink-secondary: #48404b`) nằm phẳng phiu trên các bề mặt pastel sáng màu, tuyệt đối không bị đổ bóng nhòe làm giảm khả năng đọc.

### 1.2. Thống Nhất Các Quyết Định Thiết Kế (Design Decisions)
Dựa trên kết quả thống nhất trực tiếp:
1. **Hỗ trợ Dual-Mode:**
   - **Light Mode (Mặc định):** Áp dụng chuẩn 100% bảng màu Claymorphism pastel theo prompt (Mặt sàn `#f1f2fa`, Khay bề mặt kem `#fffdf7`, Đệm nhấn hồng `#f6a3ca`, pastel bạc hà `#c0efdc`, oải hương `#ded0f9`, vàng bơ `#f9e7a8`, xanh baby `#c5e5fb`).
   - **Dark Mode (Dark Claymorphism):** Biến đổi hài hòa sang phong cách đất sét tối cao cấp. Mặt sàn tối `#120e17`, các khay và đệm 3D tối phồng mềm (`#1e1926`, `#262030`) với vệt sáng dập nổi mảnh tinh tế (`rgba(255,255,255,0.12)`) và bóng chìm sâu (`rgba(0,0,0,0.4)`), kết hợp các điểm nhấn pastel phát sáng dịu mắt.
2. **Typography Tiếng Việt Chuẩn Mực:**
   - Sử dụng duy nhất font chữ **`Be Vietnam Pro`** (Google Fonts, hỗ trợ đầy đủ `latin` + `vietnamese`, weights 400–800) kèm khử răng cưa (`antialiased`, `optimizeLegibility`) để dấu thanh tiếng Việt luôn sắc nét, đồng đều trên mọi kích cỡ.
3. **Bo Góc Thích Ứng (Responsive Radii):**
   - Trên màn hình Desktop/Tablet: Sử dụng chuẩn theo token: `--dp-radius-tray: 70px`, `--dp-radius-surface: 38px`, `--dp-radius-control: 999px`.
   - Trên màn hình Điện thoại (< 640px): Tự động co giãn cân đối (`--dp-radius-tray: 36px`, `--dp-radius-surface: 26px`) để tối ưu không gian hiển thị, giữ trọn trải nghiệm Mobile-First.

---

## 2. BẢNG DESIGN TOKENS CHÍNH THỨC (AUTHORITATIVE TOKENS)

| CSS Variable | Giá Trị Light Mode | Giá Trị Dark Mode | Vai Trò & Ứng Dụng |
| :--- | :--- | :--- | :--- |
| `--dp-color-ground` | `#f1f2fa` | `#120e17` | Màu mặt sàn nền chính bao quanh toàn bộ trang |
| `--dp-color-surface` | `#fffdf7` | `#1e1926` | Khay kem chứa nội dung chính (Shared Cream Tray) |
| `--dp-color-accent` | `#f6a3ca` | `#ec4899` | Hồng phấn chủ đạo, Hero cushion, nút chính, thẻ nổi bật |
| `--dp-color-surface-support` | `#c0efdc` | `#134e4a` | Bạc hà pastel: Trạng thái trống lịch, badge thành công, buffer |
| `--dp-color-surface-compare` | `#ded0f9` | `#3b2d54` | Oải hương pastel: Khay so sánh gói Test/Fes, disclosure |
| `--dp-color-surface-warm` | `#f9e7a8` | `#574116` | Vàng bơ pastel: Ngày giặt sấy, cảnh báo, KYC chờ duyệt |
| `--dp-color-surface-cool` | `#c5e5fb` | `#1e3a5f` | Xanh baby pastel: Mã vận đơn, thông tin bưu điện, link tra cứu |
| `--dp-color-ink` | `#383139` | `#f5eef4` | Màu chữ chính, tiêu đề, số tiền (độ tương phản cao) |
| `--dp-color-ink-secondary` | `#48404b` | `#c8bed0` | Màu chữ phụ, mô tả ngắn, nhãn phụ, placeholder |
| `--dp-typography-face` | `var(--font-be-vietnam), "Be Vietnam Pro", system-ui, -apple-system, sans-serif` | Kế thừa | Font chữ chuẩn tiếng Việt đồng nhất, không răng cưa |
| `--dp-typography-body` | `16px` | Kế thừa | Cỡ chữ nội dung chuẩn |
| `--dp-typography-small` | `15px` | Kế thừa | Cỡ chữ thẻ thông tin, nhãn ngắn |
| `--dp-typography-metadata`| `13px` | Kế thừa | Cỡ chữ ngày tháng, tags, badge phụ |
| `--dp-typography-caption` | `12px` | Kế thừa | Cỡ chữ chú thích, nhãn mini |
| `--dp-typography-reading-leading` | `1.55` | Kế thừa | Chiều cao dòng (line-height) cho đoạn văn bản |
| `--dp-typography-emphasis`| `700` | Kế thừa | Độ đậm (font-weight) cho các tiêu đề |
| `--dp-spacing-gap` | `24px` | Kế thừa | Khoảng cách tiêu chuẩn giữa các khối |
| `--dp-spacing-gap-compact`| `20px` | Kế thừa | Khoảng cách thu gọn giữa các phần tử con |
| `--dp-spacing-paragraph-gap`| `18px` | Kế thừa | Khoảng cách giữa các đoạn văn bản |
| `--dp-radius-tray` | `70px` (Desktop) / `36px` (Mobile) | Kế thừa | Bo góc cho khay chứa lớn, hero container, modal |
| `--dp-radius-surface` | `38px` (Desktop) / `26px` (Mobile) | Kế thừa | Bo góc cho đệm thẻ sản phẩm, panel thông tin |
| `--dp-radius-control` | `999px` | Kế thừa | Bo góc con nhộng hoàn hảo cho nút bấm, chip, pills |
| `--dp-radius-disclosure`| `25px` | Kế thừa | Bo góc cho ô đóng mở accordion, dropdown, ô nhập liệu |
| `--dp-border-focus-width`| `3px` | Kế thừa | Độ dày viền khi bấm phím Tab / focus |
| `--dp-motion-interaction`| `180ms` | Kế thừa | Thời gian phản hồi hover và click nén đàn hồi |

---

## 3. ĐỘNG CƠ HIỆU ỨNG CLAY 3D (SHADOW & INSET SHADING ENGINE)

Hệ thống CSS Utility Classes chuẩn hóa để áp dụng đồng bộ trên toàn ứng dụng:

### 3.1. Khay Chứa Lớn (Clay Tray - Shared Container)
```css
/* Light Mode */
.clay-tray {
  background-color: var(--dp-color-surface);
  border-radius: var(--dp-radius-tray);
  box-shadow: 
    0 20px 40px -15px rgba(60, 40, 70, 0.08),
    0 10px 20px -8px rgba(60, 40, 70, 0.05),
    inset 2px 3px 6px rgba(255, 255, 255, 0.95),
    inset -3px -4px 8px rgba(180, 160, 190, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.8);
}

/* Dark Mode */
.dark .clay-tray {
  background-color: var(--dp-color-surface);
  box-shadow: 
    0 20px 45px -10px rgba(0, 0, 0, 0.6),
    inset 1px 2px 4px rgba(255, 255, 255, 0.1),
    inset -3px -4px 8px rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.06);
}
```

### 3.2. Đệm Thẻ Bề Mặt (Clay Surface Cushion)
```css
/* Light Mode */
.clay-surface {
  background-color: var(--dp-color-surface);
  border-radius: var(--dp-radius-surface);
  box-shadow: 
    0 14px 28px -10px rgba(80, 50, 90, 0.1),
    inset 2px 2px 5px rgba(255, 255, 255, 0.9),
    inset -2px -3px 6px rgba(170, 150, 180, 0.14);
  transition: transform var(--dp-motion-interaction) ease, box-shadow var(--dp-motion-interaction) ease;
}

.clay-surface:hover {
  transform: translateY(-2px);
  box-shadow: 
    0 18px 32px -8px rgba(80, 50, 90, 0.14),
    inset 2px 2px 5px rgba(255, 255, 255, 0.95),
    inset -2px -3px 6px rgba(170, 150, 180, 0.18);
}

/* Dark Mode */
.dark .clay-surface {
  background-color: #211b29;
  box-shadow: 
    0 14px 30px -8px rgba(0, 0, 0, 0.55),
    inset 1px 2px 3px rgba(255, 255, 255, 0.08),
    inset -2px -3px 6px rgba(0, 0, 0, 0.45);
}
```

### 3.3. Nút Con Nhộng Bấm Nổi (Clay Pill Button / Control)
```css
.clay-pill-primary {
  background-color: var(--dp-color-accent);
  color: #383139;
  font-weight: 700;
  border-radius: var(--dp-radius-control);
  box-shadow: 
    0 8px 18px -4px rgba(246, 163, 202, 0.55),
    inset 2px 2px 4px rgba(255, 255, 255, 0.8),
    inset -2px -2px 5px rgba(190, 90, 140, 0.25);
  transition: transform var(--dp-motion-interaction) ease, box-shadow var(--dp-motion-interaction) ease;
}

.clay-pill-primary:hover {
  transform: translateY(-2px) scale(1.01);
  box-shadow: 
    0 12px 24px -4px rgba(246, 163, 202, 0.65),
    inset 2px 2px 4px rgba(255, 255, 255, 0.9),
    inset -2px -2px 5px rgba(190, 90, 140, 0.3);
}

.clay-pill-primary:active {
  transform: translateY(1px) scale(0.98);
  box-shadow: 
    0 3px 8px -2px rgba(246, 163, 202, 0.4),
    inset 3px 3px 6px rgba(170, 70, 120, 0.3),
    inset -1px -1px 3px rgba(255, 255, 255, 0.6);
}
```

### 3.4. Ô Chìm Cho Hình Ảnh & Input (Clay Inset Well)
```css
/* Đặt ảnh hoặc ô input vào trong hốc lõm 3D */
.clay-inset-well {
  border-radius: 24px;
  background-color: rgba(220, 215, 230, 0.25);
  box-shadow: 
    inset 3px 3px 6px rgba(100, 80, 110, 0.12),
    inset -2px -2px 5px rgba(255, 255, 255, 0.85);
}

.dark .clay-inset-well {
  background-color: rgba(15, 12, 20, 0.5);
  box-shadow: 
    inset 3px 3px 7px rgba(0, 0, 0, 0.6),
    inset -1px -1px 4px rgba(255, 255, 255, 0.05);
}
```

### 3.5. Đệm Màu Pastel Đặc Biệt (Pastel Cushions)
- `.clay-cushion-pink`: Nền `#f6a3ca` viền đổ bóng hồng dẻo.
- `.clay-cushion-mint`: Nền `#c0efdc` viền đổ bóng bạc hà thanh thoát.
- `.clay-cushion-lavender`: Nền `#ded0f9` viền đổ bóng oải hương trang nhã.
- `.clay-cushion-warm`: Nền `#f9e7a8` viền đổ bóng vàng bơ dịu êm.
- `.clay-cushion-cool`: Nền `#c5e5fb` viền đổ bóng xanh da trời sáng trong.

---

## 4. CHI TIẾT KẾ HOẠCH NÂNG CẤP TỪNG THÀNH PHẦN (COMPONENT ROADMAP)

### 4.1. Khung Layout Chính & Thanh Điều Hướng (Navbar & Bottom Nav)
- **`src/app/globals.css` & `src/app/layout.tsx`:**
  - Khai báo trọn bộ biến CSS `:root` và `.dark` theo bảng Authoritative Tokens.
  - Tích hợp font `Instrument_Sans` cùng `Be_Vietnam_Pro` qua `next/font/google`.
  - Thay thế màu nền mặc định body thành `var(--dp-color-ground)`.
- **`src/components/layout/Navbar.tsx` & `NavbarWithCart.tsx`:**
  - Chuyển thanh điều hướng Header thành một **Clay Tray** nổi uốn cong mềm mại (`clay-tray` với `rounded-full` hoặc `--dp-radius-surface`).
  - Thanh tìm kiếm: Đổi thành `clay-inset-well` với góc bo tròn mềm, viền focus 3px màu hồng pastel.
  - Nút Giỏ hàng & Nút Thông báo: Đổi thành `clay-pill` tròn mềm dập nổi, huy hiệu số lượng (Badge) dạng mini-cushion hồng.
  - `ProfileDropdown.tsx`: Menu popover chuyển thành `clay-surface` với các mục tùy chọn được chia rãnh nhẹ nhàng.
- **Thanh Bottom Nav Mobile (`BottomNav.tsx`):**
  - Khay đáy nổi bo cong tròn như viên kẹo (`clay-tray rounded-3xl`), item đang chọn có đệm pastel tròn nâng lên (`active recessed dot`).

### 4.2. Trang Chủ & Bộ Lọc Khám Phá (`page.tsx` & `CatalogClient.tsx`)
- **Hero Banner:**
  - Chuyển từ gradient phẳng truyền thống sang **Large Pink Cushion** (`--dp-color-accent: #f6a3ca`).
  - Bên trái: Tiêu đề in đậm với tracking khít, chữ mận sẫm sắc nét (`--dp-color-ink`), cùng nút bấm hành động con nhộng.
  - Bên phải: Cụm hình khối đúc mềm 3D (Molded rounded shapes) xếp lớp mỹ thuật.
  - Dải thông tin bổ trợ phía dưới: 3 đệm pastel nhỏ riêng biệt (Mint, Lavender, Yellow) mang thông điệp *"Chống trùng lịch"*, *"Buffer giặt sấy"*, *"Cổng VNPay"*.
- **Bộ Lọc Danh Mục (Category Chips):**
  - Hàng chip danh mục chuyển thành các **Clay Pill Buttons** mềm mại.
  - Chip được chọn (Active) chuyển sang đệm hồng hoặc oải hương dập nổi với vệt lõm nhấn nhẹ (`pressed semantics`).
  - Popup danh mục: Modal mở danh sách series dạng `clay-tray` lớn với thanh tìm kiếm chìm (`clay-inset-well`).

### 4.3. Thẻ Sản Phẩm & Lưới Trang Phục (`ProductCard.tsx`)
- Khung thẻ ngoài: `clay-surface` với bo góc tròn lớn `--dp-radius-surface`.
- Khung ảnh trang phục: Đặt trong lòng **Inset Well** (`clay-inset-well`) bo góc tròn, tỉ lệ chuẩn 3:4.
- Badge tình trạng kho: Mini cushion màu hồng pastel hoặc bạc hà nổi bật.
- Cụm cấu trúc giá (Giá thuê vs Tiền cọc): Chuyển thành **Mini Comparison Shelf** dạng đệm phẳng dập viền nhẹ, phân tách rõ ràng hai mức giá.
- Nút *"Chọn ngày & Thuê ngay"*: Biến đổi thành `clay-pill-primary` hồng phấn, có phản hồi ấn lõm 180ms khi click.

### 4.4. Cửa Sổ Chi Tiết & Trang Sản Phẩm (`ProductDetailView.tsx` & `ProductQuickModal.tsx`)
- Khung xem ảnh chi tiết: Ảnh lớn nằm trọn trong hốc lõm 3D `clay-inset-well`. Dải thumbnail bên dưới là các ô tròn đệm mềm.
- **Hai Gói Thuê (Test vs Fes/Shoot):**
  - Chuyển thành hai **Horizontal Comparison Shelves** nằm ngang.
  - Gói được chọn sẽ sáng lên với đệm hồng hoặc oải hương dập nổi, có dấu tick tròn chìm (`recessed checkmark dot`).
- **Lịch Chọn Ngày Tương Tác (Schedule View):**
  - Bảng lịch đặt trong khay kem `clay-surface`.
  - Từng ô ngày là các khối lập phương con dẻo bo góc (`clay-pill` mini).
  - Trạng thái ngày nhận ("Nhận") và ngày trả ("Trả") dùng nền oải hương (`--dp-color-surface-compare`).
  - Ngày mặc chính ("Mặc") dùng nền hồng phấn (`--dp-color-accent`).
  - Ngày giặt sấy dùng nền vàng bơ (`--dp-color-surface-warm`).
- Đánh giá & Bình luận (`ProductReviews.tsx`): Các thẻ bình luận con nằm trong khay chung, avatar bo tròn mềm.

### 4.5. Giỏ Hàng & Trang Đặt Thuê (`CartDrawer.tsx` & `/checkout`)
- **Drawer Giỏ Hàng:**
  - Khay trượt bo cong tròn mép trái, bóng đổ xốp tạo cảm giác nổi hẳn trên trang web.
  - Thẻ từng món đồ trong giỏ dạng cushion riêng, nút tăng/giảm và nút xóa dạng pill tròn nhỏ lõm êm.
- **Trang Checkout (`/checkout`):**
  - Bố cục bất đối xứng: Cột trái chứa thông tin giao hàng & chọn ngày trong khay kem lớn (`clay-tray`), cột phải là bảng tóm tắt đơn hàng đệm hồng/oải hương.
  - Các ô nhập dữ liệu (Họ tên, SĐT, Địa chỉ, Ghi chú): Thiết kế dạng `clay-inset-well` với viền focus nổi bật 3px.
  - Nút thanh toán VNPay: Con nhộng `clay-pill-primary` cỡ lớn, ấn tượng và truyền tải độ tin cậy cao.

### 4.6. Trang Quản Trị Viên (Admin Dashboard - `/dashboard`)
- **Stats Bar (Hàng Thống Kê):** 5 khối đệm Pastel Cushions dập nổi độc lập:
  - Tổng kho: Cushion Hồng phấn (`--dp-color-accent`).
  - Đơn đang xử lý: Cushion Oải hương (`--dp-color-surface-compare`).
  - Chờ duyệt KYC: Cushion Vàng bơ (`--dp-color-surface-warm`).
  - Chờ duyệt hồ sơ: Cushion Xanh baby (`--dp-color-surface-cool`).
  - Đơn trễ hạn: Cushion Bạc hà / Cảnh báo.
- **Tab Navigation:** Thanh gạt con nhộng (Pill Segmented Control) trượt êm ái giữa 4 Tab nghiệp vụ.
- **Lưới Đơn Hàng & Modal Xử Lý:** Áp dụng toàn bộ `clay-surface` cho thẻ đơn hàng, modal chi tiết stepper dạng các hạt đất sét kết nối (Molded Beads).

### 4.7. Trang Cá Nhân, Đơn Hàng & Tra Cứu (`/profile`, `/profile/bookings`, `/tracking`)
- **Trang Profile:**
  - Thẻ thông tin cá nhân: `clay-surface` bo góc lớn, avatar tròn dập nổi 3D.
  - Badge trạng thái KYC: Đệm pastel dập nổi (Mint khi đã duyệt, Vàng khi chờ duyệt, Hồng khi từ chối).
- **Trang Theo Dõi Tiến Trình Đơn (`/profile/bookings`):**
  - Stepper 6 bước: Các nút bước tròn phồng 3D, đường nối dập chìm.
  - Khung tải ảnh kiểm tra unbox: Khung nét đứt bo tròn mềm kiểu đất sét.
- **Trang Tra Cứu Khách Vãng Lai (`/tracking`):** Khay tìm kiếm nổi bật giữa trang với nút tra cứu con nhộng dập nổi.

### 4.8. Widget Hộp Chat Nổi & Admin Chat Studio (`FloatingChatWidget.tsx` & `ChatStudio.tsx`)
- Nút bong bóng chat nổi: Hình cầu đất sét 3D mềm mại (`clay-pill rounded-full`) với hiệu ứng nảy nhẹ khi có tin nhắn mới.
- Cửa sổ chat: `clay-tray` bo góc cong lớn, thanh nhập tin nhắn dạng hốc chìm `clay-inset-well`.
- Bong bóng tin nhắn:
  - Khách hàng: Đệm hồng pastel (`--dp-color-accent`) với chữ mận đen rõ nét.
  - Shop/Admin: Đệm kem bề mặt (`--dp-color-surface`) với vệt sáng dập nổi 3D.

---

## 5. BẢO ĐẢM KHẢ NĂNG TIẾP CẬN & HIỆU SUẤT (A11Y & PERFORMANCE)

1. **Khả năng đọc (Legibility & Contrast):**
   - Tuyệt đối không dùng chữ trắng trên các nền pastel sáng (Mint, Vàng bơ, Kem, Hồng phấn).
   - Mọi văn bản trên nền pastel đều sử dụng `--dp-color-ink: #383139` hoặc `--dp-color-ink-secondary: #48404b`, đạt chứng chỉ WCAG 2.1 AA/AAA về độ tương phản.
2. **Khả năng điều hướng bàn phím (Keyboard Accessible & Focus Visible):**
   - Mọi nút bấm, link, ô input khi được focus qua phím Tab đều hiển thị viền nổi bật `--dp-border-focus-width: 3px` với màu viền riêng biệt không bị lẫn vào bóng đổ 3D.
3. **Tôn trọng tùy chọn Giảm chuyển động (Reduced-Motion):**
   - Tự động tắt toàn bộ `transform: translateY` và hiệu ứng nảy khi người dùng kích hoạt `prefers-reduced-motion: reduce`.
4. **Giữ nguyên 100% Cấu trúc dữ liệu & Nghiệp vụ:**
   - Không can thiệp logic state management (Zustand), gọi Supabase API, kiểm tra lịch trùng hay logic tính tiền.
   - Toàn bộ thay đổi chỉ giới hạn trong phạm vi class CSS, Tailwind config và biến CSS toàn cục.

---

## 6. LỘ TRÌNH THỰC HIỆN TỪNG BƯỚC (IMPLEMENTATION PHASES)

```mermaid
graph TD
    P1[Giai đoạn 1: Thiết lập Nền tảng Tokens & Font] --> P2[Giai đoạn 2: Nâng cấp Header, Navbar & Layout]
    P2 --> P3[Giai đoạn 3: Nâng cấp Trang Chủ, Hero & ProductCard]
    P3 --> P4[Giai đoạn 4: Nâng cấp Modal Chi Tiết, Lịch & Gói Thuê]
    P4 --> P5[Giai đoạn 5: Nâng cấp Giỏ Hàng, Checkout & Chat]
    P5 --> P6[Giai đoạn 6: Nâng cấp Profile, Tracking & Admin Dashboard]
    P6 --> P7[Giai đoạn 7: Kiểm Thử Giao Diện & Xác Minh Toàn Diện]
```

- **Bước 1 (Foundation):** Cập nhật `tailwind.config.ts`, `src/app/globals.css`, `src/app/layout.tsx` (Token biến CSS, font Instrument Sans, bộ lớp tiện ích clay-*).
- **Bước 2 (Navigation):** Cập nhật `Navbar.tsx`, `NavbarWithCart.tsx`, `ThemeToggle.tsx`, `ProfileDropdown.tsx`, `NotificationBell.tsx`.
- **Bước 3 (Homepage & Catalog):** Cập nhật `src/app/page.tsx`, `CatalogClient.tsx`, `ProductCard.tsx`.
- **Bước 4 (Product Detail & Booking):** Cập nhật `ProductDetailView.tsx`, `ProductQuickModal.tsx`, `ProductReviews.tsx`.
- **Bước 5 (Cart, Checkout & Chat):** Cập nhật `CartDrawer.tsx`, `src/app/(main)/checkout/page.tsx`, `FloatingChatWidget.tsx`.
- **Bước 6 (User & Admin):** Cập nhật `src/app/(main)/profile/page.tsx`, `src/app/(main)/tracking/page.tsx`, `src/app/(admin)/dashboard/page.tsx`, `ChatStudio.tsx`.
- **Bước 7 (Testing & Verification):** Chạy `npm run build` và kiểm thử trực quan trên giao diện đảm bảo không có bất kỳ lỗi hiển thị hay hồi quy nghiệp vụ nào.

---

*Tài liệu kế hoạch được phê duyệt và cập nhật chính thức vào `update.md`.*
