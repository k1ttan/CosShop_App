import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  addDaysToDateString,
  calcChargeableRentalDays,
  calcLateFee,
  calcRefundAmount,
  calcShippingFee,
  getDaysBetween,
  getUnitRentPrice,
  isValidBookingTransition,
} from '../../src/lib/utils/helpers.ts'
import { evaluatePasswordStrength } from '../../src/lib/validations/password.ts'
import {
  buildMessagePreviewText,
  mergeIncomingMessage,
  prependOlderMessages,
  replaceOptimisticMessage,
  sortConversationsByLatest,
} from '../../src/lib/utils/chat-helpers.ts'
import type { ChatMessage, Conversation } from '../../src/types/chat.ts'

describe('CosRent Core Business Logic', () => {
  it('calcChargeableRentalDays excludes pickup and return days with minimum 1 day', () => {
    assert.equal(calcChargeableRentalDays('2026-01-01', '2026-01-01'), 1)
    assert.equal(calcChargeableRentalDays('2026-01-01', '2026-01-02'), 1)
    assert.equal(calcChargeableRentalDays('2026-01-01', '2026-01-03'), 1)
    assert.equal(calcChargeableRentalDays('2026-01-01', '2026-01-05'), 3)
    assert.equal(calcChargeableRentalDays('2026-01-30', '2026-02-02'), 2)
  })

  it('addDaysToDateString rolls over month/year boundaries cleanly in local time', () => {
    assert.equal(addDaysToDateString('2026-01-30', 3), '2026-02-02')
    assert.equal(addDaysToDateString('2026-03-02', -3), '2026-02-27')
    assert.equal(getDaysBetween('2026-02-27', '2026-03-02'), 3)
  })

  it('getUnitRentPrice handles test, explicit fes, and rounded fes fallback', () => {
    assert.equal(getUnitRentPrice({ rent_price_per_day: 140000, rent_price_fes: 200000 }, 'test'), 140000)
    assert.equal(getUnitRentPrice({ rent_price_per_day: 140000, rent_price_fes: 200000 }, 'fes'), 200000)
    // 145000 * 1.4 = 203000 -> rounded to nearest 10000 = 200000
    assert.equal(getUnitRentPrice({ rent_price_per_day: 145000, rent_price_fes: null }, 'fes'), 200000)
    // 180000 * 1.4 = 252000 -> rounded to nearest 10000 = 250000
    assert.equal(getUnitRentPrice({ rent_price_per_day: 180000 }, 'fes'), 250000)
  })

  it('calcShippingFee enforces 0 for self_pickup and 35000 for delivery', () => {
    assert.equal(calcShippingFee('self_pickup'), 0)
    assert.equal(calcShippingFee('shop_delivery'), 35000)
    assert.equal(calcShippingFee('third_party_courier'), 35000)
  })

  it('calcLateFee computes overdue days accurately without UTC off-by-one', () => {
    const now = new Date(2026, 11, 14, 22, 30, 0) // 2026-12-14 22:30 local
    assert.equal(calcLateFee(200000, '2026-12-14', 1.5, now), 0)
    assert.equal(calcLateFee(200000, '2026-12-15', 1.5, now), 0)
    assert.equal(calcLateFee(200000, '2026-12-12', 1.5, now), 600000)
  })

  it('calcRefundAmount enforces 100% admin, 80% >= 48h user, 0% < 48h user', () => {
    const now = new Date(2026, 11, 14, 8, 0, 0) // 2026-12-14 08:00 local
    assert.equal(calcRefundAmount(500000, 'admin', '2026-12-14', now), 500000)
    assert.equal(calcRefundAmount(500000, 'user', '2026-12-17', now), 400000)
    assert.equal(calcRefundAmount(500000, 'user', '2026-12-15', now), 0)
  })

  it('isValidBookingTransition enforces the state machine', () => {
    assert.equal(isValidBookingTransition('pending', 'confirmed'), true)
    assert.equal(isValidBookingTransition('confirmed', 'renting'), true) // self_pickup shortcut
    assert.equal(isValidBookingTransition('inspecting', 'deposit_refunded'), true)
    assert.equal(isValidBookingTransition('pending', 'deposit_refunded'), false)
    assert.equal(isValidBookingTransition('cancelled', 'confirmed'), false)
    assert.equal(isValidBookingTransition('deposit_refunded', 'shipping'), false)
  })
})

describe('Security: Password Strength Validation', () => {
  it('evaluatePasswordStrength enforces >= 8 chars, uppercase, lowercase, digit', () => {
    assert.equal(evaluatePasswordStrength('Ab1').isValid, false)
    assert.equal(evaluatePasswordStrength('alllower12').isValid, false)
    assert.equal(evaluatePasswordStrength('ALLUPPER12').isValid, false)
    assert.equal(evaluatePasswordStrength('NoDigitsHere').isValid, false)
    assert.equal(evaluatePasswordStrength('CosRent123').isValid, true)
    assert.equal(evaluatePasswordStrength('CosRent@123!').score, 4)
  })
})

