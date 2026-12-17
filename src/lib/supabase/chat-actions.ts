'use server'

import { createClient } from '@/lib/supabase/server'
import { requireAdminUser } from '@/lib/supabase/auth-helpers'
import type {
  Conversation,
  ChatMessage,
  SendMessagePayload,
  QuotedMessagePreview,
  ContextCardData,
  ChatContextType,
  PaginatedMessagesResult,
} from '@/types/chat'
import { revalidatePath } from 'next/cache'

const DEFAULT_CHAT_PAGE_SIZE = 50

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

interface RawChatMessageRow {
  id: string
  conversation_id: string
  sender_id: string | null
  sender_role: 'user' | 'admin'
  content: string | null
  image_urls: string[] | null
  reply_to_id: string | null
  context_type: ChatContextType | null
  context_id: string | null
  is_read: boolean
  created_at: string
}

async function fetchContextDataSingle(
  supabase: SupabaseServerClient,
  contextType: ChatContextType | null | undefined,
  contextId: string | null | undefined
): Promise<ContextCardData | null> {
  if (!contextType || !contextId) return null

  if (contextType === 'costume') {
    const { data: c } = await supabase
      .from('costumes')
      .select('id, name, character, series, rent_price_per_day, image_urls')
      .eq('id', contextId)
      .maybeSingle()

    if (!c) return null
    return {
      type: 'costume',
      id: c.id,
      title: `${c.character} - ${c.name}`,
      subtitle: c.series,
      image: c.image_urls?.[0] || '',
      price: c.rent_price_per_day,
    }
  }

  if (contextType === 'booking') {
    const { data: b } = await supabase
      .from('bookings')
      .select('id, status, total_amount, start_date, end_date')
      .eq('id', contextId)
      .maybeSingle()

    if (!b) return null
    return {
      type: 'booking',
      id: b.id,
      title: `Đơn thuê #${b.id.slice(0, 8).toUpperCase()}`,
      subtitle: `Từ ${b.start_date} đến ${b.end_date}`,
      price: b.total_amount,
      status: b.status,
    }
  }

  return null
}

async function loadMessagesInternal(
  supabase: SupabaseServerClient,
  conversationId: string,
  options?: { limit?: number; before?: string }
): Promise<PaginatedMessagesResult> {
  const limit = Math.min(Math.max(options?.limit ?? DEFAULT_CHAT_PAGE_SIZE, 10), 100)

  let query = supabase
    .from('chat_messages')
    .select(
      'id, conversation_id, sender_id, sender_role, content, image_urls, reply_to_id, context_type, context_id, is_read, created_at'
    )
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit + 1)

  if (options?.before) {
    query = query.lt('created_at', options.before)
  }

  const { data: rawDesc, error } = await query
  if (error || !rawDesc || rawDesc.length === 0) {
    return { messages: [], hasMore: false }
  }

  const hasMore = rawDesc.length > limit
  const rawMessages = (hasMore ? rawDesc.slice(0, limit) : rawDesc).reverse() as RawChatMessageRow[]

  const rawMap = new Map<string, RawChatMessageRow>()
  const missingReplyIds = new Set<string>()
  const costumeIds = new Set<string>()
  const bookingIds = new Set<string>()

  for (const m of rawMessages) {
    rawMap.set(m.id, m)
    if (m.context_type === 'costume' && m.context_id) {
      costumeIds.add(m.context_id)
    } else if (m.context_type === 'booking' && m.context_id) {
      bookingIds.add(m.context_id)
    }
  }

  const replyMap = new Map<string, QuotedMessagePreview>()
  for (const m of rawMessages) {
    if (!m.reply_to_id) continue
    const localOrig = rawMap.get(m.reply_to_id)
    if (localOrig) {
      replyMap.set(m.reply_to_id, {
        id: localOrig.id,
        sender_role: localOrig.sender_role,
        content: localOrig.content,
        image_urls: localOrig.image_urls ?? [],
      })
    } else {
      missingReplyIds.add(m.reply_to_id)
    }
  }

  // Chạy song song toàn bộ truy vấn bổ trợ (0 truy vấn nếu tin nhắn thuần văn bản/hình ảnh)
  const [missingRepliesRes, costumesRes, bookingsRes] = await Promise.all([
    missingReplyIds.size > 0
      ? supabase
          .from('chat_messages')
          .select('id, sender_role, content, image_urls')
          .in('id', Array.from(missingReplyIds))
      : Promise.resolve({ data: null }),
    costumeIds.size > 0
      ? supabase
          .from('costumes')
          .select('id, name, character, series, rent_price_per_day, image_urls')
          .in('id', Array.from(costumeIds))
      : Promise.resolve({ data: null }),
    bookingIds.size > 0
      ? supabase
          .from('bookings')
          .select('id, status, total_amount, start_date, end_date')
          .in('id', Array.from(bookingIds))
      : Promise.resolve({ data: null }),
  ])

  if (missingRepliesRes.data) {
    for (const orig of missingRepliesRes.data) {
      replyMap.set(orig.id, {
        id: orig.id,
        sender_role: orig.sender_role as 'user' | 'admin',
        content: orig.content,
        image_urls: orig.image_urls ?? [],
      })
    }
  }

  const costumeMap = new Map<string, ContextCardData>()
  if (costumesRes.data) {
    for (const c of costumesRes.data) {
      costumeMap.set(c.id, {
        type: 'costume',
        id: c.id,
        title: `${c.character} - ${c.name}`,
        subtitle: c.series,
        image: c.image_urls?.[0] || '',
        price: c.rent_price_per_day,
      })
    }
  }

  const bookingMap = new Map<string, ContextCardData>()
  if (bookingsRes.data) {
    for (const b of bookingsRes.data) {
      bookingMap.set(b.id, {
        type: 'booking',
        id: b.id,
        title: `Đơn thuê #${b.id.slice(0, 8).toUpperCase()}`,
        subtitle: `Từ ${b.start_date} đến ${b.end_date}`,
        price: b.total_amount,
        status: b.status,
      })
    }
  }

  const messages: ChatMessage[] = rawMessages.map((m) => {
    let contextData: ContextCardData | null = null
    if (m.context_type === 'costume' && m.context_id) {
      contextData = costumeMap.get(m.context_id) || null
    } else if (m.context_type === 'booking' && m.context_id) {
      contextData = bookingMap.get(m.context_id) || null
    }

    return {
      ...m,
      image_urls: m.image_urls ?? [],
      reply_to: m.reply_to_id ? replyMap.get(m.reply_to_id) || null : null,
      context_data: contextData,
    }
  })

  return { messages, hasMore }
}

