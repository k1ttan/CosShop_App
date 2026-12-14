'use client'

import React, { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import type { ReviewWithAuthor } from '@/types/database'

interface ProductReviewsProps {
  costumeId: string
  initialReviews: ReviewWithAuthor[]
  canReview: boolean
  reviewReason?: string
  isLoggedIn: boolean
}

export function ProductReviews({
  costumeId,
  initialReviews,
  canReview,
  reviewReason,
  isLoggedIn,
}: ProductReviewsProps) {
  const [reviews, setReviews] = useState<ReviewWithAuthor[]>(initialReviews)
  const [rating, setRating] = useState<number>(5)
  const [hoverRating, setHoverRating] = useState<number>(0)
  const [comment, setComment] = useState('')
  const [rentalType, setRentalType] = useState<'test' | 'fes'>('fes')
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [userCanReview, setUserCanReview] = useState(canReview)

  // Tính điểm đánh giá trung bình
  const avgRating = reviews.length > 0
    ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1)
    : '5.0'

  const handleAddImageUrl = () => {
    if (!imageUrlInput.trim()) return
    setImages((prev) => [...prev, imageUrlInput.trim()])
    setImageUrlInput('')
  }

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index))
  }

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!comment.trim()) {
      setErrorMessage('Vui lòng viết nhận xét đánh giá của bạn.')
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const res = await fetch(`/api/costumes/${costumeId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          comment: comment.trim(),
          images,
          rental_type: rentalType,
        }),
      })

      const data = await res.json()

      if (!res.ok || data.error) {
        setErrorMessage(data.error || 'Có lỗi xảy ra khi gửi đánh giá')
        setIsSubmitting(false)
        return
      }

      // Thêm review mới vào danh sách hiển thị
      const newReview: ReviewWithAuthor = {
        id: 'new-' + Date.now(),
        costume_id: costumeId,
        user_id: 'current-user',
        author_name: 'Bạn (Người đánh giá)',
        author_avatar: null,
        rating,
        comment: comment.trim(),
        images,
        rental_type: rentalType,
        created_at: new Date().toISOString(),
      }

      setReviews((prev) => [newReview, ...prev])
      setComment('')
      setImages([])
      setUserCanReview(false)
      setSuccessMessage('Cảm ơn bạn! Đánh giá và feedback của bạn đã được đăng thành công ✨')
    } catch {
      setErrorMessage('Không thể kết nối đến máy chủ. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="clay-tray rounded-tray p-6 sm:p-8 space-y-6">
      {/* Header Đánh Giá & Điểm số */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-surface-support/60 dark:border-white/10">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">⭐</span>
            <h3 className="font-sans font-black text-xl text-ink tracking-tight">
              Đánh Giá & Feedback Từ Khách Hàng
            </h3>
          </div>
          <p className="text-xs text-ink-secondary font-semibold mt-1">
            Hình ảnh unbox và trải nghiệm thực tế từ các cosplayer đã hoàn thành đơn thuê
          </p>
        </div>

        {/* Khối Điểm số trung bình */}
        <div className="clay-cushion-warm px-4 py-2.5 rounded-control flex items-center gap-3 shrink-0 self-start sm:self-auto">
          <div className="text-center">
            <span className="text-2xl font-black text-ink font-sans">
              {avgRating}
            </span>
            <span className="text-[10px] text-ink/70 block font-bold">/ 5.0</span>
          </div>
          <div className="space-y-0.5">
            <div className="flex text-amber-500 text-sm">
              {'★'.repeat(Math.round(Number(avgRating)))}
              {'☆'.repeat(5 - Math.round(Number(avgRating)))}
            </div>
            <span className="text-[11px] font-black text-ink">
              {reviews.length} lượt đánh giá
            </span>
          </div>
        </div>
      </div>

      {/* KHU VỰC GỬI FEEDBACK */}
      <div className="clay-surface rounded-surface p-5 sm:p-6">
        {successMessage ? (
          <div className="clay-cushion-mint p-4 rounded-control text-ink text-xs font-black flex items-center gap-2">
            <span className="text-base">✓</span>
            <span>{successMessage}</span>
          </div>
        ) : !isLoggedIn ? (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div className="flex items-center gap-3">
              <span className="text-3xl">🔒</span>
              <div>
                <p className="text-xs sm:text-sm font-black text-ink">
                  Bạn đã từng thuê bộ trang phục này?
                </p>
                <p className="text-[11px] text-ink-secondary font-semibold">
                  Đăng nhập tài khoản để chia sẻ đánh giá và ảnh feedback cho cộng đồng cosplayer.
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="clay-pill-primary px-5 py-2.5 rounded-control text-xs font-black shrink-0"
            >
              Đăng nhập ngay ➔
            </Link>
          </div>
        ) : !userCanReview ? (
          <div className="flex items-start gap-3 p-2">
            <span className="text-2xl">🛡️</span>
            <div>
              <p className="text-xs font-black text-ink">
                Xác thực người thuê thực tế (Verified Renter):
              </p>
              <p className="text-[11px] text-ink-secondary font-semibold mt-0.5 leading-relaxed">
                {reviewReason ||
                  'Bạn chỉ có thể gửi đánh giá sau khi đã hoàn thành một đơn thuê bộ trang phục này (đã nhận và trả đồ về shop). Điều này giúp các đánh giá luôn chân thực và hữu ích nhất ✨'}
              </p>
            </div>
          </div>
        ) : (
          /* FORM VIẾT ĐÁNH GIÁ KHI ĐỦ ĐIỀU KIỆN */
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-accent uppercase tracking-wider flex items-center gap-1.5">
                <span>✨</span> Viết đánh giá của bạn:
              </span>
              <span className="text-[11px] font-bold text-ink bg-surface-support px-2.5 py-0.5 rounded-control shadow-xs">
                ✓ Đã xác thực đơn thuê thành công
              </span>
            </div>

            {/* Chọn số sao */}
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-xs font-bold text-ink-secondary">
                Mức độ hài lòng:
              </span>
              <div className="flex items-center gap-1 text-2xl cursor-pointer">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="transition-transform hover:scale-125 focus:outline-none"
                  >
                    <span
                      className={
                        (hoverRating || rating) >= star ? 'text-amber-400 drop-shadow-xs' : 'text-zinc-300 dark:text-zinc-700'
                      }
                    >
                      ★
                    </span>
                  </button>
                ))}
              </div>
              <span className="text-xs font-black text-amber-500">
                {rating === 5 && 'Tuyệt vời, cực kỳ hài lòng!'}
                {rating === 4 && 'Rất tốt, đồ xinh'}
                {rating === 3 && 'Bình thường'}
                {rating === 2 && 'Chưa hài lòng'}
                {rating === 1 && 'Kém'}
              </span>
            </div>

            {/* Chọn gói thuê đã trải nghiệm */}
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <span className="font-bold text-ink-secondary">Gói đã thuê:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRentalType('fes')}
                  className={`px-3.5 py-1.5 rounded-control font-black text-xs transition-all ${
                    rentalType === 'fes'
                      ? 'clay-pill-primary'
                      : 'clay-pill-secondary'
                  }`}
                >
                  🎪 Đi Fes / Shoot
                </button>
                <button
                  type="button"
                  onClick={() => setRentalType('test')}
                  className={`px-3.5 py-1.5 rounded-control font-black text-xs transition-all ${
                    rentalType === 'test'
                      ? 'clay-pill-primary'
                      : 'clay-pill-secondary'
                  }`}
                >
                  🏠 Mặc Test trong nhà
                </button>
              </div>
            </div>

            {/* Nội dung nhận xét */}
            <div>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Chia sẻ trải nghiệm của bạn (Form đồ mặc vừa vặn không, chất liệu gấm dệt thế nào, wig và phụ kiện kèm theo ra sao...)"
                className="clay-inset-well w-full p-3.5 rounded-control bg-ground/80 text-xs sm:text-sm text-ink placeholder-ink-secondary/60 font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

            {/* Đính kèm link ảnh feedback */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Dán URL ảnh feedback khi mặc hoặc unbox đồ (tùy chọn)..."
                  className="clay-inset-well flex-1 px-3.5 py-2.5 rounded-control bg-ground/80 text-xs text-ink placeholder-ink-secondary/60 font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="clay-pill-secondary px-4 py-2.5 rounded-control text-xs font-black shrink-0"
                >
                  + Thêm ảnh
                </button>
              </div>

              {/* Danh sách ảnh đã đính kèm */}
              {images.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {images.map((imgUrl, idx) => (
                    <div key={idx} className="clay-media-frame relative w-16 h-16 rounded-media overflow-hidden">
                      <Image src={imgUrl} alt={`Feedback ${idx + 1}`} fill className="object-contain p-0.5" />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        className="absolute top-1 right-1 w-5 h-5 rounded-control bg-black/70 text-white flex items-center justify-center text-[10px] font-black hover:bg-black"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {errorMessage && (
              <p className="text-xs font-bold text-rose-500">{errorMessage}</p>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="clay-pill-primary px-6 py-3 rounded-control text-xs font-black disabled:opacity-50 flex items-center gap-2"
              >
                {isSubmitting ? 'Đang gửi...' : 'Gửi Đánh Giá & Feedback ✨'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* DANH SÁCH FEEDBACK TỪ KHÁCH */}
      <div className="space-y-4 pt-2">
        {reviews.length === 0 ? (
          <div className="clay-surface rounded-surface text-center py-8 p-4">
            <span className="text-3xl block mb-2">🌸</span>
            <p className="text-xs font-black text-ink">
              Chưa có đánh giá nào cho bộ trang phục này
            </p>
            <p className="text-[11px] text-ink-secondary font-semibold mt-0.5">
              Hãy là người đầu tiên trải nghiệm và chia sẻ feedback xinh nhé!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div key={rev.id} className="clay-surface rounded-control p-4 sm:p-5 space-y-3">
                {/* Người đánh giá & Sao */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    {rev.author_avatar ? (
                      <div className="clay-inset-well relative w-9 h-9 rounded-full overflow-hidden shrink-0">
                        <Image src={rev.author_avatar} alt={rev.author_name} fill className="object-cover" />
                      </div>
                    ) : (
                      <div className="clay-cushion-pink w-9 h-9 rounded-full text-ink flex items-center justify-center text-xs font-black shrink-0">
                        {rev.author_name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-black text-ink">
                          {rev.author_name}
                        </span>
                        <span className="text-[10px] font-bold text-ink bg-surface-support px-2 py-0.5 rounded-control">
                          ✓ Đã thuê thực tế
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-ink-secondary font-semibold mt-0.5">
                        <span>{new Date(rev.created_at).toLocaleDateString('vi-VN')}</span>
                        {rev.rental_type && (
                          <>
                            <span>•</span>
                            <span className="text-accent font-bold">
                              {rev.rental_type === 'test' ? 'Mặc Test trong nhà' : 'Đi Fes / Shoot'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Sao */}
                  <div className="text-amber-400 text-sm font-bold flex">
                    {'★'.repeat(rev.rating)}
                    {'☆'.repeat(5 - rev.rating)}
                  </div>
                </div>

                {/* Bình luận */}
                <p className="text-xs sm:text-sm text-ink leading-relaxed font-semibold pl-1">
                  {rev.comment}
                </p>

                {/* Ảnh feedback thực tế */}
                {rev.images && rev.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1 pl-1">
                    {rev.images.map((img, idx) => (
                      <div
                        key={idx}
                        className="clay-media-frame relative w-20 h-20 sm:w-24 sm:h-24 rounded-media overflow-hidden cursor-pointer group"
                      >
                        <Image
                          src={img}
                          alt="Feedback photo"
                          fill
                          className="object-contain p-0.5 group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
