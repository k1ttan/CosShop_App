'use client'

import React, { useState, useMemo } from 'react'
import { format, addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, isToday, isBefore, isAfter, startOfToday, parseISO, isWithinInterval, addDays, subDays } from 'date-fns'

export interface BookingInterval {
  id: string
  start_date: string
  end_date: string
  status: string
}

interface ScheduleViewProps {
  costumeName: string
  quantity: number
  bufferDays?: number
  bookings: BookingInterval[]
  selectedStartDate?: string
  selectedEndDate?: string
  onSelectRange?: (start: string, end: string) => void
  readOnly?: boolean
}

export function ScheduleView({
  costumeName,
  quantity,
  bufferDays = 3,
  bookings,
  selectedStartDate,
  selectedEndDate,
  onSelectRange,
  readOnly = false,
}: ScheduleViewProps) {
  const [currentMonth, setCurrentMonth] = useState<Date>(startOfToday())
  const [selectionMode, setSelectionMode] = useState<'single' | 'multi'>('single')
  const [multiRangeStart, setMultiRangeStart] = useState<string | null>(null)
  const [validationWarning, setValidationWarning] = useState<string | null>(null)
  const today = useMemo(() => startOfToday(), [])

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(monthStart)
  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 })
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 })

  const days = useMemo(() => {
    return eachDayOfInterval({ start: startDate, end: endDate })
  }, [startDate, endDate])

  const effectiveBufferDays = Math.max(3, bufferDays)

  const parsedBookings = useMemo(() => {
    return bookings
      .map((b) => {
        try {
          const bStart = parseISO(b.start_date)
          const bEnd = parseISO(b.end_date)
          if (Number.isNaN(bStart.getTime()) || Number.isNaN(bEnd.getTime())) return null
          return { raw: b, bStart, bEnd }
        } catch {
          return null
        }
      })
      .filter((item): item is { raw: BookingInterval; bStart: Date; bEnd: Date } => item !== null)
  }, [bookings])

  // Pure evaluator works across ALL months (not limited to currentMonth grid)
  const evaluateDateStatus = (day: Date) => {
    const isPast = isBefore(day, today)
    let bookedCount = 0
    let isBuffer = false
    const bookingList: BookingInterval[] = []

    for (const { raw, bStart, bEnd } of parsedBookings) {
      if (isWithinInterval(day, { start: bStart, end: bEnd })) {
        bookedCount += 1
        bookingList.push(raw)
      } else if (quantity === 1) {
        const bufferEnd = addDays(bEnd, effectiveBufferDays)
        if (isAfter(day, bEnd) && !isAfter(day, bufferEnd)) {
          isBuffer = true
        }
      }
    }

    return { bookedCount, isBuffer, isPast, bookingList }
  }

  const dateInfoMap = useMemo(() => {
    const map = new Map<
      string,
      {
        bookedCount: number
        isBuffer: boolean
        isPast: boolean
        bookingList: BookingInterval[]
      }
    >()

    days.forEach((day) => {
      const dayStr = format(day, 'yyyy-MM-dd')
      const isPast = isBefore(day, today)
      let bookedCount = 0
      let isBuffer = false
      const matchedBookings: BookingInterval[] = []

      for (const { raw, bStart, bEnd } of parsedBookings) {
        if (isWithinInterval(day, { start: bStart, end: bEnd })) {
          bookedCount += 1
          matchedBookings.push(raw)
        } else if (quantity === 1) {
          const bufferEnd = addDays(bEnd, effectiveBufferDays)
          if (isAfter(day, bEnd) && !isAfter(day, bufferEnd)) {
            isBuffer = true
          }
        }
      }

      map.set(dayStr, {
        bookedCount,
        isBuffer,
        isPast,
        bookingList: matchedBookings,
      })
    })

    return map
  }, [days, parsedBookings, quantity, effectiveBufferDays, today])

  const parsedSelStart = selectedStartDate ? parseISO(selectedStartDate) : null
  const parsedSelEnd = selectedEndDate ? parseISO(selectedEndDate) : null

  // Ngày mặc thực tế (nằm giữa ngày nhận và ngày trả)
  const actualUsageStart = parsedSelStart && parsedSelEnd ? addDays(parsedSelStart, 1) : null
  const actualUsageEnd = parsedSelStart && parsedSelEnd ? subDays(parsedSelEnd, 1) : null

  // Kiểm tra 1 ngày cụ thể có khả dụng hay không (kể cả ngày nằm ở tháng trước/sau)
  const checkDayAvailability = (day: Date): { available: boolean; reason?: string } => {
    const info = evaluateDateStatus(day)

    if (info.isPast) {
      return { available: false, reason: `Ngày ${format(day, 'dd/MM/yyyy')} là ngày trong quá khứ.` }
    }
    if (info.bookedCount >= quantity) {
      return { available: false, reason: `Ngày ${format(day, 'dd/MM/yyyy')} đã kín lịch thuê.` }
    }
    if (info.isBuffer) {
      return { available: false, reason: `Ngày ${format(day, 'dd/MM/yyyy')} thuộc vùng đệm ${effectiveBufferDays} ngày giặt sấy của shop.` }
    }
    return { available: true }
  }

  // Kiểm tra vùng đệm 2 chiều: ngày trả (returnDay) không được cách đơn kế tiếp < effectiveBufferDays
  const checkReturnBufferConflict = (returnDay: Date): string | null => {
    if (quantity !== 1) return null
    for (const { bStart } of parsedBookings) {
      if (isAfter(bStart, returnDay) && !isAfter(bStart, addDays(returnDay, effectiveBufferDays))) {
        return `Ngày trả ${format(returnDay, 'dd/MM/yyyy')} cần cách đơn tiếp theo (${format(bStart, 'dd/MM/yyyy')}) ít nhất ${effectiveBufferDays} ngày để shop giặt sấy.`
      }
    }
    return null
  }

  // Xử lý click ngày để chọn khoảng
  const handleDayClick = (day: Date) => {
    if (readOnly || !onSelectRange) return

    setValidationWarning(null)

    // Kiểm tra ngày click
    const clickCheck = checkDayAvailability(day)
    if (!clickCheck.available) {
      setValidationWarning(clickCheck.reason || 'Ngày này không thể chọn.')
      return
    }

    if (selectionMode === 'single') {
      // ── CHẾ ĐỘ THUÊ 1 NGÀY: Tự động chọn 2 ngày kế bên làm ngày nhận và trả ──
      const pickupDay = subDays(day, 1)
      const returnDay = addDays(day, 1)

      const pickupCheck = checkDayAvailability(pickupDay)
      if (!pickupCheck.available) {
        setValidationWarning(
          `Không thể chọn mặc ngày ${format(day, 'dd/MM/yyyy')} vì ngày nhận đồ phía trước (${format(pickupDay, 'dd/MM/yyyy')}) ${
            pickupCheck.reason?.toLowerCase() || 'không khả dụng'
          }`
        )
        return
      }

      const returnCheck = checkDayAvailability(returnDay)
      if (!returnCheck.available) {
        setValidationWarning(
          `Không thể chọn mặc ngày ${format(day, 'dd/MM/yyyy')} vì ngày trả đồ phía sau (${format(returnDay, 'dd/MM/yyyy')}) ${
            returnCheck.reason?.toLowerCase() || 'không khả dụng'
          }`
        )
        return
      }

      const nextBufferMsg = checkReturnBufferConflict(returnDay)
      if (nextBufferMsg) {
        setValidationWarning(nextBufferMsg)
        return
      }

      const startStr = format(pickupDay, 'yyyy-MM-dd')
      const endStr = format(returnDay, 'yyyy-MM-dd')
      onSelectRange(startStr, endStr)
    } else {
      // ── CHẾ ĐỘ THUÊ NHIỀU NGÀY: Click ngày đầu và ngày cuối, tự động mở rộng 2 ngày ngoài cùng làm ngày nhận & trả ──
      if (!multiRangeStart) {
        // Click lần 1: Chọn ngày bắt đầu mặc
        setMultiRangeStart(format(day, 'yyyy-MM-dd'))
      } else {
        // Click lần 2: Đã có ngày đầu, click ngày cuối
        const d1 = parseISO(multiRangeStart)
        const d2 = day

        const startUseDay = isBefore(d2, d1) ? d2 : d1
        const endUseDay = isBefore(d2, d1) ? d1 : d2

        // Tự động mở rộng 2 ngày ngoài cùng làm ngày nhận & trả
        const pickupDay = subDays(startUseDay, 1)
        const returnDay = addDays(endUseDay, 1)

        // Kiểm tra toàn bộ chuỗi từ ngày nhận đến ngày trả
        const entireInterval = eachDayOfInterval({ start: pickupDay, end: returnDay })
        const conflictDay = entireInterval.find((d) => !checkDayAvailability(d).available)

        if (conflictDay) {
          const err = checkDayAvailability(conflictDay)
          setValidationWarning(
            `Khoảng ngày thuê từ ${format(startUseDay, 'dd/MM/yyyy')} đến ${format(endUseDay, 'dd/MM/yyyy')} không thể đặt vì ngày ${format(conflictDay, 'dd/MM/yyyy')} ${
              err.reason?.toLowerCase() || 'không khả dụng'
            }`
          )
          setMultiRangeStart(null)
          return
        }

        const nextBufferMsg = checkReturnBufferConflict(returnDay)
        if (nextBufferMsg) {
          setValidationWarning(nextBufferMsg)
          setMultiRangeStart(null)
          return
        }

        const startStr = format(pickupDay, 'yyyy-MM-dd')
        const endStr = format(returnDay, 'yyyy-MM-dd')
        onSelectRange(startStr, endStr)
        setMultiRangeStart(null)
      }
    }
  }

  return (
    <div className="clay-tray p-4 sm:p-6 space-y-4 select-none">
      {/* Schedule Header & Month/Year Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <span className="text-[11px] font-bold uppercase text-[var(--dp-color-accent)] tracking-wider block">
            🌸 Lịch Đặt Thuê (Schedule View) {costumeName ? `• ${costumeName}` : ''}
          </span>
          <div className="flex items-center gap-2 mt-1">
            {/* Dropdown chọn Tháng */}
            <select
              value={currentMonth.getMonth()}
              onChange={(e) => {
                const newMonthIndex = parseInt(e.target.value, 10)
                const updated = new Date(currentMonth.getFullYear(), newMonthIndex, 1)
                setCurrentMonth(updated)
              }}
              className="clay-pill-secondary text-[var(--dp-color-ink)] font-bold text-xs px-3.5 py-1.5 outline-none cursor-pointer"
              title="Chọn tháng"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i} className="bg-white dark:bg-[#251e2f] text-zinc-900 dark:text-zinc-100">
                  Tháng {i + 1}
                </option>
              ))}
            </select>

            {/* Dropdown chọn Năm */}
            <select
              value={currentMonth.getFullYear()}
              onChange={(e) => {
                const newYear = parseInt(e.target.value, 10)
                const updated = new Date(newYear, currentMonth.getMonth(), 1)
                setCurrentMonth(updated)
              }}
              className="clay-pill-secondary text-[var(--dp-color-ink)] font-bold text-xs px-3.5 py-1.5 outline-none cursor-pointer"
              title="Chọn năm"
            >
              {Array.from({ length: 7 }, (_, i) => {
                const yearVal = today.getFullYear() - 1 + i
                return (
                  <option key={yearVal} value={yearVal} className="bg-white dark:bg-[#251e2f] text-zinc-900 dark:text-zinc-100">
                    Năm {yearVal}
                  </option>
                )
              })}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
            className="w-8 h-8 rounded-full clay-pill-secondary flex items-center justify-center text-xs font-bold cursor-pointer"
            title="Tháng trước"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setCurrentMonth(startOfToday())}
            className="px-3.5 py-1.5 rounded-full clay-pill-secondary text-[11px] font-bold cursor-pointer"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
            className="w-8 h-8 rounded-full clay-pill-secondary flex items-center justify-center text-xs font-bold cursor-pointer"
            title="Tháng sau"
          >
            ›
          </button>
        </div>
      </div>

      {/* ── BỘ CHỌN CHẾ ĐỘ THUÊ: 1 NGÀY HOẶC NHIỀU NGÀY ── */}
      {!readOnly && (
        <div className="p-3.5 rounded-surface clay-surface space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[var(--dp-color-ink)]">
              ⚡ Chế độ chọn lịch:
            </span>
            <div className="inline-flex rounded-control p-1 clay-inset-well gap-1">
              <button
                type="button"
                onClick={() => {
                  setSelectionMode('single')
                  setMultiRangeStart(null)
                  setValidationWarning(null)
                }}
                className={`px-3.5 py-1 rounded-control text-xs font-bold transition-all cursor-pointer ${
                  selectionMode === 'single'
                    ? 'clay-pill-primary'
                    : 'text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)]'
                }`}
              >
                Thuê 1 ngày
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectionMode('multi')
                  setMultiRangeStart(null)
                  setValidationWarning(null)
                }}
                className={`px-3.5 py-1 rounded-control text-xs font-bold transition-all cursor-pointer ${
                  selectionMode === 'multi'
                    ? 'clay-pill-primary'
                    : 'text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)]'
                }`}
              >
                Thuê nhiều ngày
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[var(--dp-color-ink-secondary)] font-medium leading-relaxed">
            {selectionMode === 'single' ? (
              <span>
                💡 <b>Thuê 1 ngày:</b> Chạm vào đúng 1 ngày bạn muốn mặc đồ, hệ thống sẽ <b>tự động chọn thêm 2 ngày kế bên</b> làm ngày nhận (hôm trước) và ngày trả (hôm sau).
              </span>
            ) : (
              <span>
                💡 <b>Thuê nhiều ngày:</b> Chạm <b>ngày bắt đầu mặc</b> và <b>ngày kết thúc mặc</b>, hệ thống sẽ <b>tự động mở rộng 2 ngày ngoài cùng</b> làm ngày nhận và ngày trả đồ.
                {multiRangeStart && (
                  <span className="block mt-1 text-[var(--dp-color-accent)] font-bold">
                    👉 Đã chọn ngày bắt đầu mặc: {format(parseISO(multiRangeStart), 'dd/MM/yyyy')}. Hãy bấm tiếp ngày kết thúc!
                  </span>
                )}
              </span>
            )}
          </p>
        </div>
      )}

      {/* Warning message nếu chọn chạm vùng cấm */}
      {validationWarning && (
        <div className="px-3.5 py-2.5 rounded-2xl clay-cushion-warm text-xs font-bold animate-in fade-in">
          ⚠ {validationWarning}
        </div>
      )}

      {/* Weekday Header */}
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[var(--dp-color-ink-secondary)] uppercase pb-1 border-b border-white/60 dark:border-white/10">
        <div>T2</div>
        <div>T3</div>
        <div>T4</div>
        <div>T5</div>
        <div>T6</div>
        <div className="text-purple-600 dark:text-purple-400">T7</div>
        <div className="text-pink-600 dark:text-pink-400">CN</div>
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const dayStr = format(day, 'yyyy-MM-dd')
          const isCurrMonth = isSameMonth(day, currentMonth)
          const info = dateInfoMap.get(dayStr)
          const isDayToday = isToday(day)

          const isBooked = (info?.bookedCount ?? 0) >= quantity
          const isBuffer = Boolean(info?.isBuffer)
          const isPast = Boolean(info?.isPast)

          const isPickup = parsedSelStart ? isSameDay(day, parsedSelStart) : false
          const isReturn = parsedSelEnd ? isSameDay(day, parsedSelEnd) : false
          const isSelectedRange =
            parsedSelStart && parsedSelEnd && isWithinInterval(day, { start: parsedSelStart, end: parsedSelEnd })
          const isWearingDay =
            actualUsageStart && actualUsageEnd && isWithinInterval(day, { start: actualUsageStart, end: actualUsageEnd })

          const isPendingMultiStart = multiRangeStart ? isSameDay(day, parseISO(multiRangeStart)) : false

          let cellClass = 'clay-cushion-mint text-xs'

          if (!isCurrMonth) {
            cellClass = 'bg-transparent text-zinc-300 dark:text-zinc-700 opacity-20 border-transparent shadow-none'
          } else if (isPast) {
            cellClass = 'bg-black/5 dark:bg-white/5 text-zinc-400 dark:text-zinc-600 opacity-50 cursor-not-allowed shadow-none'
          } else if (isBooked) {
            cellClass = 'bg-rose-400/80 dark:bg-rose-900/60 text-white font-bold cursor-not-allowed shadow-sm'
          } else if (isBuffer) {
            cellClass = 'clay-cushion-warm text-xs cursor-not-allowed'
          }

          if (isSelectedRange && !isPast && !isBooked && !isBuffer) {
            if (isPickup || isReturn) {
              cellClass = 'clay-cushion-lavender ring-2 ring-purple-400 shadow-md font-bold'
            } else if (isWearingDay) {
              cellClass = 'clay-cushion-pink ring-2 ring-pink-400 shadow-md font-bold'
            }
          }

          if (isPendingMultiStart) {
            cellClass = 'clay-cushion-lavender ring-2 ring-purple-400 animate-pulse font-bold'
          }

          return (
            <div
              key={dayStr}
              onClick={() => handleDayClick(day)}
              className={`min-h-[48px] sm:min-h-[54px] p-1.5 rounded-xl transition-all flex flex-col justify-between ${cellClass} ${
                !readOnly && !isPast && !isBooked && !isBuffer
                  ? 'hover:scale-[1.04] cursor-pointer'
                  : ''
              } ${isDayToday ? 'ring-2 ring-[var(--dp-color-accent)] ring-offset-1' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[12px] font-bold ${isBooked || isBuffer || isSelectedRange ? 'font-black' : ''}`}>
                  {format(day, 'd')}
                </span>
                {isDayToday && !isSelectedRange && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--dp-color-accent)]" title="Hôm nay" />
                )}
              </div>

              <div className="flex justify-end">
                {isPendingMultiStart ? (
                  <span className="text-[9px] font-bold uppercase">Bắt đầu</span>
                ) : isSelectedRange ? (
                  <span className="text-[9px] font-bold uppercase tracking-tight">
                    {isPickup ? 'Nhận' : isReturn ? 'Trả' : 'Mặc'}
                  </span>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>

      {/* Note nhỏ giải thích trực quan trạng thái màu sắc theo yêu cầu */}
      <div className="clay-surface p-3.5 rounded-2xl text-[11px] space-y-1.5">
        <span className="font-bold text-[var(--dp-color-ink)] block">
          📌 Trạng thái lịch:
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-medium text-[var(--dp-color-ink-secondary)]">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-md bg-rose-400/80 shrink-0 shadow-xs" />
            <span>Kín lịch</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-md clay-cushion-warm shrink-0 shadow-xs" />
            <span>Giặt sấy (3 ngày)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-md clay-cushion-mint shrink-0 shadow-xs" />
            <span>Trống lịch</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-md clay-cushion-pink shrink-0 shadow-xs" />
            <span>Đang chọn (Nhận/Mặc/Trả)</span>
          </div>
        </div>
      </div>
    </div>
  )
}