/**
 * 0. Lấy tóm tắt hội thoại nhẹ cho nút chat nổi khi đang đóng (1 query duy nhất, không tạo dòng rỗng)
 */
export async function getUserChatSummary(): Promise<{
  conversation: Conversation | null
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { conversation: null, error: 'UNAUTHORIZED' }
  }

  try {
    const { data: convs } = await supabase
      .from('conversations')
      .select('*')
      .eq('user_id', user.id)
      .order('last_message_at', { ascending: false })
      .limit(5)

    if (!convs || convs.length === 0) {
      return { conversation: null }
    }

    const active = convs.find((c) => c.status === 'active')
    return { conversation: (active ?? convs[0]) as Conversation }
  } catch {
    return { conversation: null }
  }
}

/**
 * 1. Lấy hoặc Khởi tạo Cuộc trò chuyện đang hoạt động của Khách hàng (gộp tìm active/closed vào 1 query)
 */
export async function getOrCreateUserConversation(limit = DEFAULT_CHAT_PAGE_SIZE): Promise<{
  conversation: Conversation | null
  messages: ChatMessage[]
  hasMore: boolean
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { conversation: null, messages: [], hasMore: false, error: 'UNAUTHORIZED' }
  }

  try {
    const { data: convs } = await supabase
      .from('conversations')
      .select('*')
      .eq('user_id', user.id)
      .order('last_message_at', { ascending: false })
      .limit(5)

    let conversation: Conversation | null = null
    if (convs && convs.length > 0) {
      const active = convs.find((c) => c.status === 'active')
      conversation = (active ?? convs[0]) as Conversation
    } else {
      const { data: newConv, error: createError } = await supabase
        .from('conversations')
        .insert({
          user_id: user.id,
          status: 'active',
          last_message_at: new Date().toISOString(),
          last_message_preview: 'Bắt đầu cuộc trò chuyện',
        })
        .select()
        .single()

      if (createError) {
        console.warn('Lỗi tạo conversation mới:', createError)
      } else {
        conversation = newConv as Conversation
      }
    }

    if (!conversation) {
      return { conversation: null, messages: [], hasMore: false }
    }

    const page = await loadMessagesInternal(supabase, conversation.id, { limit })
    return { conversation, messages: page.messages, hasMore: page.hasMore }
  } catch (err: unknown) {
    console.warn('Lỗi getOrCreateUserConversation:', err)
    return { conversation: null, messages: [], hasMore: false, error: 'Lỗi nạp tin nhắn' }
  }
}

/**
 * 2a. Lấy trang tin nhắn có phân trang theo mốc thời gian (cursor pagination)
 */
