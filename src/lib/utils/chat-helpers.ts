import type {
  ChatMessage,
  Conversation,
  QuotedMessagePreview,
  ContextCardData,
} from '@/types/chat'

/**
 * Trích xuất preview ngắn gọn cho danh sách hội thoại từ tin nhắn
 */
export function buildMessagePreviewText(
  content: string | null | undefined,
  imageUrls?: string[] | null
): string {
  const trimmed = content?.trim()
  if (trimmed) {
    return trimmed.slice(0, 100)
  }
  if (imageUrls && imageUrls.length > 0) {
    return '📷 [Hình ảnh]'
  }
  return 'Tin nhắn mới'
}

/**
 * Bổ sung thông tin reply_to và context_data từ bộ nhớ cục bộ nếu payload Realtime chưa có
 */
export function enrichMessageFromLocalState(
  existing: ChatMessage[],
  incoming: ChatMessage
): ChatMessage {
  let replyTo: QuotedMessagePreview | null | undefined = incoming.reply_to
  if (!replyTo && incoming.reply_to_id) {
    const quoted = existing.find((m) => m.id === incoming.reply_to_id)
    if (quoted) {
      replyTo = {
        id: quoted.id,
        sender_role: quoted.sender_role,
        content: quoted.content,
        image_urls: quoted.image_urls,
      }
    }
  }

  let contextData: ContextCardData | null | undefined = incoming.context_data
  if (!contextData && incoming.context_type && incoming.context_id) {
    const matched = existing.find(
      (m) =>
        m.context_type === incoming.context_type &&
        m.context_id === incoming.context_id &&
        Boolean(m.context_data)
    )
    if (matched?.context_data) {
      contextData = matched.context_data
    }
  }

  return {
    ...incoming,
    reply_to: replyTo ?? null,
    context_data: contextData ?? null,
  }
}

/**
 * Gộp tin nhắn mới (từ Realtime hoặc Server) vào danh sách hiện tại, chống trùng lặp
 */
export function mergeIncomingMessage(
  existing: ChatMessage[],
  incoming: ChatMessage
): ChatMessage[] {
  const enriched = enrichMessageFromLocalState(existing, incoming)
  const existingIdx = existing.findIndex((m) => m.id === enriched.id)

  if (existingIdx !== -1) {
    const current = existing[existingIdx]
    // Chỉ cập nhật nếu bản mới có thêm dữ liệu giàu ngữ cảnh hoặc thoát trạng thái optimistic
    const mergedItem: ChatMessage = {
      ...current,
      ...enriched,
      optimistic: false,
      reply_to: enriched.reply_to ?? current.reply_to ?? null,
      context_data: enriched.context_data ?? current.context_data ?? null,
    }
    const next = [...existing]
    next[existingIdx] = mergedItem
    return next
  }

  return [...existing, enriched]
}

/**
 * Thay thế tin nhắn tạm (optimistic) bằng tin nhắn chính thức từ Server.
 * Xử lý an toàn cả trường hợp Realtime INSERT đến trước khi Server Action kịp trả về.
 */
export function replaceOptimisticMessage(
  existing: ChatMessage[],
  tempId: string,
  confirmed: ChatMessage
): ChatMessage[] {
  const enriched = enrichMessageFromLocalState(existing, confirmed)
  const alreadyInsertedByRealtime = existing.some((m) => m.id === enriched.id)

  if (alreadyInsertedByRealtime) {
    return existing
      .filter((m) => m.id !== tempId)
      .map((m) =>
        m.id === enriched.id
          ? {
              ...m,
              ...enriched,
              optimistic: false,
              reply_to: enriched.reply_to ?? m.reply_to ?? null,
              context_data: enriched.context_data ?? m.context_data ?? null,
            }
          : m
      )
  }

  const tempIdx = existing.findIndex((m) => m.id === tempId)
  if (tempIdx !== -1) {
    const tempMsg = existing[tempIdx]
    const next = [...existing]
    next[tempIdx] = {
      ...enriched,
      optimistic: false,
      reply_to: enriched.reply_to ?? tempMsg.reply_to ?? null,
      context_data: enriched.context_data ?? tempMsg.context_data ?? null,
    }
    return next
  }

  return mergeIncomingMessage(existing, enriched)
}

/**
 * Ghép trang tin nhắn cũ hơn lên đầu danh sách mà không bị trùng ID
 */
export function prependOlderMessages(
  existing: ChatMessage[],
  olderMessages: ChatMessage[]
): ChatMessage[] {
  if (olderMessages.length === 0) return existing
  const existingIds = new Set(existing.map((m) => m.id))
  const uniqueOlder = olderMessages.filter((m) => !existingIds.has(m.id))
  return [...uniqueOlder, ...existing]
}

/**
 * Cập nhật & sắp xếp lại danh sách hội thoại của Admin khi có tin nhắn/sự kiện mới
 */
export function sortConversationsByLatest(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort(
    (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
  )
}
