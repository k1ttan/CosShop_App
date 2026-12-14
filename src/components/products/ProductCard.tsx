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
      className="group cursor-pointer clay-surface clay-surface-interactive rounded-surface overflow-hidden flex flex-col justify-between transition-all duration-200"
    >
      <div>
        <div className="p-2.5 sm:p-3 pb-0">
          <div className="relative aspect-[3/4] w-full overflow-hidden clay-media-frame rounded-media">
            <SmartImage
              src={costume.image_urls[0]}
              alt={costume.name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-contain p-1 group-hover:scale-[1.03] transition-transform duration-300"
            />

            <div className="absolute top-2 right-2">
              <span className="clay-cushion-pink rounded-media text-[10px] font-bold px-2 py-0.5 shadow-sm">
                {costume.quantity > 0 ? `${costume.quantity} bộ` : 'Hết'}
              </span>
            </div>
          </div>
        </div>

        <div className="p-3 sm:p-3.5 space-y-2">
          <div>
            <span className="text-[11px] font-bold text-[var(--dp-color-accent)] tracking-wide block uppercase truncate">
              {costume.series}
            </span>
            <h3 className="font-bold text-[var(--dp-color-ink)] text-base leading-tight line-clamp-1">
              {costume.character}
            </h3>
            <p className="text-xs text-[var(--dp-color-ink-secondary)] line-clamp-1 font-medium mt-0.5">
              {costume.name}
            </p>
          </div>

          <div className="clay-cushion-lavender px-3 py-2 rounded-control flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold text-[var(--dp-color-ink)] dark:text-purple-200">
              {formatVND(costume.rent_price_per_day)}
              <span className="text-[10px] font-medium text-[var(--dp-color-ink-secondary)]">/ngày</span>
            </span>
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
              Cọc {formatVND(costume.deposit_price)}
            </span>
          </div>
        </div>
      </div>

      <div className="p-3 sm:p-3.5 pt-0">
        <button
          disabled={!isAvailable}
          className={`w-full py-2.5 px-3 rounded-control text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            isAvailable
              ? 'clay-pill-primary cursor-pointer'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
          }`}
        >
          <span>{isAvailable ? 'Thuê ngay' : 'Đang bận'}</span>
        </button>
      </div>
    </div>
  )
})
