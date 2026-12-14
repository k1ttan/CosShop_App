import { createClient } from '@/lib/supabase/server'

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>

export type RequireAdminResult =
  | {
      ok: true
      user: { id: string; email?: string }
      supabase: ServerSupabaseClient
    }
  | {
      ok: false
      status: 401 | 403
      error: string
      supabase: ServerSupabaseClient
    }

/**
 * Shared guard verifying the caller is authenticated and has profiles.is_admin = true.
 */
export async function requireAdminUser(): Promise<RequireAdminResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, status: 401, error: 'Chưa đăng nhập', supabase }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile?.is_admin) {
    return { ok: false, status: 403, error: 'Bạn không có quyền Admin', supabase }
  }

  return { ok: true, user: { id: user.id, email: user.email }, supabase }
}