export async function fetchConversationMessagesPage(
  conversationId: string,
  options?: { limit?: number; before?: string }
): Promise<PaginatedMessagesResult> {
  const supabase = await createClient()
  return loadMessagesInternal(supabase, conversationId, options)
}

/**
 * 2b. Lấy danh sách tin nhắn gần nhất của 1 hội thoại (tương thích ngược)
 */
export async function fetchConversationMessages(conversationId: string): Promise<ChatMessage[]> {
  const page = await fetchConversationMessagesPage(conversationId)
  return page.messages
}

/**
 * 2c. Tải nhanh thẻ ngữ cảnh cho 1 tin nhắn Realtime mới đến (nếu chưa có trong bộ nhớ client)
 */
export async function hydrateChatContextCard(
  contextType: ChatContextType,
  contextId: string
): Promise<ContextCardData | null> {
  const supabase = await createClient()
  return fetchContextDataSingle(supabase, contextType, contextId)
}

/**
 * 3. Gửi tin nhắn mới (Khách hàng hoặc Admin) — Tối giản còn 2 vòng lặp mạng song song
 */
export async function sendChatMessage(payload: SendMessagePayload): Promise<{
  success: boolean
  message?: ChatMessage
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: 'Vui lòng đăng nhập' }
  }

  const trimmedContent = payload.content?.trim() || null
  const imageUrls = payload.image_urls || []
  if (!trimmedContent && imageUrls.length === 0) {
    return { success: false, error: 'Nội dung tin nhắn trống' }
  }

  try {
    // Vòng 1: Kiểm tra song song quyền Admin và thông tin cuộc hội thoại
    const [{ data: profile }, { data: conv }] = await Promise.all([
      supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle(),
      supabase
        .from('conversations')
        .select('status, user_id')
        .eq('id', payload.conversation_id)
        .maybeSingle(),
    ])

    if (!conv) {
      return { success: false, error: 'Cuộc trò chuyện không tồn tại' }
    }

    const isAdmin = Boolean(profile?.is_admin)
    if (!isAdmin && conv.user_id !== user.id) {
      return { success: false, error: 'Không có quyền gửi tin trong cuộc trò chuyện này' }
    }

    if (conv.status === 'closed' && !isAdmin) {
      return {
        success: false,
        error: 'Phiên hỗ trợ này đã được lưu trữ. Vui lòng bấm Bắt đầu phiên mới để tiếp tục.',
      }
    }

    const senderRole = isAdmin ? 'admin' : 'user'

    // Vòng 2: Chèn tin nhắn đồng thời nạp luôn thông tin reply & context (nếu có)
    const [insertRes, replyRes, contextData] = await Promise.all([
      supabase
        .from('chat_messages')
        .insert({
          conversation_id: payload.conversation_id,
          sender_id: user.id,
          sender_role: senderRole,
          content: trimmedContent,
          image_urls: imageUrls,
          reply_to_id: payload.reply_to_id || null,
          context_type: payload.context_type || null,
          context_id: payload.context_id || null,
        })
        .select()
        .single(),
      payload.reply_to_id
        ? supabase
            .from('chat_messages')
            .select('id, sender_role, content, image_urls')
            .eq('id', payload.reply_to_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      fetchContextDataSingle(supabase, payload.context_type, payload.context_id),
    ])

    if (insertRes.error || !insertRes.data) {
      return { success: false, error: insertRes.error?.message || 'Lỗi gửi tin' }
    }

    const fullMessage: ChatMessage = {
      ...(insertRes.data as ChatMessage),
      image_urls: insertRes.data.image_urls ?? [],
      reply_to: (replyRes.data as QuotedMessagePreview | null) ?? null,
      context_data: contextData,
    }

    return { success: true, message: fullMessage }
  } catch (err: unknown) {
    console.warn('Lỗi sendChatMessage:', err)
    return { success: false, error: 'Lỗi gửi tin nhắn' }
  }
}

/**
 * 4. Đánh dấu đã đọc tin nhắn (Chạy song song & chỉ cập nhật dòng thực sự chưa đọc)
 */
export async function markChatAsRead(
  conversationId: string,
  viewerRole: 'user' | 'admin'
): Promise<void> {
  const supabase = await createClient()
  const unreadColumn = viewerRole === 'user' ? 'user_unread_count' : 'admin_unread_count'

  try {
    await Promise.all([
      supabase
        .from('conversations')
        .update({ [unreadColumn]: 0 })
        .eq('id', conversationId)
        .gt(unreadColumn, 0),
      supabase
        .from('chat_messages')
        .update({ is_read: true })
        .eq('conversation_id', conversationId)
        .neq('sender_role', viewerRole)
        .eq('is_read', false),
    ])
  } catch (err) {
    console.warn('Lỗi markChatAsRead:', err)
  }
}

