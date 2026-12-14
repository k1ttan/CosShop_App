'use client'

import React, { useState, useRef, Suspense } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { lookupBooking, confirmBookingReceived } from '@/lib/supabase/actions'
import type { BookingWithDetails } from '@/types/database'
import { formatVND } from '@/lib/utils/helpers'
import { useChatStore } from '@/store/useChatStore'

const STEPS = [
  { key: 'pending', title: 'Đặt đơn', desc: 'Chờ shop duyệt' },
  { key: 'confirmed', title: 'Đã xác nhận', desc: 'Đã cọc & giữ lịch' },
  { key: 'shipping', title: 'Đang giao hàng', desc: 'Có mã vận đơn' },
  { key: 'renting', title: 'Đang thuê', desc: 'Khách đang giữ đồ' },
  { key: 'inspecting', title: 'Kiểm tra', desc: 'Shop nhận lại & kiểm tra' },
  { key: 'deposit_refunded', title: 'Hoàn tất', desc: 'Đã hoàn cọc' },
]

function getStepIndex(status: string): number {
  switch (status) {
    case 'pending':
      return 0
    case 'confirmed':
      return 1
    case 'shipping':
      return 2
    case 'renting':
      return 3
    case 'returned':
    case 'inspecting':
    case 'overdue':
      return 4
    case 'deposit_refunded':
    case 'deposit_withheld':
      return 5
    case 'cancelled':
      return -1
    default:
      return 0
  }
}

