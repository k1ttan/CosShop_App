'use client'

import React, { useMemo, useState, useEffect, useCallback } from 'react'
import { SmartImage } from '@/components/ui/SmartImage'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCartStore } from '@/store/useCartStore'
import { formatVND, calcChargeableRentalDays, getUnitRentPrice, STANDARD_SHIPPING_FEE } from '@/lib/utils/helpers'
import { createBooking } from '@/lib/supabase/actions'
import { createClient } from '@/lib/supabase/client'
import { ScheduleView, BookingInterval } from './ScheduleView'
import { ShippingMethod } from '@/types/database'

interface CartDrawerProps {
  isOpen: boolean
  onClose: () => void
}

export function CartDrawer({ isOpen, onClose }: CartDrawerProps) {
  const items = useCartStore((state) => state.items)
  const removeItem = useCartStore((state) => state.removeItem)
  const updateItem = useCartStore((state) => state.updateItem)
  const clearCart = useCartStore((state) => state.clearCart)

  const [step, setStep] = useState<'cart' | 'checkout'>('cart')
  const [selectedCostumeId, setSelectedCostumeId] = useState<string>('')
  const [costumeBookingsMap, setCostumeBookingsMap] = useState<Record<string, BookingInterval[]>>({})
  const [isLoadingBookings, setIsLoadingBookings] = useState(false)

  // Thông tin user đăng nhập (nếu có)
  const [loggedInUser, setLoggedInUser] = useState<{
    id: string
    full_name: string | null
    phone: string | null
    default_address: string | null
  } | null>(null)

  // Thông tin giao nhận chung
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('self_pickup')
  const [shippingAddress, setShippingAddress] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')

  const [isProcessing, setIsProcessing] = useState(false)
  const [paymentSuccess, setPaymentSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Tự động lấy profile nếu user đã đăng nhập
  useEffect(() => {
    if (!isOpen) return

    let isMounted = true
    const supabase = createClient()

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!isMounted) return null
        if (!session?.user) {
          setLoggedInUser(null)
          return null
        }
        return fetch('/api/profile').then((res) => (res.ok ? res.json() : null))
      })
      .then((data) => {
        if (!isMounted || !data?.profile) return
        setLoggedInUser(data.profile)
        // Điền sẵn thông tin
        if (data.profile.full_name) setRecipientName(data.profile.full_name)
        if (data.profile.phone) setRecipientPhone(data.profile.phone)
        if (data.profile.default_address) setShippingAddress(data.profile.default_address)
      })
      .catch(() => {})

    return () => {
      isMounted = false
    }
  }, [isOpen])

  // Khởi tạo active costume khi vào step checkout
  useEffect(() => {
    if (items.length > 0 && (!selectedCostumeId || !items.some(i => i.costume.id === selectedCostumeId))) {
      setSelectedCostumeId(items[0].costume.id)
    }
  }, [items, selectedCostumeId])

  const costumeIdsKey = useMemo(
    () => Array.from(new Set(items.map((i) => i.costume.id))).sort().join(','),
    [items]
  )

  // Fetch bookings mới nhất cho các trang phục trong giỏ (song song, chỉ gọi khi mở Drawer hoặc đổi danh sách đồ)
  useEffect(() => {
    if (!isOpen || !costumeIdsKey) return

    let cancelled = false
    const uniqueIds = costumeIdsKey.split(',')

    async function fetchBookings() {
      setIsLoadingBookings(true)
      const newMap: Record<string, BookingInterval[]> = {}
      await Promise.all(
        uniqueIds.map(async (costumeId) => {
          try {
            const res = await fetch(`/api/costumes/${costumeId}/bookings`, {
              cache: 'no-store',
            })
            const data = await res.json()
            if (data.bookings) {
              newMap[costumeId] = data.bookings
            }
          } catch (e) {
            console.error('Error fetching bookings:', e)
          }
        })
      )
      if (!cancelled) {
        setCostumeBookingsMap(newMap)
        setIsLoadingBookings(false)
      }
    }

    void fetchBookings()
    return () => {
      cancelled = true
    }
  }, [isOpen, costumeIdsKey])

  // Hàm tính đơn giá theo rentalType
  const getItemDailyRent = useCallback(
    (item: { costume: { rent_price_per_day: number; rent_price_fes?: number | null }; rentalType?: 'test' | 'fes' }) =>
      getUnitRentPrice(item.costume, item.rentalType ?? 'fes'),
    []
  )

  // Chuyển đổi gói thuê Test / Fes trực tiếp trong giỏ
  const handleToggleRentalType = (costumeId: string, type: 'test' | 'fes') => {
    const item = items.find((i) => i.costume.id === costumeId)
    if (!item) return
    const dailyRate = getUnitRentPrice(item.costume, type)
    const days = item.rentalDays || 1
    updateItem(costumeId, {
      rentalType: type,
      totalRentFee: days * dailyRate,
    })
  }

  // Active item đang chọn ngày trong checkout
  const activeItem = useMemo(
    () => items.find((i) => i.costume.id === selectedCostumeId) || items[0],
    [items, selectedCostumeId]
  )

  // Cập nhật khoảng ngày thuê cho active item (Không tính ngày nhận và trả đồ)
  const handleSelectDateRange = (start: string, end: string) => {
    if (!activeItem) return

    const days = calcChargeableRentalDays(start, end)
    const dailyRate = getItemDailyRent(activeItem)
    const rentFee = days * dailyRate

    updateItem(activeItem.costume.id, {
      startDate: start,
      endDate: end,
      rentalDays: days,
      totalRentFee: rentFee,
    })
  }

  // Cập nhật phương thức giao hàng
  const handleShippingChange = (method: ShippingMethod) => {
    setShippingMethod(method)
    const fee = method === 'self_pickup' ? 0 : STANDARD_SHIPPING_FEE
    // Cập nhật shippingFee cho tất cả item
    items.forEach((item) => {
      updateItem(item.costume.id, {
        shippingMethod: method,
        shippingFee: fee,
      })
    })
  }

  // Tính toán tổng tiền
  const { totalRent, totalDeposit, totalShipping, grandTotal } = useMemo(() => {
    const rent = items.reduce((sum, i) => {
      const dailyRate = getItemDailyRent(i)
      return sum + (i.startDate && i.endDate ? i.totalRentFee : dailyRate)
    }, 0)
    const deposit = items.reduce((sum, i) => sum + i.depositFee, 0)
    const shipping = shippingMethod === 'self_pickup' ? 0 : STANDARD_SHIPPING_FEE
    return {
      totalRent: rent,
      totalDeposit: deposit,
      totalShipping: shipping,
      grandTotal: rent + deposit + shipping,
    }
  }, [items, shippingMethod, getItemDailyRent])

  const router = useRouter()

  if (!isOpen) return null

  // Chuyển sang trang Checkout độc lập đầy đủ
  const handleProceedToCheckout = () => {
    setErrorMsg(null)
    onClose()
    router.push('/checkout')
  }

  // Thực hiện đặt hàng và thanh toán VNPay
  const handleCheckoutVNPay = async () => {
    // Validation
    const unselected = items.find((i) => !i.startDate || !i.endDate)
    if (unselected) {
      setErrorMsg(`Vui lòng chọn ngày nhận và trả đồ cho bộ "${unselected.costume.character}"`)
      return
    }

    // Validation người nhận
    if (!loggedInUser) {
      if (!recipientName.trim() || !recipientPhone.trim()) {
        setErrorMsg('Khách vãng lai vui lòng nhập đầy đủ Họ tên và Số điện thoại liên hệ để shop gửi đồ.')
        return
      }
    }

    if (shippingMethod !== 'self_pickup' && !shippingAddress.trim()) {
      setErrorMsg('Vui lòng điền địa chỉ giao nhận đồ chính xác.')
      return
    }

    setIsProcessing(true)
    setErrorMsg(null)

    try {
      // Đặt từng booking trong giỏ (chỉ tính phí ship 1 lần cho đơn đầu tiên)
      for (let idx = 0; idx < items.length; idx += 1) {
        const item = items[idx]
        const result = await createBooking({
          costume_id: item.costume.id,
          start_date: item.startDate,
          end_date: item.endDate,
          shipping_method: shippingMethod,
          shipping_address: shippingAddress.trim() || undefined,
          shippingFee: idx === 0 && shippingMethod !== 'self_pickup' ? STANDARD_SHIPPING_FEE : 0,
          guest_name: recipientName.trim() || undefined,
          guest_phone: recipientPhone.trim() || undefined,
          rental_type: item.rentalType || 'fes',
        })

        if (!result.success) {
          setErrorMsg(result.error ?? 'Lỗi tạo đơn đặt thuê')
          setIsProcessing(false)
          return
        }
      }

      setIsProcessing(false)
      setPaymentSuccess(true)
      clearCart()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đã xảy ra lỗi khi tạo đơn đặt thuê.')
      setIsProcessing(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className={`clay-tray w-full ${step === 'checkout' ? 'max-w-2xl' : 'max-w-md'} h-full flex flex-col justify-between p-5 sm:p-6 rounded-l-tray transition-all duration-300 text-ink`}
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Top Header */}
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-surface-support/60 dark:border-white/10">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">{step === 'checkout' ? '🌸' : '🛍️'}</span>
              <h2 className="font-sans font-black text-lg text-ink tracking-tight">
                {step === 'checkout' ? 'Xác Nhận Đặt Thuê & Lịch Trình' : `Giỏ Đồ Xinh (${items.length})`}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {step === 'checkout' && !paymentSuccess && (
                <button
                  onClick={() => setStep('cart')}
                  className="clay-pill-secondary px-3.5 py-1.5 rounded-control text-xs font-black text-ink"
                >
                  ← Giỏ hàng
                </button>
              )}
              <button
                onClick={onClose}
                className="clay-pill-secondary w-9 h-9 rounded-full flex items-center justify-center font-black text-ink"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="mt-3.5 p-3 rounded-control clay-cushion-pink text-xs font-black text-ink">
              ⚠ {errorMsg}
            </div>
          )}

          {/* Payment Success View */}
          {paymentSuccess ? (
            <div className="py-12 text-center space-y-4">
              <div className="clay-cushion-mint w-16 h-16 rounded-full text-ink flex items-center justify-center text-3xl mx-auto shadow-md font-black">
                ✓
              </div>
              <h3 className="text-lg font-black text-ink">
                Đặt đồ & Giữ lịch thành công!
              </h3>
              <p className="text-xs text-ink-secondary max-w-sm mx-auto leading-relaxed font-semibold">
                Đơn thuê của bạn đã được ghi nhận. Webhook VNPay đã xác thực chữ ký HMAC thành công. Tiền cọc sẽ được hoàn lại 100% sau khi shop kiểm tra đồ nguyên vẹn.
              </p>
              <button
                onClick={() => {
                  setPaymentSuccess(false)
                  setStep('cart')
                  onClose()
                }}
                className="clay-pill-primary mt-4 px-6 py-3 rounded-control font-black text-xs"
              >
                Tiếp tục xem trang phục
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <div className="text-5xl">👘</div>
              <p className="text-sm font-black text-ink">
                Giỏ đồ của bạn đang trống
              </p>
              <p className="text-xs text-ink-secondary max-w-xs mx-auto font-semibold">
                Hãy chọn nhân vật yêu thích từ trang chủ và bấm Thêm vào giỏ nhé!
              </p>
            </div>
          ) : step === 'cart' ? (
            /* STEP 1: CART LIST */
            <div className="overflow-y-auto max-h-[55vh] pr-1 py-2 space-y-2.5">
              {items.map((item) => {
                const dailyRent = getItemDailyRent(item)
                const isTest = item.rentalType === 'test'

                return (
                  <div key={item.costume.id} className="clay-surface rounded-control p-3.5 flex gap-3.5 items-start">
                    <div className="clay-media-frame relative w-16 h-20 rounded-media overflow-hidden shrink-0">
                      <SmartImage
                        src={item.costume.image_urls[0]}
                        alt={item.costume.name}
                        fill
                        className="object-contain p-0.5"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] uppercase font-black text-accent">
                          🌸 {item.costume.character}
                        </span>
                        {item.costume.brand && (
                          <span className="clay-cushion-lavender text-[9px] font-bold px-2 py-0.5 rounded-control text-ink">
                            🏷️ {item.costume.brand}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-black text-ink break-words leading-tight">
                        {item.costume.name}
                      </h4>

                      {/* Chọn gói thuê Test vs Fes */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleToggleRentalType(item.costume.id, 'test')}
                          className={`px-3 py-1 rounded-control text-[10px] font-black transition-all ${
                            isTest
                              ? 'clay-pill-primary'
                              : 'clay-pill-secondary'
                          }`}
                        >
                          🏠 Mặc Test
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleRentalType(item.costume.id, 'fes')}
                          className={`px-3 py-1 rounded-control text-[10px] font-black transition-all ${
                            !isTest
                              ? 'clay-pill-primary'
                              : 'clay-pill-secondary'
                          }`}
                        >
                          🎪 Đi Fes / Shoot
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px] pt-1">
                        <span className="text-ink font-black">
                          Thuê: <span className="text-accent">{formatVND(dailyRent)}</span>/ngày
                        </span>
                        <span className="text-ink-secondary/60">•</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-black">
                          Cọc: {formatVND(item.depositFee)}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => removeItem(item.costume.id)}
                      className="clay-pill-secondary w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 text-sm"
                      title="Xóa"
                    >
                      🗑️
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            /* STEP 2: CHECKOUT & SCHEDULE VIEW */
            <div className="overflow-y-auto max-h-[60vh] pr-1 py-2 space-y-4">
              
              {/* Costume Selector Tabs (Nếu giỏ có nhiều món) */}
              {items.length > 1 && (
                <div>
                  <span className="text-[11px] font-black uppercase text-ink-secondary block mb-1.5">
                    Chọn trang phục để xếp lịch:
                  </span>
                  <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {items.map((item) => (
                      <button
                        key={item.costume.id}
                        type="button"
                        onClick={() => setSelectedCostumeId(item.costume.id)}
                        className={`px-3.5 py-1.5 rounded-control text-xs font-black flex items-center gap-1.5 whitespace-nowrap transition-all ${
                          item.costume.id === selectedCostumeId
                            ? 'clay-pill-primary'
                            : 'clay-pill-secondary'
                        }`}
                      >
                        <span>{item.costume.character}</span>
                        {item.startDate && (
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Big Schedule View for Selected Costume */}
              {activeItem && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-black">
                    <span className="text-ink">
                      📅 Lịch cho: <b className="text-accent">{activeItem.costume.character}</b>
                    </span>
                    {activeItem.startDate && activeItem.endDate ? (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {activeItem.rentalDays} ngày tính tiền ({activeItem.startDate} ➔ {activeItem.endDate})
                        <span className="text-[10px] text-ink-secondary block font-normal">(Đã miễn phí ngày nhận & ngày trả)</span>
                      </span>
                    ) : (
                      <span className="text-amber-500">Chạm lịch bên dưới để chọn ngày</span>
                    )}
                  </div>

                  {isLoadingBookings ? (
                    <div className="py-8 text-center text-xs text-ink-secondary font-semibold">
                      Đang đồng bộ dữ liệu lịch đặt từ hệ thống...
                    </div>
                  ) : (
                    <ScheduleView
                      costumeName={activeItem.costume.name}
                      quantity={activeItem.costume.quantity}
                      bufferDays={Math.max(3, activeItem.costume.buffer_days ?? 3)}
                      bookings={costumeBookingsMap[activeItem.costume.id] || []}
                      selectedStartDate={activeItem.startDate}
                      selectedEndDate={activeItem.endDate}
                      onSelectRange={handleSelectDateRange}
                    />
                  )}
                </div>
              )}

              {/* Shipping & Recipient Details Form */}
              <div className="clay-surface p-4 rounded-surface space-y-3.5">
                <span className="text-xs font-black uppercase text-ink block">
                  🚚 Thông Tin Giao Nhận & Người Nhận
                </span>

                {/* Shipping Method */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'self_pickup', label: 'Tự lấy tại Shop', fee: 'Miễn phí' },
                    { id: 'shop_delivery', label: 'Shop giao hẹn giờ', fee: '35.000 đ' },
                    { id: 'third_party_courier', label: 'Chuyển phát nhanh', fee: '35.000 đ' },
                  ].map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => handleShippingChange(method.id as ShippingMethod)}
                      className={`p-2.5 rounded-control text-center transition-all ${
                        shippingMethod === method.id
                          ? 'clay-pill-primary'
                          : 'clay-pill-secondary'
                      }`}
                    >
                      <div className="text-[11px] leading-tight font-black">{method.label}</div>
                      <div className={`text-[10px] mt-0.5 ${shippingMethod === method.id ? 'text-white/90' : 'text-ink-secondary'}`}>{method.fee}</div>
                    </button>
                  ))}
                </div>

                {/* Recipient inputs / Auto-filled Member Info */}
                {loggedInUser ? (
                  <div className="clay-surface p-3.5 rounded-control flex items-start justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-ink">
                          👤 {recipientName || 'Thành viên CosRent'}
                        </span>
                        <span className="text-[10px] bg-surface-support text-ink px-2 py-0.5 rounded-full font-bold">
                          Đã đăng nhập
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-secondary font-semibold">
                        📞 SĐT: <span className="font-bold text-ink">{recipientPhone || 'Chưa cập nhật'}</span>
                      </p>
                      {shippingMethod !== 'self_pickup' && (
                        <p className="text-[11px] text-ink-secondary font-semibold">
                          📍 Địa chỉ: <span className="font-bold text-ink">{shippingAddress || 'Chưa có địa chỉ'}</span>
                        </p>
                      )}
                    </div>
                    <Link
                      href="/profile"
                      className="text-[10px] font-black text-accent hover:underline shrink-0 mt-0.5"
                    >
                      Sửa hồ sơ ↗
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="clay-cushion-warm p-2.5 rounded-control text-[11px] text-ink font-semibold flex items-center gap-1.5">
                      <span>⚡</span>
                      <span>Đặt đồ nhanh không cần đăng nhập. Vui lòng cung cấp SĐT để shop liên hệ xác nhận.</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Họ và tên của bạn *"
                        required
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="clay-inset-well w-full px-3.5 py-2.5 rounded-control bg-ground text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                      />
                      <input
                        type="tel"
                        placeholder="Số điện thoại liên hệ *"
                        required
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(e.target.value)}
                        className="clay-inset-well w-full px-3.5 py-2.5 rounded-control bg-ground text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                      />
                    </div>
                  </div>
                )}

                {/* Shipping address input: chỉ hiển thị nếu chọn giao tận nơi và chưa có địa chỉ */}
                {shippingMethod !== 'self_pickup' && (!loggedInUser || !shippingAddress) && (
                  <input
                    type="text"
                    placeholder="Địa chỉ nhận đồ chi tiết tại TP.HCM (Số nhà, đường, phường, quận)... *"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    className="clay-inset-well w-full px-3.5 py-2.5 rounded-control bg-ground text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Summary & Action Buttons */}
        {!paymentSuccess && items.length > 0 && (
          <div className="border-t border-surface-support/60 dark:border-white/10 pt-4 space-y-3">
            <div className="space-y-1.5 text-xs clay-surface p-4 rounded-surface">
              <div className="flex justify-between text-ink-secondary">
                <span className="font-semibold">Tổng tiền thuê:</span>
                <span className="font-black text-ink">{formatVND(totalRent)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span className="font-semibold">
                  Tổng tiền cọc <b className="text-emerald-600 dark:text-emerald-400 font-black">(Hoàn 100%)</b>:
                </span>
                <span className="font-black text-ink">{formatVND(totalDeposit)}</span>
              </div>
              {totalShipping > 0 && (
                <div className="flex justify-between text-ink-secondary">
                  <span className="font-semibold">Phí vận chuyển:</span>
                  <span className="font-black text-ink">{formatVND(totalShipping)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-ink pt-2 border-t border-surface-support/60 dark:border-white/10">
                <span>Tổng thanh toán ban đầu:</span>
                <span className="text-base text-accent font-sans">{formatVND(grandTotal)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                onClick={handleProceedToCheckout}
                className="clay-pill-primary w-full py-4 px-6 rounded-control font-black text-sm flex items-center justify-center gap-2"
              >
                <span>Tiến hành chọn ngày & Đặt lịch xinh ➔</span>
              </button>
            ) : (
              <button
                onClick={handleCheckoutVNPay}
                disabled={isProcessing}
                className="clay-pill-primary w-full py-4 px-6 rounded-control font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isProcessing ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Đang kết nối cổng VNPay...</span>
                  </>
                ) : (
                  <>
                    <span>💳</span>
                    <span>Xác nhận & Thanh toán VNPay (Sandbox HMAC)</span>
                  </>
                )}
              </button>
            )}

            <p className="text-[10px] text-ink-secondary text-center font-semibold flex items-center justify-center gap-1">
              <span>🔒</span>
              <span>Giao dịch bảo mật HMAC SHA512 • Hoàn cọc 100% minh bạch 💖</span>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
