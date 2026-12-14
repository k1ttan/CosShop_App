'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { evaluatePasswordStrength } from '@/lib/validations/password'
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter'

interface Profile {
  id: string
  full_name: string | null
  phone: string | null
  default_address: string | null
  avatar_url: string | null
  kyc_status: 'unsubmitted' | 'pending' | 'verified' | 'rejected'
  is_admin: boolean
  created_at: string
}

interface PendingRequest {
  id: string
  requested_full_name: string | null
  requested_phone: string | null
  requested_default_address: string | null
  requested_avatar_url: string | null
  status: 'pending'
  created_at: string
}

type ActiveTab = 'info' | 'password'

const KYC_BADGE: Record<string, { label: string; color: string; icon: string }> = {
  unsubmitted: {
    label: 'Chưa xác minh',
    color: 'clay-surface text-ink-secondary',
    icon: '⬜',
  },
  pending: {
    label: 'Đang chờ duyệt',
    color: 'clay-cushion-warm text-ink',
    icon: '⏳',
  },
  verified: {
    label: 'Đã xác minh ✓',
    color: 'clay-cushion-mint text-ink',
    icon: '✅',
  },
  rejected: {
    label: 'Bị từ chối',
    color: 'clay-cushion-pink text-ink',
    icon: '❌',
  },
}