/**
 * 5. Admin Lưu trữ Cuộc trò chuyện (Đóng phiên tư vấn)
 */
export async function archiveConversation(
  conversationId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminUser()
  if (!auth.ok) return { success: false, error: auth.error }
  const { supabase } = auth

  const { error } = await supabase
    .from('conversations')
    .update({ status: 'closed', updated_at: new Date().toISOString() })
    .eq('id', conversationId)

  if (error) {
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard')
  return { success: true }
}

/**
 * 6. Khách hàng Tạo Phiên Hội Thoại Mới (sau khi phiên cũ đã đóng)
 */
export async function startNewConversationSession(): Promise<{
  conversation: Conversation | null
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { conversation: null, error: 'Chưa đăng nhập' }

  await supabase
    .from('conversations')
    .update({ status: 'closed' })
    .eq('user_id', user.id)
    .eq('status', 'active')

  const { data: newConv, error } = await supabase
    .from('conversations')
    .insert({
      user_id: user.id,
      status: 'active',
      last_message_at: new Date().toISOString(),
      last_message_preview: 'Bắt đầu phiên hỗ trợ mới',
    })
    .select()
    .single()

  if (error || !newConv) {
    return { conversation: null, error: error?.message || 'Không thể tạo phiên mới' }
  }

  return { conversation: newConv as Conversation }
}

/**
 * 7. Lấy danh sách hội thoại cho Admin Chat Studio (có giới hạn & bỏ query thừa khi rỗng)
 */
export async function getAdminChatList(
  filterStatus?: 'active' | 'closed'
): Promise<Conversation[]> {
  const auth = await requireAdminUser()
  if (!auth.ok) return []
  const { supabase } = auth

  let query = supabase
    .from('conversations')
    .select('*')
    .order('last_message_at', { ascending: false })
    .limit(100)

  if (filterStatus) {
    query = query.eq('status', filterStatus)
  }

  const { data: convs, error } = await query
  if (error || !convs || convs.length === 0) return []

  const userIds = Array.from(new Set(convs.map((c) => c.user_id)))
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name, phone, avatar_url, kyc_status')
    .in('id', userIds)

  const profileMap = new Map<string, NonNullable<Conversation['user_profile']>>()
  if (profiles) {
    for (const p of profiles) {
      profileMap.set(p.id, p)
    }
  }

  return convs.map((c) => ({
    ...c,
    user_profile: profileMap.get(c.user_id) || null,
  })) as Conversation[]
}

/**
 * 7b. Lấy chi tiết 1 cuộc hội thoại kèm user_profile cho Admin khi có hội thoại mới từ Realtime
 */
export async function getAdminConversationById(
  conversationId: string
): Promise<Conversation | null> {
  const auth = await requireAdminUser()
  if (!auth.ok) return null
  const { supabase } = auth

  const { data: conv } = await supabase
    .from('conversations')
    .select('*')
    .eq('id', conversationId)
    .maybeSingle()

  if (!conv) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, phone, avatar_url, kyc_status')
    .eq('id', conv.user_id)
    .maybeSingle()

  return {
    ...(conv as Conversation),
    user_profile: profile || null,
  }
}

/**
 * 8. Tải ảnh lên Storage Bucket 'chat-attachments' (đã kiểm thực đăng nhập, MIME & dung lượng)
 */
export async function uploadChatImage(formData: FormData): Promise<{
  success: boolean
  url?: string
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: 'Vui lòng đăng nhập để gửi ảnh' }
  }

  const file = formData.get('file') as File | Blob | null
  if (!file) {
    return { success: false, error: 'Không tìm thấy tệp tải lên' }
  }

  if (file.size > 10 * 1024 * 1024) {
    return { success: false, error: 'Ảnh vượt quá giới hạn 10MB' }
  }

  const mimeType = file.type || 'image/webp'
  const allowedMimes = ['image/webp', 'image/jpeg', 'image/png', 'image/gif']
  if (!allowedMimes.includes(mimeType)) {
    return { success: false, error: 'Định dạng ảnh không được hỗ trợ' }
  }

  try {
    const ext = mimeType.split('/')[1] || 'webp'
    const filename = `chat/${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('chat-attachments')
      .upload(filename, file, {
        contentType: mimeType,
        upsert: false,
      })

    if (uploadError) {
      return { success: false, error: uploadError.message }
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from('chat-attachments').getPublicUrl(filename)

    return { success: true, url: publicUrl }
  } catch {
    return { success: false, error: 'Lỗi tải ảnh lên lưu trữ' }
  }
}
