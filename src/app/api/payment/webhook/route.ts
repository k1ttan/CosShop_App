import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

/**
 * VNPay IPN webhook handler
 * Luôn verify HMAC-SHA512 signature bằng timingSafeEqual trước khi cập nhật DB
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>
    const receivedHash = typeof body.vnp_SecureHash === 'string' ? body.vnp_SecureHash : ''

    const stringParams: Record<string, string> = {}
    for (const [k, v] of Object.entries(body)) {
      if (k === 'vnp_SecureHash' || k === 'vnp_SecureHashType') continue
      if (v !== undefined && v !== null) {
        stringParams[k] = String(v)
      }
    }

    const isValid = verifyVNPaySignature(stringParams, receivedHash)
    if (!isValid) {
      return NextResponse.json(
        { RspCode: '97', Message: 'Invalid signature' },
        { status: 400 }
      )
    }

    const transactionStatus = stringParams.vnp_TransactionStatus
    const bookingId = stringParams.vnp_OrderInfo?.trim()
    const responseCode = stringParams.vnp_ResponseCode

    if (responseCode === '00' && transactionStatus === '00' && bookingId) {
      const supabase = createAdminClient()
      const { data: booking, error: fetchErr } = await supabase
        .from('bookings')
        .select('id, status, payment_status')
        .eq('id', bookingId)
        .maybeSingle()

      if (fetchErr || !booking) {
        return NextResponse.json({ RspCode: '01', Message: 'Order not found' })
      }

      if (booking.payment_status === 'deposit_paid' || booking.payment_status === 'fully_paid') {
        return NextResponse.json({ RspCode: '02', Message: 'Order already confirmed' })
      }

      const nextStatus = booking.status === 'pending' ? 'confirmed' : booking.status
      const { error: updateErr } = await supabase
        .from('bookings')
        .update({
          payment_status: 'deposit_paid',
          status: nextStatus,
        })
        .eq('id', bookingId)

      if (updateErr) {
        console.error('[VNPay webhook] update error:', updateErr.message)
        return NextResponse.json(
          { RspCode: '99', Message: 'Database update failed' },
          { status: 500 }
        )
      }
    }

    return NextResponse.json({ RspCode: '00', Message: 'Confirm Success' })
  } catch (error) {
    console.error('VNPay webhook error:', error)
    return NextResponse.json(
      { RspCode: '99', Message: 'Unknown error' },
      { status: 500 }
    )
  }
}

function verifyVNPaySignature(
  params: Record<string, string>,
  receivedHash: string
): boolean {
  const secretKey = process.env.VNPAY_HASH_SECRET
  if (!secretKey || !receivedHash) return false

  const sortedKeys = Object.keys(params).sort()
  const signData = sortedKeys
    .filter((key) => params[key] !== '' && params[key] !== undefined)
    .map((key) => `${key}=${params[key]}`)
    .join('&')

  const signed = crypto
    .createHmac('sha512', secretKey)
    .update(Buffer.from(signData, 'utf-8'))
    .digest('hex')

  const signedBuf = Buffer.from(signed.toLowerCase(), 'utf8')
  const receivedBuf = Buffer.from(receivedHash.toLowerCase(), 'utf8')
  if (signedBuf.length !== receivedBuf.length) return false
  return crypto.timingSafeEqual(signedBuf, receivedBuf)
}