export default function ProfilePage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [profile, setProfile] = useState<Profile | null>(null)
  const [email, setEmail] = useState<string>('')
  const [pendingRequest, setPendingRequest] = useState<PendingRequest | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<ActiveTab>('info')

  // Form state for editing
  const [formFullName, setFormFullName] = useState('')
  const [formPhone, setFormPhone] = useState('')
  const [formAddress, setFormAddress] = useState('')
  const [formAvatarUrl, setFormAvatarUrl] = useState<string | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  // Password form
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Submission states
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const fetchProfile = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/profile')
      if (res.status === 401) {
        router.push('/login')
        return
      }
      const data = await res.json()
      if (data.error) {
        setErrorMsg(data.error)
        return
      }
      setProfile(data.profile)
      setEmail(data.email ?? '')
      setPendingRequest(data.pendingRequest)

      // Điền form từ profile hiện tại
      setFormFullName(data.profile?.full_name ?? '')
      setFormPhone(data.profile?.phone ?? '')
      setFormAddress(data.profile?.default_address ?? '')
      setFormAvatarUrl(data.profile?.avatar_url ?? null)
    } catch {
      setErrorMsg('Không thể tải thông tin hồ sơ')
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    void fetchProfile()
  }, [fetchProfile])

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Preview local
    const reader = new FileReader()
    reader.onload = (ev) => setAvatarPreview(ev.target?.result as string)
    reader.readAsDataURL(file)

    // Upload to storage
    setUploadingAvatar(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Lỗi upload ảnh')
      }
      setFormAvatarUrl(data.url)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi upload ảnh đại diện')
      setAvatarPreview(null)
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleSubmitInfoChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setSuccessMsg(null)
    setErrorMsg(null)

    try {
      const currentProfile = profile
      const payload: Record<string, string | null> = {}

      if (formFullName !== (currentProfile?.full_name ?? '')) {
        payload.full_name = formFullName || null
      }
      if (formPhone !== (currentProfile?.phone ?? '')) {
        payload.phone = formPhone || null
      }
      if (formAddress !== (currentProfile?.default_address ?? '')) {
        payload.default_address = formAddress || null
      }
      if (formAvatarUrl !== (currentProfile?.avatar_url ?? null)) {
        payload.avatar_url = formAvatarUrl
      }

      if (Object.keys(payload).length === 0) {
        setErrorMsg('Bạn chưa thay đổi thông tin nào')
        return
      }

      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()

      if (!res.ok) {
        setErrorMsg(data.error ?? 'Lỗi gửi yêu cầu')
        return
      }

      setSuccessMsg('✨ Yêu cầu thay đổi đã được gửi! Admin sẽ duyệt và cập nhật hồ sơ của bạn sớm nhất có thể.')
      await fetchProfile()
    } catch {
      setErrorMsg('Lỗi kết nối. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordMsg(null)

    const strength = evaluatePasswordStrength(newPassword)
    if (!strength.isValid) {
      setPasswordMsg({ type: 'error', text: strength.errorMessage || 'Mật khẩu chưa đáp ứng tiêu chuẩn an toàn' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Mật khẩu xác nhận không khớp' })
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/profile/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword }),
      })
      const data = await res.json()

      if (!res.ok) {
        setPasswordMsg({ type: 'error', text: data.error ?? 'Lỗi đổi mật khẩu' })
        return
      }

      setPasswordMsg({ type: 'success', text: '🔒 Đổi mật khẩu thành công!' })
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      setPasswordMsg({ type: 'error', text: 'Lỗi kết nối. Vui lòng thử lại.' })
    } finally {
      setSubmitting(false)
    }
  }

  const currentAvatar = avatarPreview ?? formAvatarUrl ?? profile?.avatar_url
  const kycBadge = KYC_BADGE[profile?.kyc_status ?? 'unsubmitted']

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ground">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-full border-4 border-accent/30 border-t-accent animate-spin mx-auto" />
          <p className="text-sm font-bold text-ink-secondary">Đang tải hồ sơ...</p>
        </div>
      </div>
    )
  }

  const handleGoBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer) {
      router.back()
    } else {
      router.push('/')
    }
  }

  return (
    <main className="min-h-screen pb-28 sm:pb-12 pt-4 sm:pt-6 px-4 max-w-2xl mx-auto space-y-5 text-ink">
      {/* ── Nút quay về (Back Button) ── */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleGoBack}
          className="clay-pill-secondary inline-flex items-center gap-2 px-4 py-2 rounded-control text-xs font-black text-ink group cursor-pointer"
          title="Quay lại trang trước"
        >
          <span className="text-sm transition-transform group-hover:-translate-x-0.5">←</span>
          <span>Quay lại</span>
        </button>

        <Link
          href="/"
          className="clay-pill-secondary inline-flex items-center gap-1.5 px-4 py-2 rounded-control text-xs font-black text-ink"
        >
          <span>🌸</span>
          <span>Về Trang Chủ</span>
        </Link>
      </div>

      {/* ── Hero Header ── */}
      <div className="clay-cushion-pink rounded-surface p-6 sm:p-7 relative overflow-hidden shadow-lg">
        <div className="relative flex items-center gap-5">
          {/* Avatar */}
          <div className="relative group shrink-0">
            <div className="clay-inset-well relative w-20 h-20 rounded-control overflow-hidden bg-ground">
              {currentAvatar ? (
                <Image
                  src={currentAvatar}
                  alt="Avatar"
                  width={80}
                  height={80}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl">
                  🌸
                </div>
              )}
              {uploadingAvatar && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                </div>
              )}
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={!!pendingRequest || uploadingAvatar}
              className="clay-pill-secondary absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full flex items-center justify-center shadow-md text-xs font-black disabled:opacity-50 disabled:cursor-not-allowed"
              title="Đổi ảnh đại diện"
            >
              📷
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarFileChange}
            />
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="font-sans font-black text-xl sm:text-2xl text-ink truncate">
              {profile?.full_name ?? 'Chưa cập nhật tên'}
            </h1>
            <p className="text-ink-secondary text-sm font-semibold truncate">{email}</p>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-control text-[11px] font-black ${kycBadge.color}`}>
                {kycBadge.icon} {kycBadge.label}
              </span>
              {profile?.is_admin && (
                <span className="clay-cushion-lavender inline-flex items-center gap-1 px-3 py-1 rounded-control text-[11px] font-black text-ink">
                  🛡️ Quản trị viên
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Pending Request Banner ── */}
      {pendingRequest && (
        <div className="clay-cushion-warm p-4 rounded-control text-sm">
          <div className="flex items-start gap-2.5">
            <span className="text-xl flex-shrink-0">⏳</span>
            <div>
              <p className="font-black text-ink">
                Bạn đang có yêu cầu thay đổi thông tin đang chờ Admin duyệt
              </p>
              <p className="text-ink-secondary text-xs mt-1 font-semibold">
                Gửi lúc: {new Date(pendingRequest.created_at).toLocaleString('vi-VN')}
              </p>
              <div className="mt-2 text-xs space-y-0.5 font-semibold text-ink">
                {pendingRequest.requested_full_name && (
                  <p>• Tên mới: <span className="font-black">{pendingRequest.requested_full_name}</span></p>
                )}
                {pendingRequest.requested_phone && (
                  <p>• SĐT mới: <span className="font-black">{pendingRequest.requested_phone}</span></p>
                )}
                {pendingRequest.requested_default_address && (
                  <p>• Địa chỉ mới: <span className="font-black">{pendingRequest.requested_default_address}</span></p>
                )}
                {pendingRequest.requested_avatar_url && (
                  <p>• Ảnh đại diện mới đang chờ duyệt</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── KYC CTA (nếu chưa submit) ── */}
      {(profile?.kyc_status === 'unsubmitted' || profile?.kyc_status === 'rejected') && (
        <Link
          href="/profile/kyc"
          className="clay-cushion-lavender flex items-center gap-3 p-4 rounded-control hover:scale-[1.01] transition-transform group text-ink"
        >
          <span className="text-2xl">🪪</span>
          <div className="flex-1">
            <p className="font-black text-sm group-hover:text-accent transition-colors">
              {profile?.kyc_status === 'rejected' ? '⚠️ KYC bị từ chối — Nộp lại ngay' : 'Xác minh danh tính (KYC) để thuê đồ'}
            </p>
            <p className="text-xs text-ink-secondary font-semibold mt-0.5">
              Tải ảnh CCCD lên để được Admin xác minh và bắt đầu đặt thuê trang phục
            </p>
          </div>
          <span className="text-accent group-hover:translate-x-1 transition-transform font-black">›</span>
        </Link>
      )}

      {/* ── Tab Switcher ── */}
      <div className="clay-surface p-1.5 rounded-control flex text-xs font-black gap-1.5">
        {[
          { id: 'info' as const, label: '👤 Thông Tin Cá Nhân' },
          { id: 'password' as const, label: '🔒 Đổi Mật Khẩu' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id)
              setSuccessMsg(null)
              setErrorMsg(null)
              setPasswordMsg(null)
            }}
            className={`flex-1 py-2.5 px-3 rounded-control transition-all ${
              activeTab === tab.id
                ? 'clay-pill-primary'
                : 'clay-pill-secondary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── TAB 1: THÔNG TIN CÁ NHÂN ── */}
      {activeTab === 'info' && (
        <form onSubmit={handleSubmitInfoChange} className="space-y-4">
          <div className="clay-tray rounded-tray p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-surface-support/60 dark:border-white/10">
              <span className="text-base">✨</span>
              <h2 className="font-sans font-black text-sm text-ink uppercase tracking-wider">
                Thông Tin Cá Nhân
              </h2>
            </div>

            {/* Email (readonly) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-ink-secondary uppercase tracking-wider">
                Email (không thể thay đổi)
              </label>
              <input
                type="email"
                value={email}
                readOnly
                className="clay-inset-well w-full px-4 py-3 rounded-control bg-ground/50 text-sm font-semibold text-ink-secondary cursor-not-allowed"
              />
            </div>

            {/* Họ tên */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-ink uppercase tracking-wider">
                Họ và Tên
              </label>
              <input
                type="text"
                value={formFullName}
                onChange={(e) => setFormFullName(e.target.value)}
                disabled={!!pendingRequest}
                placeholder="Nhập họ tên đầy đủ"
                className="clay-inset-well w-full px-4 py-3 rounded-control bg-ground text-sm font-semibold text-ink placeholder:text-ink-secondary/50 outline-none focus:ring-2 focus:ring-accent transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Số điện thoại */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-ink uppercase tracking-wider">
                Số Điện Thoại
              </label>
              <input
                type="tel"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                disabled={!!pendingRequest}
                placeholder="VD: 0912 345 678"
                className="clay-inset-well w-full px-4 py-3 rounded-control bg-ground text-sm font-semibold text-ink placeholder:text-ink-secondary/50 outline-none focus:ring-2 focus:ring-accent transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Địa chỉ nhận hàng */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-ink uppercase tracking-wider">
                Địa Chỉ Nhận Hàng Mặc Định
              </label>
              <textarea
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                disabled={!!pendingRequest}
                rows={3}
                placeholder="VD: 123 Nguyễn Trãi, Phường 3, Quận 5, TP.HCM"
                className="clay-inset-well w-full px-4 py-3 rounded-control bg-ground text-sm font-semibold text-ink placeholder:text-ink-secondary/50 outline-none focus:ring-2 focus:ring-accent resize-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Avatar preview info */}
            {formAvatarUrl && formAvatarUrl !== profile?.avatar_url && (
              <div className="clay-cushion-pink p-3.5 rounded-control text-xs text-ink font-semibold">
                📷 Đã chọn ảnh đại diện mới — sẽ được cập nhật khi Admin duyệt
              </div>
            )}

            {/* Messages */}
            {successMsg && (
              <div className="clay-cushion-mint p-3.5 rounded-control text-xs font-semibold text-ink">
                {successMsg}
              </div>
            )}
            {errorMsg && (
              <div className="clay-cushion-pink p-3.5 rounded-control text-xs font-semibold text-ink">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Submit note */}
          {!pendingRequest && (
            <p className="text-[11px] text-ink-secondary font-semibold text-center px-2">
              ⚠️ Thay đổi thông tin sẽ cần Admin duyệt trước khi có hiệu lực
            </p>
          )}

          <button
            type="submit"
            disabled={!!pendingRequest || submitting || uploadingAvatar}
            className="clay-pill-primary w-full py-4 px-6 rounded-control font-black text-sm uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting
              ? '⏳ Đang gửi...'
              : pendingRequest
              ? '🔒 Đang chờ Admin duyệt'
              : '✨ Gửi Yêu Cầu Thay Đổi'}
          </button>
        </form>
      )}

      {/* ── TAB 2: ĐỔI MẬT KHẨU ── */}
      {activeTab === 'password' && (
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="clay-tray rounded-tray p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-surface-support/60 dark:border-white/10">
              <span className="text-base">🔒</span>
              <h2 className="font-sans font-black text-sm text-ink uppercase tracking-wider">
                Đổi Mật Khẩu
              </h2>
            </div>

            <div className="clay-cushion-lavender p-3.5 rounded-control text-xs font-semibold text-ink">
              ℹ️ Đổi mật khẩu được áp dụng ngay lập tức, không cần Admin duyệt.
            </div>

            {/* Mật khẩu mới */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-ink uppercase tracking-wider">
                Mật Khẩu Mới
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="clay-inset-well w-full px-4 py-3 pr-10 rounded-control bg-ground text-sm font-semibold text-ink placeholder:text-ink-secondary/50 outline-none focus:ring-2 focus:ring-accent"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-secondary hover:text-ink transition-colors"
                >
                  {showNewPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            {/* Xác nhận mật khẩu */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-ink uppercase tracking-wider">
                Xác Nhận Mật Khẩu Mới
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="clay-inset-well w-full px-4 py-3 pr-10 rounded-control bg-ground text-sm font-semibold text-ink placeholder:text-ink-secondary/50 outline-none focus:ring-2 focus:ring-accent"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-secondary hover:text-ink transition-colors"
                >
                  {showConfirmPassword ? '🙈' : '👁️'}
                </button>
              </div>
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="text-[11px] text-rose-500 font-semibold">Mật khẩu không khớp</p>
              )}
            </div>

            {/* Password strength indicator */}
            <PasswordStrengthMeter password={newPassword} />

            {/* Message */}
            {passwordMsg && (
              <div
                className={`p-3.5 rounded-control text-xs font-semibold ${
                  passwordMsg.type === 'success'
                    ? 'clay-cushion-mint text-ink'
                    : 'clay-cushion-pink text-ink'
                }`}
              >
                {passwordMsg.text}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !newPassword || !confirmPassword}
            className="clay-pill-primary w-full py-4 px-6 rounded-control font-black text-sm uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? '⏳ Đang cập nhật...' : '🔒 Đổi Mật Khẩu Ngay'}
          </button>
        </form>
      )}

      {/* ── Quick Links ── */}
      <div className="mt-6 grid grid-cols-2 gap-3.5">
        <Link
          href="/profile/bookings"
          className="clay-surface rounded-control p-4.5 flex items-center gap-3.5 hover:scale-[1.02] transition-transform group"
        >
          <span className="text-2xl">📦</span>
          <div>
            <p className="font-sans font-black text-sm text-ink group-hover:text-accent transition-colors">Đơn Thuê</p>
            <p className="text-[11px] text-ink-secondary font-semibold">Xem lịch sử thuê đồ</p>
          </div>
        </Link>
        <Link
          href="/profile/kyc"
          className="clay-surface rounded-control p-4.5 flex items-center gap-3.5 hover:scale-[1.02] transition-transform group"
        >
          <span className="text-2xl">🪪</span>
          <div>
            <p className="font-sans font-black text-sm text-ink group-hover:text-accent transition-colors">Xác Minh KYC</p>
            <p className="text-[11px] text-ink-secondary font-semibold">Xem trạng thái CCCD</p>
          </div>
        </Link>
      </div>
    </main>
  )
}
