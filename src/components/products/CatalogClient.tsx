'use client'

import React, { useState, useMemo, useCallback } from 'react'
import dynamic from 'next/dynamic'
import type { Costume } from '@/types/database'
import { ProductCard } from '@/components/products/ProductCard'

const ProductQuickModal = dynamic(
  () => import('@/components/products/ProductQuickModal').then((m) => m.ProductQuickModal),
  { ssr: false }
)

interface CatalogClientProps {
  costumes: Costume[]
  seriesList: string[]
}

export function CatalogClient({ costumes, seriesList }: CatalogClientProps) {
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCostume, setActiveCostume] = useState<Costume | null>(null)

  // Build search index once
  const searchableList = useMemo(
    () =>
      costumes.map((c) => ({
        costume: c,
        searchText: `${c.character} ${c.series} ${c.name}`.toLocaleLowerCase('vi'),
      })),
    [costumes]
  )


  // Đếm số lượng trang phục cho từng series
  const seriesCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    costumes.forEach((c) => {
      counts[c.series] = (counts[c.series] || 0) + 1
    })
    return counts
  }, [costumes])

  // Lấy top series có nhiều trang phục nhất (hot nhất)
  const hotSeries = useMemo(() => {
    return [...seriesList]
      .sort((a, b) => (seriesCounts[b] || 0) - (seriesCounts[a] || 0))
      .slice(0, 5)
  }, [seriesList, seriesCounts])

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
  const [modalSearch, setModalSearch] = useState('')

  const modalFilteredSeries = useMemo(() => {
    if (!modalSearch.trim()) return seriesList
    const q = modalSearch.toLowerCase()
    return seriesList.filter((s) => s.toLowerCase().includes(q))
  }, [seriesList, modalSearch])

  // Check xem category hiện tại có nằm ngoài top hot không
  const isSelectedOutOfTop = selectedCategory !== 'all' && !hotSeries.includes(selectedCategory)

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('vi')

  const filtered = useMemo(
    () =>
      searchableList
        .filter(({ costume, searchText }) => {
          const matchCat = selectedCategory === 'all' || costume.series === selectedCategory
          return matchCat && (!normalizedQuery || searchText.includes(normalizedQuery))
        })
        .map(({ costume }) => costume),
    [searchableList, selectedCategory, normalizedQuery]
  )

  const selectCostume = useCallback((c: Costume) => setActiveCostume(c), [])
  const closeBooking = useCallback(() => setActiveCostume(null), [])

  return (
    <>

      {/* Search Bar & Filters inside Clay Container */}
      <section className="space-y-4">
        <div className="relative">
          <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-base">
            🔍
          </span>
          <input
            id="search-input"
            type="text"
            placeholder="Tìm kiếm nhân vật, anime, game (ví dụ: Raiden, Frieren, Hu Tao, Kimetsu)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3.5 clay-inset-well rounded-full text-xs sm:text-sm text-[var(--dp-color-ink)] placeholder-[var(--dp-color-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--dp-color-accent)] font-medium transition-all"
          />
        </div>

        {/* Category Filter Chips & View All Popup Button */}
        <div className="flex items-center gap-2.5">
          {/* Scrollable chip container with hidden scrollbar */}
          <div className="flex-1 flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
            {/* Tất cả */}
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-transform cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'clay-pill-primary scale-105'
                  : 'clay-pill-secondary hover:scale-105'
              }`}
            >
              🌸 Tất cả
            </button>

            {/* Hot Series Chips */}
            {hotSeries.map((series) => (
              <button
                key={series}
                onClick={() => setSelectedCategory(series)}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-transform cursor-pointer shrink-0 ${
                  selectedCategory === series
                    ? 'clay-pill-primary scale-105'
                    : 'clay-pill-secondary hover:scale-105'
                }`}
              >
                🔥 {series}
                {seriesCounts[series] ? (
                  <span className="ml-1 text-[10px] opacity-75">({seriesCounts[series]})</span>
                ) : null}
              </button>
            ))}

            {/* If currently selected series is not in top hot, show it explicitly */}
            {isSelectedOutOfTop && (
              <button
                onClick={() => setSelectedCategory(selectedCategory)}
                className="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap clay-pill-primary scale-105 shrink-0"
              >
                ✨ {selectedCategory}
              </button>
            )}
          </div>

          {/* Button to open Category Popup Modal */}
          <button
            onClick={() => {
              setModalSearch('')
              setIsCategoryModalOpen(true)
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 clay-pill-secondary hover:scale-105 transition-transform cursor-pointer"
            title="Xem tất cả danh mục"
          >
            <span>📂 Danh mục</span>
            <span className="clay-cushion-pink px-2 py-0.5 rounded-full text-[10px] font-black">
              {seriesList.length}
            </span>
          </button>
        </div>
      </section>

      {/* Category Modal / Popup */}
      {isCategoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setIsCategoryModalOpen(false)}
        >
          <div
            className="w-full max-w-lg clay-tray overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-white/60 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">🌸</span>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-[var(--dp-color-ink)]">
                    Chọn Danh Mục / Series
                  </h3>
                  <p className="text-[11px] text-[var(--dp-color-ink-secondary)] font-medium">
                    Tổng cộng {seriesList.length} bộ anime, game có sẵn
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCategoryModalOpen(false)}
                className="w-8 h-8 rounded-full clay-pill-secondary flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Quick Filter Search in Modal */}
            <div className="p-4 border-b border-white/60 dark:border-white/10 bg-black/5 dark:bg-white/5">
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-[var(--dp-color-accent)] text-xs">
                  🔍
                </span>
                <input
                  type="text"
                  placeholder="Tìm tên series anime / game..."
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-full clay-inset-well text-xs text-[var(--dp-color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--dp-color-accent)] font-medium"
                />
              </div>
            </div>

            {/* Category Grid */}
            <div className="p-4 overflow-y-auto space-y-4 max-h-[55vh] scrollbar-none">
              {/* Tất cả option */}
              <div>
                <button
                  onClick={() => {
                    setSelectedCategory('all')
                    setIsCategoryModalOpen(false)
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl flex items-center justify-between transition-all cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'clay-pill-primary shadow-sm'
                      : 'clay-surface hover:scale-[1.01]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">🌸</span>
                    <span className="text-xs sm:text-sm font-bold text-[var(--dp-color-ink)]">
                      Tất cả trang phục
                    </span>
                  </div>
                  <span className="text-xs font-bold text-[var(--dp-color-accent)]">
                    {costumes.length} bộ
                  </span>
                </button>
              </div>

              {/* Grid of Series */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-[var(--dp-color-ink-secondary)] uppercase tracking-wider">
                  Danh sách Series ({modalFilteredSeries.length})
                </p>
                {modalFilteredSeries.length === 0 ? (
                  <div className="text-center py-6 text-xs text-[var(--dp-color-ink-secondary)] font-medium">
                    Không tìm thấy series nào phù hợp với &quot;{modalSearch}&quot;
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {modalFilteredSeries.map((series) => {
                      const isSelected = selectedCategory === series
                      const isHot = hotSeries.includes(series)
                      const count = seriesCounts[series] || 0
                      return (
                        <button
                          key={series}
                          onClick={() => {
                            setSelectedCategory(series)
                            setIsCategoryModalOpen(false)
                          }}
                          className={`p-3 rounded-2xl text-left transition-all flex items-center justify-between group cursor-pointer ${
                            isSelected
                              ? 'clay-pill-primary shadow-sm'
                              : 'clay-surface hover:scale-[1.01]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 pr-2">
                            <span className="text-xs shrink-0">
                              {isHot ? '🔥' : '✨'}
                            </span>
                            <span className="text-xs text-[var(--dp-color-ink)] truncate font-semibold">
                              {series}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                              isSelected
                                ? 'bg-black/20 text-[var(--dp-color-ink)]'
                                : 'clay-inset-well text-[var(--dp-color-ink-secondary)]'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-white/60 dark:border-white/10 flex justify-end">
              <button
                onClick={() => setIsCategoryModalOpen(false)}
                className="px-5 py-2 clay-pill-primary text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Grid */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--dp-color-ink)]">
            Trang phục sẵn sàng thuê ({filtered.length})
          </h2>
          <span className="text-xs text-[var(--dp-color-ink-secondary)] font-medium">Bấm để chọn ngày & xem giá</span>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-16 clay-surface p-6">
            <span className="text-4xl block mb-2">🔍</span>
            <p className="text-sm font-bold text-[var(--dp-color-ink)]">
              Không tìm thấy trang phục phù hợp
            </p>
            <p className="text-xs text-[var(--dp-color-ink-secondary)] mt-1 font-medium">
              Hãy thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc series.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-6">
            {filtered.map((costume) => (
              <ProductCard key={costume.id} costume={costume} onSelect={selectCostume} />
            ))}
          </div>
        )}
      </section>

      {/* Quick View Modal */}
      {activeCostume && (
        <ProductQuickModal
          costume={activeCostume}
          onClose={closeBooking}
        />
      )}
    </>
  )
}
