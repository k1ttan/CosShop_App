import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format tiền tệ VND
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount)
}

export const formatVND = formatCurrency

/**
 * Parse YYYY-MM-DD as local midnight (avoids UTC offset bugs in GMT+7)
 */
export function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim())
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2]) - 1
    const day = Number(match[3])
    return new Date(year, month, day)
  }
  return new Date(dateStr)
}

/**
 * Format Date as local YYYY-MM-DD (avoids toISOString UTC shift)
 */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Add days to a YYYY-MM-DD date string safely in local time
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr)
  d.setDate(d.getDate() + days)
  return formatLocalDate(d)
}

/**
 * Format ngày tháng kiểu Việt Nam
 */
export function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parseLocalDate(dateStr))
}

/**
 * Tính số ngày chênh lệch (end - start)
 */
export function getDaysBetween(start: string, end: string): number {
  const startDate = parseLocalDate(start)
  const endDate = parseLocalDate(end)
  const diff = endDate.getTime() - startDate.getTime()
  return Math.round(diff / (1000 * 60 * 60 * 24))
}

/**
 * Tính số ngày thuê tính tiền (Chargeable Rental Days):
 * Logic: Không tính ngày nhận và trả đồ.
 * - Nếu khoảng chiếm lịch >= 3 ngày: Số ngày tính tiền = (Ngày trả - Ngày nhận - 1)
 *   (Ví dụ: Nhận ngày 1, Trả ngày 5 -> chiếm 5 ngày -> trừ ngày 1 và ngày 5 còn 3 ngày tính tiền: 5 - 1 - 1 = 3 ngày)
 * - Nếu khoảng chiếm lịch là 1 ngày (nhận & trả cùng ngày) hoặc 2 ngày (nhận ngày 1, trả ngày 2): Tính tối thiểu 1 ngày thuê.
 */
export function calcChargeableRentalDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 1
  const diffDays = getDaysBetween(startDate, endDate)
  if (diffDays <= 1) {
    return 1
  }
  return diffDays - 1
}

/**
 * Phí vận chuyển chuẩn & helper
 */
export const STANDARD_SHIPPING_FEE = 35000

export function calcShippingFee(
  method: 'self_pickup' | 'shop_delivery' | 'third_party_courier'
): number {
  return method === 'self_pickup' ? 0 : STANDARD_SHIPPING_FEE
}

/**
 * Tính đơn giá thuê/ngày chuẩn hóa theo gói Test hoặc Fes/Shoot
 */
export function getUnitRentPrice(
  costume: { rent_price_per_day: number; rent_price_fes?: number | null },
  rentalType: 'test' | 'fes' = 'fes'
): number {
  if (rentalType === 'test') {
    return Number(costume.rent_price_per_day)
  }
  if (costume.rent_price_fes !== null && costume.rent_price_fes !== undefined && Number(costume.rent_price_fes) > 0) {
    return Number(costume.rent_price_fes)
  }
  return Math.round((Number(costume.rent_price_per_day) * 1.4) / 10000) * 10000
}

/**
 * Tính tổng tiền thuê (áp dụng công thức không tính ngày nhận và trả)
 */
export function calcTotalRentFee(pricePerDay: number, startDate: string, endDate: string): number {
  const chargeableDays = calcChargeableRentalDays(startDate, endDate)
  return chargeableDays * pricePerDay
}

/**
 * Tính late fee
 * Rule 3: late_fee = số_ngày_trễ × đơn_giá × late_fee_multiplier
 */
export function calcLateFee(
  pricePerDay: number,
  endDate: string,
  multiplier: number = 1.5,
  now: Date = new Date()
): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const end = parseLocalDate(endDate)
  if (today <= end) return 0
  const overdueDays = getDaysBetween(endDate, formatLocalDate(today))
  return Math.round(overdueDays * pricePerDay * multiplier)
}

/**
 * Tính refund amount theo Rule 5
 */
export function calcRefundAmount(
  depositFee: number,
  cancelledBy: 'user' | 'admin',
  startDate: string,
  now: Date = new Date()
): number {
  if (cancelledBy === 'admin') return depositFee

  const start = parseLocalDate(startDate)
  const hoursUntilStart = (start.getTime() - now.getTime()) / (1000 * 60 * 60)

  if (hoursUntilStart >= 48) return Math.round(depositFee * 0.8)
  return 0
}

/**
 * State machine hợp lệ cho chuyển trạng thái đơn thuê
 */
export const VALID_BOOKING_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'renting', 'cancelled'],
  shipping: ['renting', 'cancelled'],
  renting: ['returned', 'overdue'],
  overdue: ['returned'],
  returned: ['inspecting'],
  inspecting: ['deposit_refunded', 'deposit_withheld'],
  deposit_refunded: [],
  deposit_withheld: [],
  cancelled: [],
}

export function isValidBookingTransition(fromStatus: string, toStatus: string): boolean {
  if (fromStatus === toStatus) return true
  const allowed = VALID_BOOKING_TRANSITIONS[fromStatus]
  if (!allowed) return false
  return allowed.includes(toStatus)
}

/**
 * Map booking status sang label tiếng Việt
 */
export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  renting: 'Đang thuê',
  returned: 'Đã trả',
  inspecting: 'Đang kiểm tra',
  deposit_refunded: 'Đã hoàn cọc',
  deposit_withheld: 'Giữ cọc',
  cancelled: 'Đã huỷ',
  overdue: 'Quá hạn',
}

export const KYC_STATUS_LABELS: Record<string, string> = {
  unsubmitted: 'Chưa xác minh',
  pending: 'Đang chờ duyệt',
  verified: 'Đã xác minh',
  rejected: 'Bị từ chối',
}
