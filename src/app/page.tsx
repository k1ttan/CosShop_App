import React from 'react'
import { getCostumes } from '@/lib/supabase/queries'
import { createClient } from '@/lib/supabase/server'
import { MOCK_COSTUMES } from '@/lib/mock-data'
import { NavbarWithCart } from '@/components/layout/NavbarWithCart'
import { CatalogClient } from '@/components/products/CatalogClient'

export default async function Home() {
  const supabase = await createClient()

  // Fetch user & costumes song song; suy ra seriesList trực tiếp để giảm 1 truy vấn DB
  const [{ data: { user } }, dbCostumes] = await Promise.all([
    supabase.auth.getUser(),
    getCostumes(),
  ])

  let isAdmin = false
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .maybeSingle()
    isAdmin = Boolean(profile?.is_admin)
  }

  const costumes = dbCostumes.length > 0 ? dbCostumes : MOCK_COSTUMES
  const seriesList = Array.from(new Set(costumes.map((c) => c.series))).sort()

  return (
    <div className="min-h-screen bg-[var(--dp-color-ground)] text-[var(--dp-color-ink)] flex flex-col font-sans pb-24 sm:pb-12 selection:bg-pink-400 selection:text-white">
      <NavbarWithCart />

      <main className="max-w-5xl mx-auto px-4 w-full flex-1 space-y-5 pt-4">
        {/* Minimal Claymorphism Hero */}
        <section className="clay-cushion-pink relative overflow-hidden p-5 sm:p-8 border border-[var(--dp-color-border)]">
          <div className="absolute -right-6 -bottom-8 w-40 h-40 rounded-full clay-cushion-lavender opacity-40 pointer-events-none hidden sm:block" />
          <div className="absolute right-24 -top-10 w-32 h-32 rounded-surface rotate-12 clay-cushion-mint opacity-40 pointer-events-none hidden sm:block" />

          <div className="relative z-10 max-w-xl space-y-3">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#3b0f26] dark:text-[#fce7f3] leading-[1.2]">
              Thuê trang phục cosplay chuẩn đẹp ✨
            </h1>

            <div className="flex flex-wrap gap-2">
              <span className="clay-cushion-mint rounded-control px-3 py-1 text-xs font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                <span>Chống trùng lịch</span>
              </span>
              <span className="clay-cushion-lavender rounded-control px-3 py-1 text-xs font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-purple-600 dark:bg-purple-400" />
                <span>Giặt sấy 3 ngày</span>
              </span>
              <span className="clay-cushion-warm rounded-control px-3 py-1 text-xs font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400" />
                <span>Hoàn cọc 100%</span>
              </span>
            </div>
          </div>
        </section>

        <CatalogClient costumes={costumes} seriesList={seriesList} />

        {isAdmin && (
          <div id="admin-preview" className="clay-cushion-lavender p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#382c4f] dark:text-purple-200">
              Quản trị viên
            </span>
            <a
              href="/dashboard"
              className="clay-pill-primary py-2 px-4 text-xs font-bold uppercase tracking-wider"
            >
              Vào Dashboard ➔
            </a>
          </div>
        )}
      </main>

      <footer className="mt-10 clay-tray py-4 px-6 text-center text-xs text-[var(--dp-color-ink-secondary)] max-w-5xl mx-auto w-full">
        <span className="font-bold text-[var(--dp-color-ink)]">CosRent</span> • Cho thuê trang phục cosplay
      </footer>
    </div>
  )
}
