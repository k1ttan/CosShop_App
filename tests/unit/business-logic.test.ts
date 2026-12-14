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
