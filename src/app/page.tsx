/**
 * Homepage — Server Component
 * Fetch costumes từ Supabase thay vì mock-data tĩnh.
 * Fallback về mock-data nếu Supabase chưa được cấu hình.
 */
import React from 'react'
import { getCostumes, getUniqueSeries } from '@/lib/supabase/queries'
import { createClient } from '@/lib/supabase/server'
import { MOCK_COSTUMES } from '@/lib/mock-data'
import { NavbarWithCart } from '@/components/layout/NavbarWithCart'
import { CatalogClient } from '@/components/products/CatalogClient'

export default async function Home() {
  const supabase = await createClient()

  // Kiểm tra quyền Admin của user hiện tại
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let isAdmin = false
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single()
    isAdmin = Boolean(profile?.is_admin)
  }

  // Fetch real data; fallback to mock if Supabase not configured
  let costumes = await getCostumes()
  let seriesList = await getUniqueSeries()

  if (costumes.length === 0) {
    // Supabase chưa seed hoặc chưa config → dùng mock-data
    costumes = MOCK_COSTUMES
    seriesList = Array.from(new Set(MOCK_COSTUMES.map((c) => c.series)))
  }

  return (
    <div className="min-h-screen bg-[var(--dp-color-ground)] text-[var(--dp-color-ink)] flex flex-col font-sans pb-24 sm:pb-12 selection:bg-pink-400 selection:text-white">
      {/* Navigation + Cart Drawer */}
      <NavbarWithCart />

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 w-full flex-1 space-y-6 pt-4">
        {/* Claymorphism Hero: Large Pink Cushion with Molded Shapes */}
        <section className="clay-cushion-pink relative overflow-hidden p-6 sm:p-10 border border-white/80 dark:border-white/10">
          {/* Cluster of rounded abstract molded objects on the right */}
          <div className="absolute -right-6 -bottom-8 w-44 h-44 rounded-full clay-cushion-lavender opacity-80 pointer-events-none hidden sm:block" />
          <div className="absolute right-28 -top-10 w-36 h-36 rounded-3xl rotate-12 clay-cushion-mint opacity-80 pointer-events-none hidden sm:block" />
          <div className="absolute right-10 top-16 w-16 h-16 rounded-full clay-cushion-warm opacity-90 pointer-events-none hidden sm:block" />

          <div className="relative z-10 max-w-xl space-y-3.5">
            <div className="inline-flex items-center gap-2 clay-pill-secondary px-3.5 py-1.5 text-xs font-bold text-[#383139] dark:text-[#f5eef4]">
              <span>🌸</span>
              <span>Tiệm Cosplay Dễ Thương • Thuê Đồ Siêu Xinh</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#383139] dark:text-[#fce7f3] leading-[1.15]">
              Hóa thân thành waifu / husbando trong mơ của nàng ✨
            </h1>

            <p className="text-sm sm:text-base text-[#48404b] dark:text-[#f5d0e0] leading-relaxed font-medium">
              Trang phục gấm dệt cao cấp, phụ kiện và tóc giả tạo kiểu sẵn. Kiểm tra lịch trống
              trực tuyến không lo trùng ngày, bảo chứng hoàn cọc 100% minh bạch.
            </p>

            {/* Individual Supporting Fact Pastel Cushions */}
            <div className="flex flex-wrap gap-2.5 pt-2">
              <div className="clay-cushion-mint px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                <span>Chống trùng lịch</span>
              </div>
              <div className="clay-cushion-lavender px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-purple-600 dark:bg-purple-400" />
                <span>Buffer ngày giặt sấy</span>
              </div>
              <div className="clay-cushion-warm px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400" />
                <span>Cổng VNPay bảo mật</span>
              </div>
            </div>
          </div>
        </section>

        {/* Catalog: Search, Filter, Grid — Client-side interactivity inside Shared Cream Tray */}
        <CatalogClient costumes={costumes} seriesList={seriesList} />

        {/* Admin Quick Link (chỉ hiển thị khi là Admin) */}
        {isAdmin && (
          <div id="admin-preview" className="clay-cushion-lavender p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-600 animate-pulse"></span>
              <span className="text-xs font-black uppercase tracking-wider text-[#382c4f] dark:text-purple-200">
                Tài khoản Quản trị viên
              </span>
            </div>
            <a
              href="/dashboard"
              className="clay-pill-primary py-2 px-4 text-xs font-black uppercase tracking-wider transition-transform hover:scale-105"
            >
              Truy cập Bảng Điều Khiển Quản Trị ➔
            </a>
          </div>
        )}
      </main>

      {/* Footer in a shared cream tray */}
      <footer className="mt-12 clay-tray py-8 px-6 text-center text-xs text-[var(--dp-color-ink-secondary)] max-w-5xl mx-auto w-full space-y-2">
        <p className="font-bold text-[var(--dp-color-ink)]">
          CosRent • Nền tảng Cho Thuê Trang Phục Cosplay Chuyên Nghiệp
        </p>
        <p className="font-medium">
          Tuân thủ nguyên tắc chống trùng lịch (Double Booking Prevention), tách biệt tiền cọc và
          tiền thuê minh bạch.
        </p>
      </footer>
    </div>
  )
}
