'use client'

import React, { memo } from 'react'
import { SmartImage } from '@/components/ui/SmartImage'
import type { Costume } from '@/types/database'
import { formatVND } from '@/lib/utils/helpers'

interface ProductCardProps {
  costume: Costume
  onSelect: (costume: Costume) => void
}

export const ProductCard = memo(function ProductCard({ costume, onSelect }: ProductCardProps) {
  const isAvailable = costume.status === 'available'

  return (
    <div
      onClick={() => onSelect(costume)}
      className="group cursor-pointer clay-surface rounded-surface overflow-hidden flex flex-col justify-between hover:scale-[1.015] transition-all duration-200"
    >
      <div>
        {/* Editorial Image inside Rounded Inset Well */}
        <div className="p-2 sm:p-2.5 pb-0">
          <div className="relative aspect-[3/4] w-full overflow-hidden clay-inset-well rounded-2xl">
            <SmartImage
              src={costume.image_urls[0]}
              alt={costume.name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-65 group-hover:opacity-75 transition-opacity" />

            {/* Badges on top */}
            <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
              {costume.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="clay-pill-secondary text-[var(--dp-color-ink)] text-[10px] font-bold px-2 py-0.5"
                >
                  #{tag}
                </span>
              ))}
            </div>

            {/* Quantity Badge on top right */}
            <div className="absolute top-2.5 right-2.5">
              <span className="clay-cushion-pink text-[10px] font-bold px-2.5 py-0.5 shadow-sm">
                Kho: {costume.quantity} bộ ✨
              </span>
            </div>

            {/* Series badge at bottom of photo */}
            <div className="absolute bottom-2.5 left-2.5 right-2.5">
              <span className="text-[11px] font-bold text-pink-200 tracking-wide block uppercase drop-shadow-md">
                {costume.series}
              </span>
              <h3 className="font-bold text-white text-base leading-tight drop-shadow-md line-clamp-1">
                {costume.character}
              </h3>
            </div>
          </div>
        </div>

        {/* Content details */}
        <div className="p-3 sm:p-3.5 space-y-2.5">
          <p className="text-xs text-[var(--dp-color-ink)] line-clamp-1 font-bold">
            {costume.name}
          </p>

          {/* Separated Price Structure: Mini Comparison Shelf */}
          <div className="clay-cushion-lavender p-2.5 rounded-2xl space-y-1">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] text-[var(--dp-color-ink-secondary)] font-bold">Giá thuê:</span>
              <span className="text-sm font-bold text-[var(--dp-color-ink)] dark:text-purple-200 font-sans">
                {formatVND(costume.rent_price_per_day)}
                <span className="text-[10px] font-semibold text-[var(--dp-color-ink-secondary)]">/ngày</span>
              </span>
            </div>

            <div className="flex items-baseline justify-between border-t border-purple-300/40 dark:border-purple-700/40 pt-1">
              <span className="text-[10px] text-[var(--dp-color-ink-secondary)] font-bold">Cọc (hoàn lại):</span>
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {formatVND(costume.deposit_price)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Booking Action Button */}
      <div className="p-3 sm:p-3.5 pt-0">
        <button
          disabled={!isAvailable}
          className={`w-full py-2.5 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            isAvailable
              ? 'clay-pill-primary cursor-pointer'
              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed'
          }`}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>{isAvailable ? 'Chọn ngày & Thuê ngay' : 'Đang bận'}</span>
        </button>
      </div>
    </div>
  )
})
