import { NextRequest, NextResponse } from 'next/server'
import { requireAdminUser } from '@/lib/supabase/auth-helpers'
import { getAllBookings } from '@/lib/supabase/queries'
import { isValidBookingTransition } from '@/lib/utils/helpers'

export const dynamic = 'force-dynamic'

// GET /api/admin/bookings — Lấy tất cả booking (admin only)
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminUser()
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status') ?? undefined
    const limit = parseInt(searchParams.get('limit') ?? '100')

    const bookings = await getAllBookings({ status, limit })
    return NextResponse.json(bookings)
  } catch (err) {
    console.error('[GET /api/admin/bookings]', err)
    return NextResponse.json([], { status: 200 })
  }
}

// PATCH /api/admin/bookings — Cập nhật trạng thái booking (admin only)
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminUser()
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }
    const { supabase } = auth

    const body = await request.json() as {
      bookingId: string
      newStatus: string
      conditionOnReturn?: string
    }

    const { bookingId, newStatus, conditionOnReturn } = body

    if (!bookingId || !newStatus) {
      return NextResponse.json({ error: 'bookingId và newStatus là bắt buộc' }, { status: 400 })
    }

    const { data: currentBooking, error: fetchErr } = await supabase
      .from('bookings')
      .select('status')
      .eq('id', bookingId)
      .single()

    if (fetchErr || !currentBooking) {
      return NextResponse.json({ error: 'Không tìm thấy đơn hàng' }, { status: 404 })
    }

    if (!isValidBookingTransition(currentBooking.status, newStatus)) {
      return NextResponse.json(
        { error: `Không thể chuyển trạng thái từ "${currentBooking.status}" sang "${newStatus}"` },
        { status: 400 }
      )
    }

    const updatePayload: Record<string, string | null> = { status: newStatus }

    if (conditionOnReturn) {
      updatePayload.condition_on_return = conditionOnReturn
    }

    if (newStatus === 'deposit_refunded') {
      updatePayload.refund_status = 'refunded'
      updatePayload.payment_status = 'refunded'
    }

    if (newStatus === 'deposit_withheld') {
      updatePayload.refund_status = 'not_applicable'
    }

    if (newStatus === 'cancelled') {
      updatePayload.cancelled_by = 'admin'
    }

    const { data: updatedBooking, error } = await supabase
      .from('bookings')
      .update(updatePayload)
      .eq('id', bookingId)
      .select('id, status, payment_status, refund_status, cancelled_by')
      .single()

    if (error) {
      console.error('[PATCH /api/admin/bookings]', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, booking: updatedBooking })
  } catch (err) {
    console.error('[PATCH /api/admin/bookings]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
