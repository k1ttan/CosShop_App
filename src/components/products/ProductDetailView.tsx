'use client'

import React, { useState, useCallback, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SmartImage } from '@/components/ui/SmartImage'
import type { Costume, ReviewWithAuthor } from '@/types/database'
import { formatVND, getUnitRentPrice } from '@/lib/utils/helpers'
import { useCartStore } from '@/store/useCartStore'
import { useChatStore } from '@/store/useChatStore'
import { ScheduleView, BookingInterval } from '@/components/booking/ScheduleView'
import { ProductReviews } from './ProductReviews'

interface ProductDetailViewProps {
  costume: Costume
  initialBookings: BookingInterval[]
  initialReviews: ReviewWithAuthor[]
  canReview: boolean
  reviewReason?: string
  isLoggedIn: boolean
}

export function ProductDetailView({
  costume,
  initialBookings,
  initialReviews,
  canReview,
  reviewReason,
  isLoggedIn,
}: ProductDetailViewProps) {
  const router = useRouter()
  const addItem = useCartStore((state) => state.addItem)

  const [activeImgIndex, setActiveImgIndex] = useState(0)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  const [selectedRentalType, setSelectedRentalType] = useState<'test' | 'fes'>('fes')
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [showSchedule, setShowSchedule] = useState(true)

  const images = costume.image_urls && costume.image_urls.length > 0
    ? costume.image_urls
    : ['https://images.unsplash.com/photo-1578632767115-351597cf2477?w=800']

  const testPrice = getUnitRentPrice(costume, 'test')
  const fesPrice = getUnitRentPrice(costume, 'fes')
  const currentDailyPrice = selectedRentalType === 'test' ? testPrice : fesPrice
  const effectiveBufferDays = Math.max(3, costume.buffer_days ?? 3)

  // Lightbox key controls
  const handleNextImage = useCallback(() => {
    setActiveImgIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1))
  }, [images.length])

  const handlePrevImage = useCallback(() => {
    setActiveImgIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1))
  }, [images.length])

  useEffect(() => {
    if (!isLightboxOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLightboxOpen(false)
      if (e.key === 'ArrowRight') handleNextImage()
      if (e.key === 'ArrowLeft') handlePrevImage()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isLightboxOpen, handleNextImage, handlePrevImage])

  const triggerToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  // Thêm vào giỏ hàng
  const handleAddToCart = () => {
    addItem({
      costume,
      rentalType: selectedRentalType,
      startDate: '',
      endDate: '',
      rentalDays: 1,
      totalRentFee: currentDailyPrice,
      depositFee: costume.deposit_price,
      shippingMethod: 'self_pickup',
      shippingFee: 0,
    })
    triggerToast('Đã thêm trang phục vào giỏ hàng thành công! 🌸')
  }

  // Đặt thuê ngay (chuyển sang trang /checkout)
  const handleRentNow = () => {
    // Đảm bảo item có trong giỏ hàng
    addItem({
      costume,
      rentalType: selectedRentalType,
      startDate: '',
      endDate: '',
      rentalDays: 1,
      totalRentFee: currentDailyPrice,
      depositFee: costume.deposit_price,
      shippingMethod: 'self_pickup',
      shippingFee: 0,
    })
    router.push(`/checkout?costumeId=${costume.id}&rentalType=${selectedRentalType}`)
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-4 z-50 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 px-4 py-3 rounded-2xl shadow-2xl text-xs font-black flex items-center gap-2 border border-zinc-700 animate-in slide-in-from-top duration-300">
          <span className="text-emerald-400">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb Navigation */}
      <nav className="flex items-center gap-2 text-xs font-semibold text-[var(--dp-color-ink-secondary)] pt-2">
        <Link href="/" className="hover:text-[var(--dp-color-accent)] transition-colors flex items-center gap-1">
          <span>🏠</span>
          <span>Trang chủ</span>
        </Link>
        <span>/</span>
        <span className="clay-cushion-pink px-2.5 py-0.5 rounded-control text-[11px] font-bold">{costume.series}</span>
        <span>/</span>
        <span className="text-[var(--dp-color-ink)] font-bold truncate max-w-[200px]">
          {costume.character}
        </span>
      </nav>

      {/* MAIN TOP SECTION: 2 COLUMNS (GALLERY & DETAILS/BUY) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* CỘT TRÁI (6/12): GALLERY ẢNH */}
        <div className="lg:col-span-6 space-y-3">
          {/* Main big preview in Matte Media Frame */}
          <div
            onClick={() => setIsLightboxOpen(true)}
            className="relative aspect-[4/3] sm:aspect-[1/1] w-full rounded-media overflow-hidden clay-media-frame cursor-zoom-in group"
            title="Bấm để phóng to ảnh xem chi tiết"
          >
            <SmartImage
              src={images[activeImgIndex]}
              alt={costume.name}
              fill
              priority
              className="object-contain p-1.5 group-hover:scale-[1.02] transition-transform duration-300"
            />

            {/* Indicator Phóng to */}
            <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 rounded-control clay-pill-secondary text-xs font-bold pointer-events-none">
              <span>🔍 Phóng to</span>
              <span className="opacity-70">
                ({activeImgIndex + 1}/{images.length})
              </span>
            </div>

            {/* Mũi tên qua lại */}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handlePrevImage()
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-control clay-pill-secondary flex items-center justify-center text-xl font-bold cursor-pointer"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleNextImage()
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-control clay-pill-secondary flex items-center justify-center text-xl font-bold cursor-pointer"
                >
                  ›
                </button>
              </>
            )}
          </div>

          {/* Dải thumbnail */}
          {images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto p-2 rounded-control clay-tray scrollbar-none">
              {images.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImgIndex(idx)}
                  className={`relative w-20 h-20 shrink-0 rounded-media overflow-hidden clay-media-frame transition-all cursor-pointer ${
                    idx === activeImgIndex
                      ? 'ring-2 ring-[#db2777] shadow-md'
                      : 'opacity-70 hover:opacity-100 hover:border-slate-400'
                  }`}
                >
                  <SmartImage src={imgUrl} alt={`Thumb ${idx + 1}`} fill className="object-contain p-0.5" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* CỘT PHẢI (6/12): THÔNG TIN GIÁ & ĐẶT HÀNG */}
        <div className="lg:col-span-6 space-y-5">
          {/* Header Info */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider clay-cushion-pink rounded-control px-3.5 py-1">
                🌸 {costume.series}
              </span>
              {costume.brand ? (
                <span className="text-xs font-bold clay-cushion-lavender rounded-control px-3.5 py-1">
                  🏷️ Hãng: {costume.brand}
                </span>
              ) : null}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--dp-color-ink)] leading-tight tracking-tight">
              {costume.character}
            </h1>
            <p className="text-sm font-medium text-[var(--dp-color-ink-secondary)] leading-relaxed">
              {costume.name}
            </p>
          </div>

          {/* CHỌN GÓI THUÊ: TEST VS FES (COMPARISON SHELVES) */}
          <div className="clay-tray p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--dp-color-ink)]">
                Gói thuê
              </span>
              <span className="text-[11px] font-medium text-[var(--dp-color-ink-secondary)]">
                Test tiết kiệm ~40%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Gói Test */}
              <button
                type="button"
                onClick={() => setSelectedRentalType('test')}
                className={`p-4 rounded-control text-left transition-all relative cursor-pointer ${
                  selectedRentalType === 'test'
                    ? 'clay-cushion-pink ring-2 ring-[#db2777] shadow-md'
                    : 'clay-surface hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-[var(--dp-color-ink)]">
                    Test nhà
                  </span>
                  {selectedRentalType === 'test' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-control bg-[#db2777] text-white">
                      ✓ Chọn
                    </span>
                  )}
                </div>
                <div className="text-xl font-bold text-[var(--dp-color-ink)]">
                  {formatVND(testPrice)}
                  <span className="text-xs font-medium opacity-70 ml-1">/ngày</span>
                </div>
                <p className="text-[11px] text-[var(--dp-color-ink-secondary)] font-medium mt-1">
                  Thử đồ, chụp tại nhà
                </p>
              </button>

              {/* Gói Fes */}
              <button
                type="button"
                onClick={() => setSelectedRentalType('fes')}
                className={`p-4 rounded-control text-left transition-all relative cursor-pointer ${
                  selectedRentalType === 'fes'
                    ? 'clay-cushion-lavender ring-2 ring-[#db2777] shadow-md'
                    : 'clay-surface hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-[var(--dp-color-ink)]">
                    Đi Fes · Shoot
                  </span>
                  {selectedRentalType === 'fes' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-control bg-[#db2777] text-white">
                      ✓ Chọn
                    </span>
                  )}
                </div>
                <div className="text-xl font-bold text-[var(--dp-color-ink)]">
                  {formatVND(fesPrice)}
                  <span className="text-xs font-medium opacity-70 ml-1">/ngày</span>
                </div>
                <p className="text-[11px] text-[var(--dp-color-ink-secondary)] font-medium mt-1">
                  Sự kiện, studio, ngoại cảnh
                </p>
              </button>
            </div>

            {/* Chi tiết cọc & Kho */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-control clay-surface">
                <span className="text-[11px] font-semibold text-[var(--dp-color-ink-secondary)] block">
                  Cọc (hoàn 100%)
                </span>
                <span className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                  {formatVND(costume.deposit_price)}
                </span>
              </div>

              <div className="p-3.5 rounded-control clay-surface">
                <span className="text-[11px] font-semibold text-[var(--dp-color-ink-secondary)] block">
                  Tình trạng kho
                </span>
                <span className="text-sm font-bold text-[var(--dp-color-ink)] block mt-0.5">
                  Kho: {costume.quantity} bộ · Đệm {effectiveBufferDays} ngày
                </span>
              </div>
            </div>

            {/* CẶP NÚT HÀNH ĐỘNG: THÊM GIỎ & THUÊ NGAY */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleAddToCart}
                className="py-3 px-4 clay-pill-secondary text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
                <span>Thêm giỏ</span>
              </button>

              <button
                type="button"
                onClick={handleRentNow}
                className="py-3 px-4 clay-pill-primary text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Thuê ngay ➔</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!isLoggedIn) {
                  triggerToast('Vui lòng đăng nhập để trò chuyện cùng Shop nhé! 🌸')
                  router.push('/login?redirect=' + encodeURIComponent(window.location.pathname))
                  return
                }
                useChatStore.getState().openWithContext({
                  type: 'costume',
                  id: costume.id,
                  title: `${costume.character} - ${costume.name}`,
                  subtitle: costume.series,
                  image: images[0],
                  price: currentDailyPrice,
                })
              }}
              className="w-full py-2.5 px-4 clay-pill-secondary text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>💬</span>
              <span>Nhắn shop</span>
            </button>
          </div>
        </div>
      </div>

      {/* MÔ TẢ CHI TIẾT & THÔNG SỐ */}
      <section className="clay-tray p-5 sm:p-7 space-y-4">
        <h3 className="font-bold text-base sm:text-lg text-[var(--dp-color-ink)] pb-2 border-b border-white/60 dark:border-white/10">
          Chi tiết trang phục
        </h3>

        <p className="text-xs sm:text-sm text-[var(--dp-color-ink)] leading-relaxed font-medium whitespace-pre-line">
          {costume.description ||
            'Trang phục được giặt hấp diệt khuẩn và kiểm tra phụ kiện trước khi giao.'}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
          <div className="p-3 rounded-2xl clay-surface">
            <span className="text-[var(--dp-color-ink-secondary)] font-medium block text-[11px]">Hãng</span>
            <span className="font-bold text-[var(--dp-color-ink)] mt-0.5 block">
              {costume.brand || 'Tiêu chuẩn'}
            </span>
          </div>

          <div className="p-3 rounded-2xl clay-surface">
            <span className="text-[var(--dp-color-ink-secondary)] font-medium block text-[11px]">Khối lượng</span>
            <span className="font-bold text-[var(--dp-color-ink)] mt-0.5 block">
              {costume.weight_kg ? `${costume.weight_kg} kg` : '1.5 - 2.0 kg'}
            </span>
          </div>

          <div className="p-3 rounded-2xl clay-surface">
            <span className="text-[var(--dp-color-ink-secondary)] font-medium block text-[11px]">Giặt sấy đệm</span>
            <span className="font-bold text-[var(--dp-color-accent)] mt-0.5 block">
              {effectiveBufferDays} ngày
            </span>
          </div>

          <div className="p-3 rounded-2xl clay-surface">
            <span className="text-[var(--dp-color-ink-secondary)] font-medium block text-[11px]">Hoàn cọc</span>
            <span className="font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 block">
              100% trong 24h
            </span>
          </div>
        </div>
      </section>

      {/* SCHEDULE VIEW */}
      <section className="clay-tray p-5 sm:p-7 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-white/60 dark:border-white/10">
          <h3 className="font-bold text-base sm:text-lg text-[var(--dp-color-ink)]">
            Lịch trống
          </h3>

          <button
            type="button"
            onClick={() => setShowSchedule(!showSchedule)}
            className="text-xs font-bold text-pink-600 dark:text-pink-400 hover:underline cursor-pointer"
          >
            {showSchedule ? 'Thu gọn ▲' : 'Mở xem ▼'}
          </button>
        </div>

        {showSchedule && (
          <div className="pt-2">
            <ScheduleView
              costumeName={costume.name}
              quantity={costume.quantity}
              bufferDays={effectiveBufferDays}
              bookings={initialBookings}
              readOnly={true}
            />
          </div>
        )}
      </section>

      {/* REVIEWS & FEEDBACK SECTION */}
      <ProductReviews
        costumeId={costume.id}
        initialReviews={initialReviews}
        canReview={canReview}
        reviewReason={reviewReason}
        isLoggedIn={isLoggedIn}
      />

      {/* LIGHTBOX MODAL */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in fade-in duration-200 select-none"
          onClick={() => setIsLightboxOpen(false)}
        >
          {/* Header */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-white z-10">
            <div className="flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-full backdrop-blur-sm text-xs font-black">
              <span>🌸 {costume.character}</span>
              <span className="text-white/60">•</span>
              <span>
                {activeImgIndex + 1} / {images.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/40 text-white flex items-center justify-center text-xl font-black transition-colors"
            >
              ✕
            </button>
          </div>

          {/* Vùng hiển thị ảnh */}
          <div
            className="relative max-w-[92vw] max-h-[85vh] w-auto h-auto flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={images[activeImgIndex]}
              alt={costume.name}
              className="max-w-[90vw] max-h-[82vh] object-contain rounded-2xl shadow-2xl"
            />

            {images.length > 1 && (
              <>
                <div
                  onClick={handlePrevImage}
                  className="absolute left-0 top-0 bottom-0 w-1/2 cursor-w-resize flex items-center justify-start pl-3 group"
                >
                  <div className="w-11 h-11 rounded-full bg-black/60 group-hover:bg-pink-600 text-white flex items-center justify-center text-2xl font-black shadow-lg transition-all opacity-70 group-hover:opacity-100">
                    ‹
                  </div>
                </div>
                <div
                  onClick={handleNextImage}
                  className="absolute right-0 top-0 bottom-0 w-1/2 cursor-e-resize flex items-center justify-end pr-3 group"
                >
                  <div className="w-11 h-11 rounded-full bg-black/60 group-hover:bg-pink-600 text-white flex items-center justify-center text-2xl font-black shadow-lg transition-all opacity-70 group-hover:opacity-100">
                    ›
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
