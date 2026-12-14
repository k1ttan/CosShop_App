'use client'

import React, { useState, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { signIn } from '@/lib/supabase/actions'

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect') || '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const res = await signIn({ email, password })
      if (!res.success) {
        setError(res.error || 'Đăng nhập không thành công. Vui lòng kiểm tra lại.')
        setLoading(false)
        return
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('cosrent-auth-change'))
      }

      if (res.isAdmin && redirect === '/') {
        router.push('/dashboard')
      } else {
        router.push(redirect)
      }
      router.refresh()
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
          Đăng nhập hệ thống
        </h2>
        <p className="mt-2 text-center text-xs font-medium text-ink-secondary">
          Chưa có tài khoản?{' '}
          <Link
            href="/register"
            className="font-black text-accent hover:underline underline-offset-4"
          >
            Đăng ký ngay
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="clay-tray rounded-tray py-8 px-6 sm:px-8 shadow-xl space-y-5">
          {searchParams.get('confirmed') === 'true' && (
            <div className="p-4 rounded-control clay-cushion-mint text-ink text-xs font-bold flex items-center gap-2">
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span>Xác thực email thành công! Bạn có thể đăng nhập ngay bây giờ.</span>
            </div>
          )}

          {searchParams.get('error') === 'auth_confirmation_failed' && (
            <div className="p-4 rounded-control clay-cushion-warm text-ink text-xs font-bold flex items-center gap-2">
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>Liên kết xác thực đã được sử dụng hoặc đã hết hạn. Nếu đã xác thực trước đó, bạn có thể đăng nhập trực tiếp bên dưới.</span>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-control clay-cushion-pink text-ink text-xs font-black flex items-center gap-2">
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-control clay-inset-well text-ink text-sm font-semibold outline-none focus:ring-2 focus:ring-[var(--focus)]"
              />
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
                    <span>Đang đăng nhập...</span>
                  </>
                ) : (
                  <span>Đăng nhập</span>
                )}
              </button>
            </div>
          </form>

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

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-zinc-950 flex items-center justify-center text-white text-xs font-black">Đang tải trang đăng nhập...</div>}>
      <LoginForm />
    </Suspense>
  )
}
