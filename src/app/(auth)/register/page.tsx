'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { signUp } from '@/lib/supabase/actions'

import { evaluatePasswordStrength } from '@/lib/validations/password'
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter'

export default function RegisterPage() {
  const router = useRouter()

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    fullName: '',
    phone: '',
    defaultAddress: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    // Kiểm tra quy chuẩn mật khẩu an toàn
    const strength = evaluatePasswordStrength(formData.password)
    if (!strength.isValid) {
      setError(strength.errorMessage || 'Mật khẩu chưa đáp ứng tiêu chuẩn an toàn')
      return
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Mật khẩu xác nhận không khớp')
      return
    }

    setLoading(true)

    try {
      const res = await signUp({
        email: formData.email,
        password: formData.password,
        full_name: formData.fullName,
        phone: formData.phone,
        default_address: formData.defaultAddress,
      })

      if (!res.success) {
        setError(res.error || 'Đăng ký không thành công. Vui lòng thử lại.')
        setLoading(false)
        return
      }

      if (res.needsEmailConfirmation) {
        setNeedsConfirmation(true)
        setLoading(false)
        return
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('cosrent-auth-change'))
      }

      setSuccess(true)
      setTimeout(() => {
        router.push('/login')
      }, 1500)
    } catch {
      setError('Đã xảy ra lỗi kết nối, vui lòng thử lại sau.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-ground text-ink flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        <Link href="/" className="flex items-center justify-center gap-3 group mb-6">
          <div className="w-14 h-14 rounded-full clay-cushion-pink flex items-center justify-center text-ink shadow-md group-hover:scale-105 transition-transform">
            <span className="text-2xl font-bold">👘</span>
          </div>
          <div>
            <span className="font-sans font-black text-2xl tracking-tight text-ink">
              CosRent
            </span>
            <span className="block text-[11px] font-black tracking-wider text-accent uppercase -mt-0.5">
              Cosplay Rental
            </span>
          </div>
        </Link>
        <h2 className="text-center font-sans text-2xl font-black tracking-tight text-ink uppercase">
          Tạo tài khoản mới
        </h2>
        <p className="mt-2 text-center text-xs font-medium text-ink-secondary">
          Đã có tài khoản?{' '}
          <Link
            href="/login"
            className="font-black text-accent hover:underline underline-offset-4"
          >
            Đăng nhập ngay
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="clay-tray rounded-tray py-8 px-6 sm:px-8 shadow-xl space-y-5">
          {error && (
            <div className="p-4 rounded-control clay-cushion-pink text-ink text-xs font-black flex items-center gap-2">
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-4 rounded-control clay-cushion-mint text-ink text-xs font-bold flex items-center gap-2">
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span>Đăng ký thành công! Đang chuyển hướng sang trang đăng nhập...</span>
            </div>
          )}

          {needsConfirmation && (
            <div className="p-5 rounded-control clay-cushion-lavender text-ink text-xs font-semibold space-y-3">
              <div className="flex items-center gap-2 font-black text-sm text-ink">
                <span>📧 Kiểm tra email để kích hoạt tài khoản!</span>
              </div>
              <p className="leading-relaxed text-ink-secondary font-medium">
                Hệ thống đã gửi một liên kết xác thực đến <strong>{formData.email}</strong>. Vui lòng bấm vào liên kết trong hộp thư (bao gồm cả thư mục Spam) để hoàn tất kích hoạt tài khoản.
              </p>
              <div className="mt-4 flex gap-2">
                <Link
                  href="/login"
                  className="clay-pill-primary px-4 py-2 font-black text-xs"
                >
                  Đến trang Đăng nhập
                </Link>
              </div>
            </div>
          )}

          {!needsConfirmation && (
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label
                htmlFor="fullName"
                className="block text-xs font-black uppercase tracking-wider text-ink"
              >
                Họ và tên
              </label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                required
                value={formData.fullName}
                onChange={handleChange}
                placeholder="Nguyễn Văn A"
                className="w-full px-4 py-3 rounded-control clay-inset-well text-ink text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--focus)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="phone"
                className="block text-xs font-black uppercase tracking-wider text-ink"
              >
                Số điện thoại
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                value={formData.phone}
                onChange={handleChange}
                placeholder="0912345678"
                className="w-full px-4 py-3 rounded-control clay-inset-well text-ink text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--focus)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="defaultAddress"
                className="block text-xs font-black uppercase tracking-wider text-ink"
              >
                Địa chỉ nhận đồ
              </label>
              <input
                id="defaultAddress"
                name="defaultAddress"
                type="text"
                value={formData.defaultAddress}
                onChange={handleChange}
                placeholder="Số nhà, tên đường, Phường/Xã, Quận/Huyện"
                className="w-full px-4 py-3 rounded-control clay-inset-well text-ink text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--focus)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-black uppercase tracking-wider text-ink"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="name@example.com"
                className="w-full px-4 py-3 rounded-control clay-inset-well text-ink text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--focus)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-black uppercase tracking-wider text-ink"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Ít nhất 8 ký tự, gồm Hoa, Thường, Số"
                  className="w-full px-4 py-3 pr-10 rounded-control clay-inset-well text-ink text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--focus)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs opacity-60 hover:opacity-100 transition-opacity"
                  title={showPassword ? 'Ẩn' : 'Hiện'}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>

              {/* Password strength & criteria checklist */}
              <PasswordStrengthMeter password={formData.password} />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-black uppercase tracking-wider text-ink"
              >
                Xác nhận mật khẩu
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  placeholder="Nhập lại mật khẩu"
                  className="w-full px-4 py-3 pr-10 rounded-control clay-inset-well text-ink text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--focus)]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs opacity-60 hover:opacity-100 transition-opacity"
                  title={showConfirmPassword ? 'Ẩn' : 'Hiện'}
                >
                  {showConfirmPassword ? '🙈' : '👁️'}
                </button>
              </div>
              {formData.confirmPassword && formData.password !== formData.confirmPassword && (
                <p className="mt-1 text-[11px] font-bold text-rose-500">Mật khẩu xác nhận không khớp</p>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 clay-pill-primary text-sm font-black uppercase tracking-wider disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-ink" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Đang đăng ký...</span>
                  </>
                ) : (
                  <span>Tạo tài khoản</span>
                )}
              </button>
            </div>
          </form>
          )}

          <div className="pt-4 border-t border-[var(--border)] text-center">
            <Link
              href="/"
              className="text-xs font-bold text-ink-secondary hover:text-accent transition-colors inline-flex items-center gap-1"
            >
              <span>← Quay lại trang chủ</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
