'use client'

import React, { useState } from 'react'
import { SmartImage } from '@/components/ui/SmartImage'
import Link from 'next/link'
import { Costume } from '@/types/database'
import { formatVND } from '@/lib/utils/helpers'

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

  const testPrice = costume.rent_price_per_day
  const fesPrice = costume.rent_price_fes ?? (Math.round((testPrice * 1.4) / 10000) * 10000)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="clay-tray max-w-md w-full p-5 space-y-4 animate-in zoom-in-95 duration-200 relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nút đóng */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full clay-pill-secondary flex items-center justify-center text-sm font-bold cursor-pointer"
          title="Đóng (Esc)"
        >
          ✕
        </button>

        {/* Khung ảnh gọn gàng trong Inset Well */}
        <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden clay-inset-well">
          <SmartImage
            src={images[activeImgIndex] || images[0]}
            alt={costume.name}
            fill
            priority
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />

          {/* Badges trên ảnh */}
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-10">
            <span className="clay-cushion-pink text-[10px] font-bold px-2.5 py-0.5">
              🌸 {costume.series}
            </span>
            {costume.brand && (
              <span className="clay-pill-secondary text-[10px] font-bold px-2 py-0.5">
                🏷️ {costume.brand}
              </span>
            )}
          </div>

          <div className="absolute bottom-3 left-3 right-3 text-white">
            <h3 className="font-bold text-lg leading-tight drop-shadow-md">
              {costume.character}
            </h3>
            <p className="text-xs text-pink-100 font-medium truncate drop-shadow-sm mt-0.5">
              {costume.name}
            </p>
          </div>

          {/* Mini slider dots nếu có nhiều ảnh */}
          {images.length > 1 && (
            <div className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-black/40 backdrop-blur-xs px-2 py-1 rounded-full z-10">
              {images.slice(0, 4).map((_, idx) => (
                <button
                  key={idx}
                  onClick={(e) => {
                    e.stopPropagation()
                    setActiveImgIndex(idx)
                  }}
                  className={`w-2 h-2 rounded-full transition-all ${
                    idx === activeImgIndex ? 'bg-[var(--dp-color-accent)] w-4' : 'bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Bảng tóm tắt giá & kho dạng Clay Shelves */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {/* Giá Test */}
            <div className="p-3 rounded-2xl clay-cushion-lavender">
              <span className="text-[10px] font-bold text-[var(--dp-color-ink-secondary)] block">
                🏠 Mặc Test (trong nhà):
              </span>
              <span className="text-sm font-bold text-[var(--dp-color-ink)] dark:text-purple-200">
                {formatVND(testPrice)}
              </span>
              <span className="text-[10px] text-[var(--dp-color-ink-secondary)] font-medium">/ngày</span>
            </div>

            {/* Giá Fes */}
            <div className="p-3 rounded-2xl clay-cushion-pink">
              <span className="text-[10px] font-bold text-[#383139] dark:text-pink-200 block">
                🎪 Đi Fes / Shoot:
              </span>
              <span className="text-sm font-bold text-[#383139] dark:text-pink-100">
                {formatVND(fesPrice)}
              </span>
              <span className="text-[10px] text-[#48404b] dark:text-pink-200 font-medium">/ngày</span>
            </div>
          </div>

          {/* Thông tin Cọc và Tình trạng kho */}
          <div className="flex items-center justify-between p-3 rounded-2xl clay-surface text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-emerald-500">🛡️</span>
              <div>
                <span className="text-[10px] text-[var(--dp-color-ink-secondary)] font-bold block">Cọc bảo chứng:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {formatVND(costume.deposit_price)}
                </span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] text-[var(--dp-color-ink-secondary)] font-bold block">Tình trạng kho:</span>
              <span className="font-bold text-[var(--dp-color-ink)]">
                {costume.quantity > 0 ? `Sẵn sàng (${costume.quantity} bộ)` : 'Hết đồ'}
              </span>
            </div>
          </div>
        </div>

        {/* Nút hành động duy nhất: Xem chi tiết & Đặt thuê ➔ */}
        <div className="pt-1">
          <Link
            href={`/products/${costume.id}`}
            onClick={onClose}
            className="w-full py-3.5 px-4 clay-pill-primary text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Xem chi tiết & Đặt thuê</span>
            <span className="text-base">➔</span>
          </Link>
          <p className="text-[11px] text-[var(--dp-color-ink-secondary)] text-center font-medium mt-2">
            ✨ Xem mô tả, phụ kiện, lịch trống và đánh giá tại trang chi tiết
          </p>
        </div>
      </div>
    </div>
  )
}
