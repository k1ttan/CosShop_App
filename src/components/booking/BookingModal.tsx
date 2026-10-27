'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { Costume } from '@/types/database'
import { formatVND } from '@/lib/utils/helpers'
import { useCartStore } from '@/store/useCartStore'
import { ScheduleView, BookingInterval } from './ScheduleView'

interface BookingModalProps {
  costume: Costume | null
  onClose: () => void
  onSuccess: () => void
}

export function BookingModal({ costume, onClose, onSuccess }: BookingModalProps) {
  const addItem = useCartStore((state) => state.addItem)
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  const [selectedRentalType, setSelectedRentalType] = useState<'test' | 'fes'>('fes')
  const [bookings, setBookings] = useState<BookingInterval[]>([])
  const [isLoadingBookings, setIsLoadingBookings] = useState(false)
  const [showSchedule, setShowSchedule] = useState(false)

  // Fetch bookings data for Schedule View
  useEffect(() => {
    if (!costume?.id) return
    let isMounted = true
    setIsLoadingBookings(true)

    fetch(`/api/costumes/${costume.id}/bookings`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data.bookings) {
          setBookings(data.bookings)
        }
      })
      .catch((err) => {
        console.error('Lỗi tải lịch trang phục:', err)
      })
      .finally(() => {
        if (isMounted) setIsLoadingBookings(false)
      })

    return () => {
      isMounted = false
    }
  }, [costume?.id])

  // Giá Test và Giá Fes / Shoot
  const testPrice = costume?.rent_price_per_day ?? 0
  const fesPrice = costume?.rent_price_fes ?? (Math.round((testPrice * 1.4) / 10000) * 10000)
  const currentDailyRent = selectedRentalType === 'test' ? testPrice : fesPrice

  const images = costume?.image_urls && costume.image_urls.length > 0
    ? costume.image_urls
    : ['https://images.unsplash.com/photo-1578632767115-351597cf2477?w=800']

  // Điều hướng ảnh kế / trước
  const handleNextImage = useCallback(() => {
    setActiveImageIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1))
  }, [images.length])

  const handlePrevImage = useCallback(() => {
    setActiveImageIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1))
  }, [images.length])

  // Lắng nghe bàn phím khi lightbox mở
  useEffect(() => {
    if (!isLightboxOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLightboxOpen(false)
      if (e.key === 'ArrowRight') handleNextImage()
      if (e.key === 'ArrowLeft') handlePrevImage()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isLightboxOpen, handleNextImage, handlePrevImage])

  if (!costume) return null

  const handleAddToCart = () => {
    addItem({
      costume,
      rentalType: selectedRentalType,
      startDate: '',
      endDate: '',
      rentalDays: 1,
      totalRentFee: currentDailyRent,
      depositFee: costume.deposit_price,
      shippingMethod: 'self_pickup',
      shippingFee: 0,
    })
    onSuccess()
    onClose()
  }

  const effectiveBufferDays = Math.max(3, costume.buffer_days ?? 3)

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
        onClick={onClose}
      >
        <div
          className="clay-tray rounded-tray max-w-2xl w-full max-h-[94vh] overflow-y-auto p-5 sm:p-7 space-y-5"
          onClick={(e) => e.stopPropagation()}
        >
          
          {/* Header: Series, Brand, Character & Nút Đóng */}
          <div className="flex items-start justify-between border-b pb-4 border-surface-support/60 dark:border-white/10">
            <div className="space-y-1.5 pr-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black text-accent uppercase tracking-wider flex items-center gap-1">
                  🌸 {costume.series}
                </span>
                {costume.brand ? (
                  <span className="clay-cushion-lavender px-3 py-0.5 rounded-full text-[11px] font-black text-ink flex items-center gap-1">
                    🏷️ Hãng: {costume.brand}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-ground/80 text-ink-secondary">
                    🏷️ Hãng: Đang cập nhật
                  </span>
                )}
              </div>
              <h2 className="font-sans text-xl sm:text-2xl font-black text-ink leading-tight">
                {costume.character}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="clay-pill-secondary w-10 h-10 rounded-full flex items-center justify-center font-black text-ink shrink-0"
              title="Đóng"
            >
              ✕
            </button>
          </div>

          {/* KHUNG DANH SÁCH ẢNH & PREVIEW */}
          <div className="space-y-3">
            {/* Ảnh xem trước lớn - click vào mở popup kích cỡ đầy đủ */}
            <div
              onClick={() => setIsLightboxOpen(true)}
              className="clay-inset-well relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-surface overflow-hidden bg-ground cursor-zoom-in group"
              title="Bấm để xem ảnh kích cỡ đầy đủ"
            >
              <Image
                src={images[activeImageIndex]}
                alt={costume.name}
                fill
                priority
                className="object-contain sm:object-cover transition-transform duration-300 group-hover:scale-105"
              />

              {/* Nút mũi tên lướt ảnh trái / phải trên preview */}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handlePrevImage()
                    }}
                    className="clay-pill-secondary absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-lg font-black text-ink shadow-lg"
                    title="Ảnh trước"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleNextImage()
                    }}
                    className="clay-pill-secondary absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-lg font-black text-ink shadow-lg"
                    title="Ảnh sau"
                  >
                    ›
                  </button>
                </>
              )}

              {/* Huy hiệu hướng dẫn zoom */}
              <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1 rounded-full bg-ground/85 backdrop-blur-md text-[11px] font-black text-ink shadow-xs pointer-events-none">
                <span>🔍 Phóng to</span>
                <span className="text-ink-secondary">({activeImageIndex + 1}/{images.length})</span>
              </div>
            </div>

            {/* Khung List Danh Sách Thumbnail Các Ảnh */}
            {images.length > 1 && (
              <div className="clay-surface p-2.5 rounded-control">
                <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-thin">
                  {images.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={`clay-inset-well relative w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-control overflow-hidden transition-all ${
                        idx === activeImageIndex
                          ? 'ring-3 ring-accent scale-105'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <Image
                        src={imgUrl}
                        alt={`Ảnh ${idx + 1}`}
                        fill
                        className="object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* BẢNG THÔNG TIN CHI TIẾT & GIÁ TIỀN NỔI BẬT */}
          <div className="clay-surface p-5 rounded-surface space-y-4">
            {/* Hiển thị đầy đủ tên đồ không bị cắt */}
            <div className="border-b pb-3 border-surface-support/60 dark:border-white/10">
              <span className="text-[11px] font-black uppercase text-accent block mb-1">
                Tên bộ trang phục:
              </span>
              <p className="text-sm sm:text-base font-black text-ink break-words leading-snug">
                {costume.name}
              </p>
            </div>

            {/* KHỐI LỰA CHỌN GIÁ THUÊ NỔI BẬT: TEST VS FES/SHOOT */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-accent flex items-center gap-1">
                  ✨ Chọn mục đích thuê (Giá thuê linh hoạt):
                </span>
                <span className="text-[11px] font-bold text-ink-secondary">
                  Giá test rẻ hơn ~40%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Gói 1: Thuê Test trong nhà */}
                <button
                  type="button"
                  onClick={() => setSelectedRentalType('test')}
                  className={`p-4 rounded-control text-left transition-all relative ${
                    selectedRentalType === 'test'
                      ? 'clay-cushion-pink ring-2 ring-accent'
                      : 'clay-surface hover:scale-[1.01]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black text-ink flex items-center gap-1">
                      🏠 Mặc Test Trong Nhà
                    </span>
                    {selectedRentalType === 'test' && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-accent text-white">
                        ✓ Đang chọn
                      </span>
                    )}
                  </div>
                  <div className="text-lg sm:text-xl font-black text-ink font-sans">
                    {formatVND(testPrice)}
                    <span className="text-xs font-semibold text-ink-secondary ml-1">/ngày</span>
                  </div>
                  <p className="text-[11px] text-ink-secondary font-semibold mt-1">
                    Thử size, chụp test tại gia, không đi ra ngoài
                  </p>
                </button>

                {/* Gói 2: Thuê Fes / Shoot */}
                <button
                  type="button"
                  onClick={() => setSelectedRentalType('fes')}
                  className={`p-4 rounded-control text-left transition-all relative ${
                    selectedRentalType === 'fes'
                      ? 'clay-cushion-lavender ring-2 ring-accent'
                      : 'clay-surface hover:scale-[1.01]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black text-ink flex items-center gap-1">
                      🎪 Đi Fes / Đi Shoot
                    </span>
                    {selectedRentalType === 'fes' && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-accent text-white">
                        ✓ Đang chọn
                      </span>
                    )}
                  </div>
                  <div className="text-lg sm:text-xl font-black text-ink font-sans">
                    {formatVND(fesPrice)}
                    <span className="text-xs font-semibold text-ink-secondary ml-1">/ngày</span>
                  </div>
                  <p className="text-[11px] text-ink-secondary font-semibold mt-1">
                    Tham gia Festival sự kiện, chụp Studio, ngoại cảnh
                  </p>
                </button>
              </div>
            </div>

            {/* Các thông số khác: Tiền cọc & Số lượng kho */}
            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div className="clay-surface p-3.5 rounded-control">
                <span className="text-ink-secondary font-semibold block text-[11px]">
                  Tiền cọc bảo chứng:
                </span>
                <span className="text-base font-black text-emerald-600 dark:text-emerald-400 font-sans">
                  {formatVND(costume.deposit_price)}
                </span>
                <span className="block text-[10px] text-ink-secondary font-bold mt-0.5">
                  (Hoàn lại 100% khi trả đồ)
                </span>
              </div>

              <div className="clay-surface p-3.5 rounded-control">
                <span className="text-ink-secondary font-semibold block text-[11px]">
                  Tình trạng kho:
                </span>
                <span className="text-sm font-black text-ink block mt-0.5">
                  {costume.quantity} bộ sẵn sàng ✨
                </span>
                <span className="block text-[10px] text-accent font-bold mt-0.5">
                  Hãng: {costume.brand || 'Tiêu chuẩn'}
                </span>
              </div>
            </div>

            {/* Mô tả chi tiết (Description) */}
            {costume.description && (
              <div className="pt-2 border-t border-surface-support/60 dark:border-white/10">
                <span className="text-[11px] font-black uppercase text-accent block mb-1">
                  Mô tả chi tiết:
                </span>
                <p className="text-xs text-ink leading-relaxed font-semibold whitespace-pre-line">
                  {costume.description}
                </p>
              </div>
            )}
          </div>

          {/* Schedule View Toggle (Xem lịch trống trước khi thêm vào giỏ) */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowSchedule(!showSchedule)}
              className="clay-pill-secondary w-full py-3 px-4 rounded-control flex items-center justify-between text-xs font-black text-ink"
            >
              <div className="flex items-center gap-2">
                <span>📅</span>
                <span>{showSchedule ? 'Thu gọn Lịch Đặt Thuê (Schedule View)' : 'Xem Lịch Đặt Thuê (Schedule View) của bộ này'}</span>
              </div>
              <span className="text-accent font-black">{showSchedule ? '▲ Đóng' : '▼ Mở xem'}</span>
            </button>

            {showSchedule && (
              <div className="pt-2">
                {isLoadingBookings ? (
                  <div className="text-center py-6 text-xs text-ink-secondary font-semibold">
                    Đang tải lịch thuê...
                  </div>
                ) : (
                  <ScheduleView
                    costumeName={costume.name}
                    quantity={costume.quantity}
                    bufferDays={effectiveBufferDays}
                    bookings={bookings}
                    readOnly={true}
                  />
                )}
              </div>
            )}
          </div>

          {/* Footer Action: Add to Cart & Note */}
          <div className="space-y-2.5 pt-2">
            <button
              onClick={handleAddToCart}
              className="clay-pill-primary w-full py-4 px-6 rounded-control text-ink font-black text-sm flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
              <span>
                Thêm vào giỏ hàng • {formatVND(currentDailyRent)}/ngày ({selectedRentalType === 'test' ? 'Mặc Test' : 'Đi Fes'})
              </span>
            </button>

            <p className="text-[11px] text-ink-secondary text-center font-semibold">
              💡 Khoảng ngày thuê, địa chỉ nhận hàng và tổng tiền sẽ được hoàn tất tại trang Thanh toán sau khi bấm Đặt hàng từ giỏ.
            </p>
          </div>
        </div>
      </div>

      {/* ── POPUP LIGHTBOX HIỂN THỊ ĐẦY ĐỦ KÍCH CỠ ẢNH ── */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in fade-in duration-200 select-none"
          onClick={() => setIsLightboxOpen(false)}
        >
          {/* Header Lightbox */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-white z-10">
            <div className="flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-full backdrop-blur-sm text-xs font-black">
              <span>🌸 {costume.character}</span>
              <span className="text-white/60">•</span>
              <span>{activeImageIndex + 1} / {images.length}</span>
            </div>
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/40 text-white flex items-center justify-center text-xl font-black transition-colors"
              title="Đóng (Esc)"
            >
              ✕
            </button>
          </div>

          {/* Vùng hiển thị ảnh chính & Click Trái / Phải để chuyển ảnh */}
          <div
            className="relative max-w-[92vw] max-h-[85vh] w-auto h-auto flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={images[activeImageIndex]}
              alt={costume.name}
              className="max-w-[90vw] max-h-[82vh] object-contain rounded-xl shadow-2xl"
            />

            {/* Click nửa trái tấm ảnh để về ảnh trước */}
            {images.length > 1 && (
              <div
                onClick={handlePrevImage}
                className="absolute left-0 top-0 bottom-0 w-1/2 cursor-w-resize flex items-center justify-start pl-3 group"
                title="Bấm nửa trái để xem ảnh trước"
              >
                <div className="w-11 h-11 rounded-full bg-black/60 group-hover:bg-pink-600 text-white flex items-center justify-center text-2xl font-black shadow-lg transition-all opacity-70 group-hover:opacity-100">
                  ‹
                </div>
              </div>
            )}

            {/* Click nửa phải tấm ảnh để sang ảnh sau */}
            {images.length > 1 && (
              <div
                onClick={handleNextImage}
                className="absolute right-0 top-0 bottom-0 w-1/2 cursor-e-resize flex items-center justify-end pr-3 group"
                title="Bấm nửa phải để xem ảnh sau"
              >
                <div className="w-11 h-11 rounded-full bg-black/60 group-hover:bg-pink-600 text-white flex items-center justify-center text-2xl font-black shadow-lg transition-all opacity-70 group-hover:opacity-100">
                  ›
                </div>
              </div>
            )}
          </div>

          {/* Dải thumbnail dưới cùng của Lightbox */}
          {images.length > 1 && (
            <div
              className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 p-2 bg-black/60 backdrop-blur-md rounded-2xl max-w-[90vw] overflow-x-auto scrollbar-none"
              onClick={(e) => e.stopPropagation()}
            >
              {images.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  className={`relative w-12 h-12 rounded-lg overflow-hidden border-2 transition-all shrink-0 ${
                    idx === activeImageIndex
                      ? 'border-pink-500 scale-110 ring-2 ring-pink-400'
                      : 'border-white/30 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}

