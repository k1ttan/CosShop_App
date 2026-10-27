'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { getMyBookings, confirmBookingReceived } from '@/lib/supabase/actions'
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

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<BookingWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'all' | 'shipping' | 'renting' | 'completed'>('all')

  // Modal xác nhận nhận hàng
  const [receivingBooking, setReceivingBooking] = useState<BookingWithDetails | null>(null)
  const [proofFiles, setProofFiles] = useState<File[]>([])
  const [proofPreviews, setProofPreviews] = useState<string[]>([])
  const [proofNote, setProofNote] = useState('')
  const [submittingProof, setSubmittingProof] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchBookings = useCallback(async () => {
    try {
      const data = await getMyBookings()
      setBookings(data)
    } catch (err) {
      console.error('Failed to load bookings:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchBookings()

    // Supabase Realtime Subscription cho trạng thái đơn hàng
    const supabase = createClient()
    const channel = supabase
      .channel('my-bookings-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        () => {
          fetchBookings()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchBookings])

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

    // Tạo preview URLs
    const newPreviews = selected.map((f) => URL.createObjectURL(f))
    setProofPreviews((prev) => [...prev, ...newPreviews])

    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleRemoveProofFile = (index: number) => {
    setProofFiles((prev) => prev.filter((_, i) => i !== index))
    setProofPreviews((prev) => prev.filter((_, i) => i !== index))
  }

  // Xác nhận đã nhận hàng
  const handleConfirmReceived = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!receivingBooking) return

    if (proofFiles.length === 0) {
      setErrorMessage('Vui lòng chụp ít nhất 1 ảnh tình trạng đồ khi nhận hàng')
      return
    }

    setSubmittingProof(true)
    setErrorMessage(null)

    try {
      // 1. Upload từng ảnh lên API
      const uploadedUrls: string[] = []
      for (const file of proofFiles) {
        const fd = new FormData()
        fd.append('file', file)
        fd.append('bookingId', receivingBooking.id)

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

      // 2. Gọi Server Action confirmBookingReceived
      const result = await confirmBookingReceived({
        bookingId: receivingBooking.id,
        receivedImages: uploadedUrls,
        receivedNote: proofNote,
      })

      if (!result.success) {
        throw new Error(result.error || 'Lỗi cập nhật trạng thái')
      }

      setReceivingBooking(null)
      setProofFiles([])
      setProofPreviews([])
      setProofNote('')
      fetchBookings()
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Lỗi xử lý')
    } finally {
      setSubmittingProof(false)
    }
  }

  const filteredBookings = bookings.filter((b) => {
    if (activeTab === 'shipping') return b.status === 'shipping'
    if (activeTab === 'renting') return b.status === 'renting'
    if (activeTab === 'completed')
      return ['deposit_refunded', 'deposit_withheld', 'cancelled'].includes(b.status)
    return true
  })

  return (
    <div className="min-h-screen bg-rose-50/30 dark:bg-[#141118] text-zinc-900 dark:text-zinc-100 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Breadcrumb & Navigation */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-black text-zinc-500 hover:text-pink-600 dark:hover:text-pink-400 transition-colors"
          >
            <span>← Quay lại Trang Chủ</span>
          </Link>

          <Link
            href="/tracking"
            className="text-xs font-black text-rose-600 dark:text-pink-400 hover:underline flex items-center gap-1"
          >
            <span>🔍 Tra cứu đơn bằng Mã</span>
          </Link>
        </div>

        {/* Title Card */}
        <div className="clay-tray rounded-tray p-6 sm:p-8 space-y-5 text-ink relative overflow-hidden">
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full clay-cushion-pink text-ink text-[11px] font-black uppercase tracking-wider mb-2">
                <span>📦 Quản Lý Đơn Đặt Thuê</span>
              </div>
              <h1 className="font-sans font-black text-2xl sm:text-3xl text-ink">
                Tình Trạng Đơn Hàng
              </h1>
              <p className="text-xs text-ink-secondary mt-1 font-semibold">
                Theo dõi tiến trình từ lúc đặt đơn, mã vận đơn bên thứ 3 và cập nhật nhận đồ thời gian thực.
              </p>
            </div>

            <button
              onClick={fetchBookings}
              className="clay-pill-secondary self-start sm:self-auto px-4 py-2.5 rounded-control text-xs font-black text-ink flex items-center gap-1.5"
            >
              <span>🔄 Làm mới</span>
            </button>
          </div>

          {/* Filter Tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none text-xs font-black">
            {[
              { id: 'all', label: `Tất cả (${bookings.length})` },
              {
                id: 'shipping',
                label: `Đang giao (${bookings.filter((b) => b.status === 'shipping').length})`,
              },
              {
                id: 'renting',
                label: `Đang thuê (${bookings.filter((b) => b.status === 'renting').length})`,
              },
              {
                id: 'completed',
                label: `Đã xong (${
                  bookings.filter((b) =>
                    ['deposit_refunded', 'deposit_withheld', 'cancelled'].includes(b.status)
                  ).length
                })`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`px-4 py-2 rounded-control whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'clay-pill-primary'
                    : 'clay-pill-secondary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="text-center py-16">
            <span className="text-3xl animate-spin block mb-2">🌸</span>
            <p className="text-xs text-ink-secondary font-semibold">Đang tải lịch sử đơn hàng...</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredBookings.length === 0 && (
          <div className="clay-tray rounded-tray text-center py-16 p-8 space-y-4 text-ink">
            <span className="text-4xl block">👘</span>
            <h3 className="font-sans font-black text-lg text-ink">
              Chưa có đơn đặt thuê nào
            </h3>
            <p className="text-xs text-ink-secondary max-w-sm mx-auto font-semibold">
              Hãy khám phá bộ sưu tập trang phục cosplay xinh xắn và chọn bộ đồ yêu thích ngay nhé!
            </p>
            <div className="pt-1">
              <Link
                href="/"
                className="clay-pill-primary inline-flex px-6 py-3 rounded-control text-ink text-xs font-black"
              >
                🌸 Khám phá trang phục ngay
              </Link>
            </div>
          </div>
        )}

        {/* Bookings List */}
        {!loading && filteredBookings.length > 0 && (
          <div className="space-y-6">
            {filteredBookings.map((b) => {
              const currentStep = getStepIndex(b.status)
              const costumeImg = b.costume?.image_urls?.[0] || '/placeholder.png'

              return (
                <div
                  key={b.id}
                  className="clay-surface rounded-surface p-5 sm:p-6 space-y-5 text-ink transition-all hover:scale-[1.005]"
                >
                  {/* Top Bar: Order ID & Date */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-support/60 dark:border-white/10 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-mono font-black text-accent">
                        #{b.id.slice(0, 8).toUpperCase()}
                      </span>
                      {b.rental_type && (
                        <span className="clay-cushion-lavender px-3 py-0.5 rounded-full text-[10px] font-black uppercase text-ink">
                          {b.rental_type === 'test' ? '🏠 Gói Test Nhà' : '🎪 Gói Đi Fes/Shoot'}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-ink-secondary font-semibold">
                      Ngày đặt: {new Date(b.created_at).toLocaleDateString('vi-VN')}
                    </div>
                  </div>

                  {/* Costume Summary & Price */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="clay-inset-well relative w-20 h-24 rounded-control overflow-hidden bg-ground flex-shrink-0">
                      <Image
                        src={costumeImg}
                        alt={b.costume?.name || 'Costume'}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-accent">
                          {b.costume?.series}
                        </span>
                        {b.costume?.brand && (
                          <span className="clay-cushion-warm text-[10px] px-2 py-0.5 rounded-full text-ink font-bold">
                            Hãng: {b.costume.brand}
                          </span>
                        )}
                      </div>
                      <h3 className="font-sans font-black text-base text-ink truncate">
                        {b.costume?.character}
                      </h3>
                      <div className="text-xs text-ink-secondary font-medium">
                        Khoảng thuê: <span className="font-bold text-ink">{b.start_date}</span> ➔{' '}
                        <span className="font-bold text-ink">{b.end_date}</span>
                      </div>
                    </div>

                    {/* Pricing Pill */}
                    <div className="sm:text-right clay-cushion-lavender p-3.5 rounded-control text-ink">
                      <div className="text-xs text-ink-secondary">
                        Tiền thuê: <span className="font-bold text-ink">{formatVND(b.total_rent_fee)}</span>
                      </div>
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                        Cọc bảo chứng: {formatVND(b.deposit_fee)}
                      </div>
                      <div className="text-xs font-black text-accent mt-0.5 font-sans">
                        Tổng tiền: {formatVND(b.total_amount)}
                      </div>
                    </div>
                  </div>

                  {/* 🚚 DELIVERY & CARRIER TRACKING CARD (NỔI BẬT) */}
                  {b.status === 'shipping' && (
                    <div className="clay-cushion-cool p-4 rounded-control space-y-3 text-ink">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl animate-bounce">🚚</span>
                          <div>
                            <span className="text-xs font-black uppercase tracking-wider block">
                              Đơn Hàng Đang Được Vận Chuyển
                            </span>
                            <p className="text-[11px] text-ink-secondary">
                              Đơn vị: <strong className="text-ink">{b.carrier_name || 'Bên thứ 3'}</strong>
                            </p>
                          </div>
                        </div>

                        {b.tracking_url && (
                          <a
                            href={b.tracking_url}
                            target="_blank"
                            rel="noreferrer"
                            className="clay-pill-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-control text-ink text-xs font-black"
                          >
                            <span>Tra cứu hành trình đơn ↗</span>
                          </a>
                        )}
                      </div>

                      {b.tracking_number && (
                        <div className="flex items-center justify-between clay-surface p-2.5 rounded-control text-xs">
                          <span className="text-ink-secondary font-semibold">Mã vận đơn:</span>
                          <span className="font-mono font-black text-accent text-sm tracking-wider">
                            {b.tracking_number}
                          </span>
                        </div>
                      )}

                      {/* Action Button: ĐÃ NHẬN ĐỒ */}
                      <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-surface-support/60 dark:border-white/10">
                        <p className="text-[11px] text-ink-secondary">
                          📦 Bạn đã nhận được gói đồ từ shipper? Hãy xác nhận kèm ảnh kiểm tra nhé:
                        </p>
                        <button
                          onClick={() => {
                            setReceivingBooking(b)
                            setProofFiles([])
                            setProofPreviews([])
                            setProofNote('')
                            setErrorMessage(null)
                          }}
                          className="clay-pill-primary w-full sm:w-auto px-5 py-2.5 rounded-control text-ink text-xs font-black flex items-center justify-center gap-1.5"
                        >
                          <span>📸 Xác Nhận Đã Nhận Hàng</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Khi khách đã nhận hàng (status: renting / returned / ...) */}
                  {b.received_images && b.received_images.length > 0 && (
                    <div className="clay-cushion-mint p-3.5 rounded-control text-xs space-y-2 text-ink">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 font-bold">
                          <span>✅ Khách đã xác nhận nhận đồ</span>
                          {b.received_at && (
                            <span className="text-[10px] text-ink-secondary font-normal">
                              ({new Date(b.received_at).toLocaleString('vi-VN')})
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold">
                          {b.received_images.length} ảnh kiểm tra
                        </span>
                      </div>

                      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                        {b.received_images.map((img, i) => (
                          <a
                            key={i}
                            href={img}
                            target="_blank"
                            rel="noreferrer"
                            className="clay-inset-well relative w-16 h-20 rounded-control overflow-hidden flex-shrink-0 group"
                          >
                            <img src={img} alt={`Proof ${i}`} className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[9px] font-bold">
                              Phóng to
                            </div>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 📍 REAL-TIME TIMELINE STEPPER (6 BƯỚC) */}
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
                                ? 'clay-cushion-pink ring-2 ring-accent text-ink'
                                : isDone
                                ? 'clay-cushion-mint text-ink'
                                : 'clay-surface text-ink-secondary/60'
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

                  {/* 💬 NÚT HỎI SHOP VỀ ĐƠN NÀY */}
                  <div className="pt-3 border-t border-surface-support/60 dark:border-white/10 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-ink-secondary font-semibold">
                      Mã đơn: #{b.id.slice(0, 8).toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        useChatStore.getState().openWithContext({
                          type: 'booking',
                          id: b.id,
                          title: `Đơn thuê #${b.id.slice(0, 8).toUpperCase()}`,
                          subtitle: `${b.costume?.character || 'Trang phục'} (${b.start_date} - ${b.end_date})`,
                          image: b.costume?.image_urls?.[0],
                          price: b.total_amount,
                          status: b.status,
                        })
                      }}
                      className="clay-pill-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-control text-ink font-bold transition-all"
                    >
                      <span>💬</span>
                      <span>Hỏi shop về đơn này</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── MODAL XÁC NHẬN ĐÃ NHẬN HÀNG (UPLOAD ẢNH UNBOX) ── */}
      {receivingBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setReceivingBooking(null)}
        >
          <div
            className="w-full max-w-lg clay-tray rounded-tray overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-[var(--border)] clay-surface">
              <div className="flex items-center gap-3">
                <span className="text-3xl">📦</span>
                <div>
                  <h3 className="font-serif font-black text-base text-ink">
                    Xác Nhận Đã Nhận Hàng
                  </h3>
                  <p className="text-[11px] text-ink-secondary font-bold">
                    Đơn: #{receivingBooking.id.slice(0, 8).toUpperCase()} • {receivingBooking.costume?.character}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReceivingBooking(null)}
                className="w-8 h-8 clay-pill-secondary flex items-center justify-center font-black text-sm"
              >
                ✕
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleConfirmReceived} className="p-6 space-y-4 text-xs">
              <div className="p-3.5 clay-cushion-warm rounded-control text-ink text-[11px] leading-relaxed font-medium">
                💡 <strong>Mẹo nhỏ:</strong> Bạn vui lòng chụp từ 1 đến 5 ảnh tổng thể gói hàng, phụ kiện và tình trạng vải lúc mở hộp. Đây là bằng chứng quan trọng giúp shop đối soát và hoàn cọc 100% nhanh chóng cho bạn khi trả đồ!
              </div>

              {/* Upload input & Preview Grid */}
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
                        className="relative aspect-[3/4] rounded-control overflow-hidden clay-surface group"
                      >
                        <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveProofFile(idx)}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px] font-black shadow-md"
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
                  placeholder="Ví dụ: Đã nhận đủ váy, tóc giả, nơ cổ; đồ sạch sẽ thơm tho..."
                  className="w-full p-3.5 clay-inset-well rounded-control text-ink font-medium outline-none focus:ring-2 focus:ring-[var(--focus)]"
                />
              </div>

              {errorMessage && (
                <div className="p-3 rounded-control clay-cushion-pink text-ink text-xs font-black">
                  ⚠ {errorMessage}
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-3 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setReceivingBooking(null)}
                  className="flex-1 py-3 clay-pill-secondary font-black uppercase tracking-wider text-xs"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={submittingProof || proofFiles.length === 0}
                  className="flex-1 py-3 clay-pill-primary font-black uppercase tracking-wider text-xs disabled:opacity-50"
                >
                  {submittingProof ? 'Đang tải ảnh lên...' : 'Hoàn Tất Nhận Hàng 💖'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
