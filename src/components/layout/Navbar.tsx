'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCartStore } from '@/store/useCartStore'
import { useChatStore } from '@/store/useChatStore'
import { createClient } from '@/lib/supabase/client'
import { signOut } from '@/lib/supabase/actions'
import type { User } from '@supabase/supabase-js'
import { ThemeToggle } from '@/components/theme/ThemeToggle'
import { ProfileDropdown } from './ProfileDropdown'
import { NotificationBell } from './NotificationBell'

export function Navbar({ onOpenCart }: { onOpenCart: () => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const cartCount = useCartStore((state) => state.items.length)

  const [user, setUser] = useState<User | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [profile, setProfile] = useState<{
    full_name?: string | null
    avatar_url?: string | null
    is_admin?: boolean
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const setCurrentUser = useCartStore((state) => state.setCurrentUser)

  useEffect(() => {
    const supabase = createClient()

    async function loadUser() {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser()

        setUser(currentUser)
        setCurrentUser(currentUser?.id ?? null)

        if (currentUser) {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('full_name, avatar_url, is_admin')
            .eq('id', currentUser.id)
            .maybeSingle()

          setProfile(profileData)
          setIsAdmin(Boolean(profileData?.is_admin))
        } else {
          setProfile(null)
          setIsAdmin(false)
        }
      } catch (err) {
        console.error('Error fetching user:', err)
      } finally {
        setLoading(false)
      }
    }

    loadUser()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      const newUser = session?.user ?? null
      setUser(newUser)
      if (event === 'SIGNED_OUT') {
        setCurrentUser(null, { resetGuestCart: true })
      } else {
        setCurrentUser(newUser?.id ?? null)
      }

      if (newUser) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('full_name, avatar_url, is_admin')
          .eq('id', newUser.id)
          .maybeSingle()
        setProfile(profileData)
        setIsAdmin(Boolean(profileData?.is_admin))
      } else {
        setProfile(null)
        setIsAdmin(false)
      }
      setLoading(false)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [setCurrentUser])

  const handleSignOut = async () => {
    await signOut()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('cosrent-auth-change'))
    }
    setUser(null)
    setProfile(null)
    setIsAdmin(false)
    setCurrentUser(null, { resetGuestCart: true })
    useChatStore.getState().resetChatState()
    router.refresh()
  }

  return (
    <>
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[var(--dp-color-surface)]/95 dark:bg-[#1b1f2e]/95 border-b border-[var(--dp-color-border)] shadow-sm transition-all">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          {/* Logo & Brand */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-control bg-[#db2777] flex items-center justify-center text-white shadow-sm border border-[#be185d] group-hover:bg-[#be185d] transition-colors">
              <span className="text-xl font-bold">🌸</span>
            </div>
            <div>
              <span className="font-sans font-black text-xl tracking-tight text-[var(--dp-color-ink)] dark:text-pink-200">
                CosRent
              </span>
              <span className="block text-[10px] font-black tracking-wider text-[var(--dp-color-accent)] dark:text-pink-400 uppercase -mt-1 flex items-center gap-1">
                Cosplay Rental ✨
              </span>
            </div>
          </Link>

          {/* Quick Search Tagline / Badges */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--dp-color-ink)] bg-[var(--dp-color-surface-warm)] px-3.5 py-1.5 rounded-control border border-[var(--dp-color-border)]">
            <span className="inline-block w-2 h-2 rounded-full bg-[#db2777] animate-pulse"></span>
            <span className="font-bold">✨ Đặt cọc an tâm • Giữ lịch chuẩn 100% 💖</span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {/* Theme Toggle Button */}
            <ThemeToggle />

            {/* Admin Badge link if admin */}
            {isAdmin && (
              <Link
                href="/dashboard"
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-control clay-pill-secondary text-xs font-black uppercase tracking-wider"
              >
                <span>⚙️ Quản trị</span>
              </Link>
            )}

            {/* Auth Buttons */}
            {!loading && (
              <>
                {user ? (
                  <div className="flex items-center gap-1 sm:gap-2">
                    <NotificationBell userId={user.id} />
                    <ProfileDropdown
                      user={user}
                      profile={profile}
                      onSignOut={handleSignOut}
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <Link
                      href="/tracking"
                      className="hidden sm:inline-flex px-3.5 py-1.5 clay-pill-secondary text-xs"
                    >
                      🔍 Tra cứu
                    </Link>
                    <Link
                      href="/login"
                      className="px-3.5 py-1.5 clay-pill-secondary text-xs uppercase tracking-wider"
                    >
                      Đăng nhập
                    </Link>
                    <Link
                      href="/register"
                      className="hidden sm:inline-flex px-4 py-1.5 clay-pill-primary text-xs uppercase tracking-wider"
                    >
                      Đăng ký
                    </Link>
                  </div>
                )}
              </>
            )}

            {/* Cart Trigger */}
            <button
              onClick={onOpenCart}
              className="relative p-2.5 rounded-control clay-pill-secondary text-[var(--dp-color-ink)]"
              aria-label="Giỏ hàng"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                />
              </svg>
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#db2777] text-white text-[11px] font-black w-5 h-5 rounded-full flex items-center justify-center shadow-sm">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (Fixed bottom for mobile-first) */}
      <nav className="sm:hidden fixed bottom-3 left-3 right-3 z-50 clay-tray px-4 py-2 flex items-center justify-around shadow-lg border border-[var(--dp-color-border)] safe-area-pb">
        <Link
          href="/"
          className={`flex flex-col items-center gap-1 text-[11px] font-black transition-all px-2.5 py-1 rounded-control ${
            pathname === '/'
              ? 'clay-pill-primary'
              : 'text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)]'
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          <span>Trang chủ</span>
        </Link>

        <button
          onClick={onOpenCart}
          className="relative flex flex-col items-center gap-1 text-[11px] font-black text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)] transition-colors px-2.5 py-1"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
          </svg>
          {cartCount > 0 && (
            <span className="absolute -top-1 right-2 bg-[#db2777] text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center shadow-xs">
              {cartCount}
            </span>
          )}
          <span>Giỏ đồ</span>
        </button>

        {isAdmin ? (
          <Link
            href="/dashboard"
            className={`flex flex-col items-center gap-1 text-[11px] font-black transition-all px-2.5 py-1 rounded-control ${
              pathname.startsWith('/dashboard')
                ? 'clay-pill-primary'
                : 'text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)]'
            }`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <span>Admin</span>
          </Link>
        ) : user ? (
          <>
            <Link
              href="/profile/bookings"
              className={`flex flex-col items-center gap-1 text-[11px] font-black transition-all px-2.5 py-1 rounded-control ${
                pathname.startsWith('/profile/bookings')
                  ? 'clay-pill-primary'
                  : 'text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)]'
              }`}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
              <span>Đơn hàng</span>
            </Link>
            <Link
              href="/profile"
              className={`flex flex-col items-center gap-1 text-[11px] font-black transition-all px-2.5 py-1 rounded-control ${
                pathname === '/profile'
                  ? 'clay-pill-primary'
                  : 'text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)]'
              }`}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span>Hồ Sơ</span>
            </Link>
          </>
        ) : (
          <>
            <Link
              href="/tracking"
              className={`flex flex-col items-center gap-1 text-[11px] font-black transition-all px-2.5 py-1 rounded-control ${
                pathname.startsWith('/tracking')
                  ? 'clay-pill-primary'
                  : 'text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)]'
              }`}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <span>Tra cứu</span>
            </Link>
            <Link
              href="/login"
              className="flex flex-col items-center gap-1 text-[11px] font-black text-[var(--dp-color-ink-secondary)] hover:text-[var(--dp-color-ink)] transition-colors px-2.5 py-1"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
              <span>Đăng nhập</span>
            </Link>
          </>
        )}

        <div className="flex flex-col items-center gap-0.5">
          <ThemeToggle className="!w-7 !h-7 !p-1" />
          <span className="text-[10px] font-black text-[var(--dp-color-ink-secondary)]">Giao diện</span>
        </div>
      </nav>
    </>
  )
}