function TrackingContent() {
  const searchParams = useSearchParams()
  const initialCode = searchParams.get('code') || ''

  const [bookingCode, setBookingCode] = useState(initialCode)
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [booking, setBooking] = useState<BookingWithDetails | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Proof Modal state
  const [showProofModal, setShowProofModal] = useState(false)
  const [proofFiles, setProofFiles] = useState<File[]>([])
  const [proofPreviews, setProofPreviews] = useState<string[]>([])
  const [proofNote, setProofNote] = useState('')
  const [submittingProof, setSubmittingProof] = useState(false)
  const [proofError, setProofError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!bookingCode.trim() || !phone.trim()) {
      setErrorMessage('Vui lòng nhập đầy đủ Mã đơn hàng và Số điện thoại')
      return
    }

    setLoading(true)
    setErrorMessage(null)
    setSearched(true)

    try {
      const res = await lookupBooking(bookingCode, phone)
      if (res.success && res.booking) {
        setBooking(res.booking)
      } else {
        setBooking(null)
        setErrorMessage(res.error || 'Không tìm thấy đơn hàng phù hợp')
      }
    } catch (err: unknown) {
      setBooking(null)
      setErrorMessage(err instanceof Error ? err.message : 'Lỗi kết nối')
    } finally {
      setLoading(false)
    }
  }

  // Chọn ảnh bằng chứng nhận đồ
  const handleSelectProofFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return

    const remainingSlots = 5 - proofFiles.length
    if (remainingSlots <= 0) {
      alert('Bạn chỉ có thể tải lên tối đa 5 hình ảnh')
      return
    }

    const selected = files.slice(0, remainingSlots)
    const newFiles = [...proofFiles, ...selected]
    setProofFiles(newFiles)

    const newPreviews = selected.map((f) => URL.createObjectURL(f))
    setProofPreviews((prev) => [...prev, ...newPreviews])

    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleRemoveProofFile = (index: number) => {
    setProofFiles((prev) => prev.filter((_, i) => i !== index))
    setProofPreviews((prev) => prev.filter((_, i) => i !== index))
  }

  const handleConfirmReceived = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!booking) return

    if (proofFiles.length === 0) {
      setProofError('Vui lòng tải lên ít nhất 1 ảnh tình trạng đồ khi nhận hàng')
      return
    }

    setSubmittingProof(true)
    setProofError(null)

    try {
      const uploadedUrls: string[] = []
      for (const file of proofFiles) {
        const fd = new FormData()
        fd.append('file', file)
        fd.append('bookingId', booking.id)

        const res = await fetch('/api/bookings/upload-proof', {
          method: 'POST',
          body: fd,
        })
        const data = await res.json()
        if (!res.ok || !data.url) {
          throw new Error(data.error || 'Lỗi tải ảnh lên')
        }
        uploadedUrls.push(data.url)
      }

      const result = await confirmBookingReceived({
        bookingId: booking.id,
        receivedImages: uploadedUrls,
        receivedNote: proofNote,
        phone,
      })

      if (!result.success) {
        throw new Error(result.error || 'Lỗi cập nhật trạng thái')
      }

      setShowProofModal(false)
      setProofFiles([])
      setProofPreviews([])
      setProofNote('')
      // Tải lại dữ liệu đơn hàng
      handleLookup()
    } catch (err: unknown) {
      setProofError(err instanceof Error ? err.message : 'Lỗi xử lý')
    } finally {
      setSubmittingProof(false)
    }
  }

  const currentStep = booking ? getStepIndex(booking.status) : 0
  const costumeImg = booking?.costume?.image_urls?.[0] || '/placeholder.png'

  return (
    <div className="min-h-screen bg-ground text-ink py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Navigation */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-black text-ink-secondary hover:text-accent transition-colors"
          >
            <span>← Quay lại Trang Chủ</span>
          </Link>

          <Link
            href="/profile/bookings"
            className="clay-pill-secondary px-3.5 py-1.5 text-xs font-black text-accent flex items-center gap-1"
          >
            <span>📦 Xem đơn của tôi</span>
          </Link>
        </div>

        {/* Lookup Card */}
        <div className="p-6 sm:p-8 rounded-tray clay-tray space-y-5 relative overflow-hidden">
          <div className="relative space-y-4">
            <div className="clay-cushion-pink inline-flex items-center gap-1.5 px-3 py-1 rounded-pill text-[11px] font-black uppercase tracking-wider text-ink">
              <span>🔍 Tra Cứu Trực Tuyến</span>
            </div>

            <div>
              <h1 className="font-sans font-black text-2xl text-ink">
                Tra Cứu Tình Trạng Đơn Hàng
              </h1>
              <p className="text-xs text-ink-secondary mt-1 font-medium">
                Dành cho cả khách vãng lai và thành viên. Nhập mã đơn hàng và số điện thoại để xem hành trình vận chuyển thời gian thực.
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleLookup} className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-ink">
                    Mã đơn hàng <span className="text-pink-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingCode}
                    onChange={(e) => setBookingCode(e.target.value)}
                    placeholder="Ví dụ: A1B2C3D4 hoặc d7f6..."
                    className="w-full p-3 clay-inset-well rounded-control text-ink font-mono font-bold text-xs outline-none focus:ring-2 focus:ring-[var(--focus)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-black text-ink">
                    Số điện thoại đặt đơn <span className="text-pink-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0912 345 678"
                    className="w-full p-3 clay-inset-well rounded-control text-ink font-bold text-xs outline-none focus:ring-2 focus:ring-[var(--focus)]"
                  />
                </div>
              </div>

              {errorMessage && (
                <div className="p-3.5 rounded-control clay-cushion-pink text-ink text-xs font-black">
                  ⚠ {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 clay-pill-primary font-black text-xs uppercase tracking-wider disabled:opacity-50 mt-2"
              >
                {loading ? 'Đang tra cứu...' : 'Tra Cứu Tiến Trình Đơn Hàng 🔍'}
              </button>
            </form>
          </div>
        </div>

        {/* Search Result */}
        {searched && booking && (
          <div className="clay-tray rounded-tray p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
            {/* Header info */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-mono font-black text-accent">
                  #{booking.id.slice(0, 8).toUpperCase()}
                </span>
                {booking.rental_type && (
                  <span className="clay-cushion-lavender px-2.5 py-0.5 rounded-control text-[10px] font-black uppercase text-ink">
                    {booking.rental_type === 'test' ? '🏠 Gói Test Nhà' : '🎪 Gói Đi Fes/Shoot'}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-ink-secondary font-semibold">
                Khách: <strong className="text-ink font-black">{booking.profile?.full_name}</strong>
              </div>
            </div>

            {/* Costume Summary & Price */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative w-20 h-24 rounded-media overflow-hidden clay-media-frame flex-shrink-0">
                <Image
                  src={costumeImg}
                  alt={booking.costume?.name || 'Costume'}
                  fill
                  className="object-contain p-0.5"
                  unoptimized
                />
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-[11px] font-bold text-accent">
                  {booking.costume?.series}
                </div>
                <h3 className="font-sans font-black text-base text-ink truncate">
                  {booking.costume?.character}
                </h3>
                <div className="text-xs text-ink-secondary font-medium">
                  Lịch thuê: <span className="font-bold text-ink">{booking.start_date}</span> ➔{' '}
                  <span className="font-bold text-ink">{booking.end_date}</span>
                </div>
              </div>

              <div className="sm:text-right clay-cushion-warm p-3.5 rounded-control text-ink">
                <div className="text-xs">
                  Tiền thuê: <span className="font-bold">{formatVND(booking.total_rent_fee)}</span>
                </div>
                <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  Cọc: {formatVND(booking.deposit_fee)}
                </div>
                <div className="text-xs font-black text-accent mt-0.5">
                  Tổng thanh toán: {formatVND(booking.total_amount)}
                </div>
              </div>
            </div>

            {/* 🚚 DELIVERY & CARRIER CARD */}
            {booking.status === 'shipping' && (
              <div className="p-4 sm:p-5 rounded-control clay-cushion-cool text-ink space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl animate-bounce">🚚</span>
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider block">
                        Đang Được Giao Qua Bên Thứ 3
                      </span>
                      <p className="text-[11px] text-ink-secondary">
                        Đơn vị vận chuyển: <strong className="text-ink">{booking.carrier_name || 'Đơn vị vận chuyển'}</strong>
                      </p>
                    </div>
                  </div>

                  {booking.tracking_url && (
                    <a
                      href={booking.tracking_url}
                      target="_blank"
                      rel="noreferrer"
                      className="clay-pill-primary px-3.5 py-1.5 text-xs font-black"
                    >
                      <span>Tra cứu trực tiếp trên ĐVVC ↗</span>
                    </a>
                  )}
                </div>

                {booking.tracking_number && (
                  <div className="flex items-center justify-between clay-surface p-3 rounded-control text-xs">
                    <span className="text-ink-secondary font-semibold">Mã vận đơn:</span>
                    <span className="font-mono font-black text-accent text-sm tracking-wider">
                      {booking.tracking_number}
                    </span>
                  </div>
                )}

                {/* Confirm receive button */}
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--border)]">
                  <p className="text-[11px] text-ink-secondary">
                    📦 Shipper đã giao đồ cho bạn? Bấm nút để xác nhận nhận hàng:
                  </p>
                  <button
                    onClick={() => {
                      setShowProofModal(true)
                      setProofFiles([])
                      setProofPreviews([])
                      setProofNote('')
                      setProofError(null)
                    }}
                    className="w-full sm:w-auto px-4 py-2 clay-pill-primary text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    <span>📸 Xác Nhận Đã Nhận Đồ</span>
                  </button>
                </div>
              </div>
            )}

            {/* Proof images preview if already received */}
            {booking.received_images && booking.received_images.length > 0 && (
              <div className="p-4 clay-cushion-mint rounded-control text-xs space-y-2 text-ink">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold">
                    <span>✅ Đã xác nhận nhận đồ</span>
                    {booking.received_at && (
                      <span className="text-[10px] text-ink-secondary font-normal">
                        ({new Date(booking.received_at).toLocaleString('vi-VN')})
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-black">
                    {booking.received_images.length} ảnh kiểm tra
                  </span>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {booking.received_images.map((img, i) => (
                    <a
                      key={i}
                      href={img}
                      target="_blank"
                      rel="noreferrer"
                      className="relative w-16 h-20 rounded-media overflow-hidden clay-media-frame flex-shrink-0 group"
                    >
                      <img src={img} alt={`Proof ${i}`} className="w-full h-full object-contain p-0.5" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[9px] font-bold">
                        Phóng to
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Timeline Stepper */}
            <div className="pt-2">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                {STEPS.map((step, idx) => {
                  const isDone = currentStep >= idx
                  const isCurrent = currentStep === idx

                  return (
                    <div
                      key={step.key}
                      className={`p-2.5 rounded-control transition-all ${
                        isCurrent
                          ? 'clay-cushion-pink text-ink font-black'
                          : isDone
                          ? 'clay-surface text-ink font-bold'
                          : 'clay-inset-well opacity-50 text-ink-secondary'
                      }`}
                    >
                      <div className="text-base mb-0.5">
                        {isDone ? (idx === 5 ? '💖' : '✅') : '⚪'}
                      </div>
                      <div className="text-[11px] font-black truncate">{step.title}</div>
                      <div className="text-[9px] text-ink-secondary font-medium hidden sm:block truncate">
                        {step.desc}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* 💬 NÚT HỎI SHOP VỀ ĐƠN HÀNG */}
            <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
              <span className="text-[11px] text-ink-secondary font-semibold">
                Mã đơn: #{booking.id.slice(0, 8).toUpperCase()}
              </span>
              <button
                type="button"
                onClick={() => {
                  useChatStore.getState().openWithContext({
                    type: 'booking',
                    id: booking.id,
                    title: `Đơn thuê #${booking.id.slice(0, 8).toUpperCase()}`,
                    subtitle: `${booking.costume?.character || 'Trang phục'} (${booking.start_date} - ${booking.end_date})`,
                    image: costumeImg,
                    price: booking.total_amount,
                    status: booking.status,
                  })
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 clay-pill-secondary text-accent font-black transition-all"
              >
                <span>💬</span>
                <span>Trò chuyện cùng shop về đơn này</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL XÁC NHẬN ĐÃ NHẬN HÀNG ── */}
      {showProofModal && booking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setShowProofModal(false)}
        >
          <div
            className="w-full max-w-lg clay-tray rounded-tray overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-[var(--border)] clay-surface">
              <div className="flex items-center gap-3">
                <span className="text-3xl">📦</span>
                <div>
                  <h3 className="font-sans font-black text-base text-ink">
                    Xác Nhận Đã Nhận Hàng
                  </h3>
                  <p className="text-[11px] text-ink-secondary font-bold">
                    Đơn: #{booking.id.slice(0, 8).toUpperCase()} • SĐT: {phone}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowProofModal(false)}
                className="w-8 h-8 clay-pill-secondary flex items-center justify-center font-black text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmReceived} className="p-6 space-y-4 text-xs">
              <div className="p-3.5 clay-cushion-warm rounded-control text-ink text-[11px] leading-relaxed font-medium">
                💡 <strong>Mẹo nhỏ:</strong> Bạn vui lòng chụp từ 1 đến 5 ảnh tổng thể gói hàng, phụ kiện và tình trạng đồ lúc mở hộp để bảo vệ quyền lợi hoàn cọc 100% của bạn nhé!
              </div>

              {/* Upload Input & Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-black text-ink">
                    📸 Ảnh tình trạng đồ lúc nhận ({proofFiles.length}/5 ảnh) <span className="text-pink-500">*</span>
                  </label>
                  {proofFiles.length < 5 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-black text-accent hover:underline"
                    >
                      + Chọn thêm ảnh
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleSelectProofFiles}
                  className="hidden"
                />

                {proofPreviews.length === 0 ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="clay-inset-well rounded-control p-6 text-center cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    <span className="text-3xl block mb-1">📷</span>
                    <p className="font-black text-ink">
                      Bấm vào đây để chọn ảnh chụp gói đồ
                    </p>
                    <p className="text-[11px] text-ink-secondary font-medium mt-0.5">
                      Hỗ trợ tối đa 5 ảnh (JPG, PNG, WebP)
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {proofPreviews.map((url, idx) => (
                      <div
                        key={idx}
                        className="relative aspect-[3/4] rounded-media overflow-hidden clay-media-frame group"
                      >
                        <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-full object-contain p-0.5" />
                        <button
                          type="button"
                          onClick={() => handleRemoveProofFile(idx)}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-control bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center text-[10px] font-black shadow-md"
                          title="Xóa ảnh này"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    {proofPreviews.length < 5 && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="aspect-[3/4] rounded-control clay-inset-well flex flex-col items-center justify-center text-ink-secondary hover:text-accent transition-colors"
                      >
                        <span className="text-xl font-black">+</span>
                        <span className="text-[10px] font-bold">Thêm ảnh</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Note input */}
              <div className="space-y-1.5">
                <label className="font-black text-ink">
                  Ghi chú thêm về đồ lúc nhận (không bắt buộc)
                </label>
                <textarea
                  rows={2}
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="Ví dụ: Đã nhận đủ đồ, phụ kiện nguyên vẹn..."
                  className="w-full p-3.5 clay-inset-well rounded-control text-ink font-medium outline-none focus:ring-2 focus:ring-[var(--focus)]"
                />
              </div>

              {proofError && (
                <div className="p-3 rounded-control clay-cushion-pink text-ink text-xs font-black">
                  ⚠ {proofError}
                </div>
              )}

              <div className="flex gap-3 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setShowProofModal(false)}
                  className="flex-1 py-3 clay-pill-secondary font-black uppercase tracking-wider text-xs"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={submittingProof || proofFiles.length === 0}
                  className="flex-1 py-3 clay-pill-primary font-black uppercase tracking-wider text-xs disabled:opacity-50"
                >
                  {submittingProof ? 'Đang gửi...' : 'Hoàn Tất Nhận Hàng 💖'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default function TrackingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen py-16 text-center text-xs text-zinc-500">
          Đang tải trang tra cứu...
        </div>
      }
    >
      <TrackingContent />
    </Suspense>
  )
}
