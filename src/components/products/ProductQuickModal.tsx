'use client'

import React, { useState } from 'react'
import { SmartImage } from '@/components/ui/SmartImage'
import Link from 'next/link'
import { Costume } from '@/types/database'
import { formatVND, getUnitRentPrice } from '@/lib/utils/helpers'

interface ProductQuickModalProps {
  costume: Costume | null
  onClose: () => void
}

export function ProductQuickModal({ costume, onClose }: ProductQuickModalProps) {
  const [activeImgIndex, setActiveImgIndex] = useState(0)

  if (!costume) return null

  const images = costume.image_urls && costume.image_urls.length > 0
    ? costume.image_urls
    : ['https://images.unsplash.com/photo-1578632767115-351597cf2477?w=800']

  const testPrice = getUnitRentPrice(costume, 'test')
  const fesPrice = getUnitRentPrice(costume, 'fes')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="clay-tray max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-200 relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-control clay-pill-secondary flex items-center justify-center text-sm font-bold cursor-pointer"
          title="Đóng (Esc)"
        >
          ✕
        </button>

        <div className="relative aspect-[4/3] w-full rounded-media overflow-hidden clay-media-frame">
          <SmartImage
            src={images[activeImgIndex] || images[0]}
            alt={costume.name}
            fill
            priority
            className="object-contain p-1"
          />

          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 z-10">
            <span className="clay-cushion-pink rounded-media text-[10px] font-bold px-2.5 py-0.5">
              {costume.series}
            </span>
            {costume.brand && (
              <span className="clay-cushion-lavender rounded-media text-[10px] font-bold px-2.5 py-0.5">
                {costume.brand}
              </span>
            )}
          </div>

          {images.length > 1 && (
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 bg-slate-900/70 backdrop-blur-sm px-2.5 py-1 rounded-control z-10">
              {images.slice(0, 4).map((_, idx) => (
                <button
                  key={idx}
                  onClick={(e) => {
                    e.stopPropagation()
                    setActiveImgIndex(idx)
                  }}
                  className={`h-2 rounded-control transition-all cursor-pointer ${
                    idx === activeImgIndex ? 'bg-pink-400 w-4' : 'bg-white/60 w-2 hover:bg-white'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div>
            <h3 className="font-bold text-lg text-[var(--dp-color-ink)] leading-tight">
              {costume.character}
            </h3>
            <p className="text-xs text-[var(--dp-color-ink-secondary)] font-medium truncate mt-0.5">
              {costume.name}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-control clay-cushion-lavender">
              <span className="text-[11px] font-semibold text-[var(--dp-color-ink-secondary)] block">
                Test nhà
              </span>
              <span className="text-sm font-bold text-[var(--dp-color-ink)] dark:text-purple-200">
                {formatVND(testPrice)}
              </span>
              <span className="text-[10px] text-[var(--dp-color-ink-secondary)]">/ngày</span>
            </div>

            <div className="p-3 rounded-control clay-cushion-pink">
              <span className="text-[11px] font-semibold text-[#4a122e] dark:text-pink-200 block">
                Đi Fes
              </span>
              <span className="text-sm font-bold text-[#4a122e] dark:text-pink-100">
                {formatVND(fesPrice)}
              </span>
              <span className="text-[10px] text-[#6b2146] dark:text-pink-200">/ngày</span>
            </div>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-control clay-surface text-xs">
            <div>
              <span className="text-[11px] text-[var(--dp-color-ink-secondary)] font-semibold mr-1.5">Cọc:</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {formatVND(costume.deposit_price)}
              </span>
            </div>
            <span className="font-bold text-[var(--dp-color-ink)]">
              {costume.quantity > 0 ? `Còn ${costume.quantity} bộ` : 'Hết đồ'}
            </span>
          </div>
        </div>

        <Link
          href={`/products/${costume.id}`}
          onClick={onClose}
          className="w-full py-3 px-4 clay-pill-primary text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Xem chi tiết ➔</span>
        </Link>
      </div>
    </div>
  )
}