function makeMsg(overrides: Partial<ChatMessage> & { id: string }): ChatMessage {
  return {
    id: overrides.id,
    conversation_id: overrides.conversation_id ?? 'conv-1',
    sender_id: overrides.sender_id ?? 'u-1',
    sender_role: overrides.sender_role ?? 'user',
    content: overrides.content ?? null,
    image_urls: overrides.image_urls ?? [],
    reply_to_id: overrides.reply_to_id ?? null,
    reply_to: overrides.reply_to ?? null,
    context_type: overrides.context_type ?? null,
    context_id: overrides.context_id ?? null,
    context_data: overrides.context_data ?? null,
    is_read: overrides.is_read ?? false,
    created_at: overrides.created_at ?? '2026-12-17T01:00:00.000Z',
    optimistic: overrides.optimistic,
  }
}

describe('Chat Performance & State Reconciliation Helpers', () => {
  it('buildMessagePreviewText summarizes text, image-only, and empty messages cleanly', () => {
    assert.equal(buildMessagePreviewText('  Xin chào shop  ', []), 'Xin chào shop')
    assert.equal(buildMessagePreviewText('', ['https://img/1.webp']), '📷 [Hình ảnh]')
    assert.equal(buildMessagePreviewText(null, []), 'Tin nhắn mới')
  })

  it('mergeIncomingMessage deduplicates IDs and hydrates reply_to + context_data from local state in 0ms', () => {
    const original = makeMsg({
      id: 'm-1',
      sender_role: 'admin',
      content: 'Bộ Raiden còn size M nhé!',
      context_type: 'costume',
      context_id: 'costume-1',
      context_data: {
        type: 'costume',
        id: 'costume-1',
        title: 'Raiden Shogun - Uwowo',
        price: 200000,
      },
    })

    // Realtime payload arrives without hydrated reply_to or context_data
    const realtimeReply = makeMsg({
      id: 'm-2',
      sender_role: 'user',
      content: 'Cho mình chốt thuê ngày mai ạ',
      reply_to_id: 'm-1',
      context_type: 'costume',
      context_id: 'costume-1',
    })

    const afterFirst = mergeIncomingMessage([original], realtimeReply)
    assert.equal(afterFirst.length, 2)
    assert.equal(afterFirst[1].reply_to?.content, 'Bộ Raiden còn size M nhé!')
    assert.equal(afterFirst[1].context_data?.title, 'Raiden Shogun - Uwowo')

    // Duplicate Realtime delivery does not create a second bubble
    const afterDuplicate = mergeIncomingMessage(afterFirst, realtimeReply)
    assert.equal(afterDuplicate.length, 2)
  })

  it('replaceOptimisticMessage handles both normal response and Realtime-before-HTTP race without duplicates', () => {
    const temp = makeMsg({
      id: 'temp-123',
      content: 'Shop ơi tư vấn giúp mình',
      optimistic: true,
      context_type: 'costume',
      context_id: 'c-9',
      context_data: { type: 'costume', id: 'c-9', title: 'Frieren' },
    })
    const confirmed = makeMsg({
      id: 'real-999',
      content: 'Shop ơi tư vấn giúp mình',
      context_type: 'costume',
      context_id: 'c-9',
    })

    // Case A: Server Action returns before Realtime event
    const normalResolved = replaceOptimisticMessage([temp], 'temp-123', confirmed)
    assert.equal(normalResolved.length, 1)
    assert.equal(normalResolved[0].id, 'real-999')
    assert.equal(normalResolved[0].optimistic, false)
    assert.equal(normalResolved[0].context_data?.title, 'Frieren')

    // Case B: Realtime INSERT arrived before Server Action resolved
    const withRealtimeAlready = [temp, makeMsg({ id: 'real-999', content: 'Shop ơi tư vấn giúp mình' })]
    const raceResolved = replaceOptimisticMessage(withRealtimeAlready, 'temp-123', {
      ...confirmed,
      context_data: { type: 'costume', id: 'c-9', title: 'Frieren' },
    })
    assert.equal(raceResolved.length, 1)
    assert.equal(raceResolved[0].id, 'real-999')
    assert.equal(raceResolved[0].optimistic, false)
    assert.equal(raceResolved[0].context_data?.title, 'Frieren')
  })

  it('prependOlderMessages prepends older cursor page without duplicating boundary messages', () => {
    const current = [makeMsg({ id: 'm-3' }), makeMsg({ id: 'm-4' })]
    const older = [makeMsg({ id: 'm-1' }), makeMsg({ id: 'm-2' }), makeMsg({ id: 'm-3' })]
    const combined = prependOlderMessages(current, older)
    assert.deepEqual(
      combined.map((m) => m.id),
      ['m-1', 'm-2', 'm-3', 'm-4']
    )
  })

  it('sortConversationsByLatest orders conversations by most recent last_message_at descending', () => {
    const convs = [
      { id: 'c-old', last_message_at: '2026-12-17T01:00:00.000Z' },
      { id: 'c-new', last_message_at: '2026-12-17T03:00:00.000Z' },
      { id: 'c-mid', last_message_at: '2026-12-17T02:00:00.000Z' },
    ] as Conversation[]

    const sorted = sortConversationsByLatest(convs)
    assert.deepEqual(
      sorted.map((c) => c.id),
      ['c-new', 'c-mid', 'c-old']
    )
  })
})
