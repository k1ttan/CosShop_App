'use client'

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  getAdminChatList,
  getAdminConversationById,
  fetchConversationMessagesPage,
  hydrateChatContextCard,
  sendChatMessage,
  markChatAsRead,
  archiveConversation,
  uploadChatImage,
} from '@/lib/supabase/chat-actions'
import {
  useChatRealtime,
  useAdminConversationsRealtime,
  playChimeSound,
} from '@/hooks/useChatRealtime'
import { compressImageToWebP } from '@/lib/utils/image-compression'
import {
  buildMessagePreviewText,
  mergeIncomingMessage,
  replaceOptimisticMessage,
  prependOlderMessages,
  sortConversationsByLatest,
} from '@/lib/utils/chat-helpers'
import { ChatMessageItem } from '@/components/chat/ChatMessageItem'
import { ChatLightbox } from '@/components/chat/ChatLightbox'
import type {
  Conversation,
  ChatMessage,
  QuotedMessagePreview,
  PaginatedMessagesResult,
} from '@/types/chat'

export function AdminChatStudio() {
  const [adminUserId, setAdminUserId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [filterStatus, setFilterStatus] = useState<'active' | 'closed'>('active')
  const [searchQuery, setSearchQuery] = useState('')
  const [loadingList, setLoadingList] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  // Message input state
  const [inputText, setInputText] = useState('')
  const [selectedImages, setSelectedImages] = useState<File[]>([])
  const [imagePreviews, setImagePreviews] = useState<string[]>([])
  const [isSending, setIsSending] = useState(false)
  const [replyingTo, setReplyingTo] = useState<QuotedMessagePreview | null>(null)

  // Lightbox
  const [lightboxImages, setLightboxImages] = useState<string[]>([])
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)

  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Bộ đệm tin nhắn theo từng hội thoại (chuyển qua lại giữa các khách 0ms) & chống race-condition
  const messagesCacheRef = useRef<Map<string, PaginatedMessagesResult>>(new Map())
  const conversationsRef = useRef<Conversation[]>([])
  conversationsRef.current = conversations
  const activeConvIdRef = useRef<string | null>(null)
  activeConvIdRef.current = activeConvId
  const filterStatusRef = useRef(filterStatus)
  filterStatusRef.current = filterStatus
  const loadMessagesSeqRef = useRef(0)

  const updateActiveAndCache = useCallback(
    (
      convId: string,
      updater: (prev: PaginatedMessagesResult) => PaginatedMessagesResult
    ) => {
      const cached = messagesCacheRef.current.get(convId) ?? {
        messages: activeConvIdRef.current === convId ? messages : [],
        hasMore: activeConvIdRef.current === convId ? hasMoreMessages : false,
      }
      const next = updater(cached)
      messagesCacheRef.current.set(convId, next)
      if (activeConvIdRef.current === convId) {
        setMessages(next.messages)
        setHasMoreMessages(next.hasMore)
      }
    },
    [messages, hasMoreMessages]
  )

  // 0. Lấy session Admin từ cookie cục bộ (0ms) để phân biệt tin chính mình gửi (không kêu chime thừa)
  useEffect(() => {
    let mounted = true
    const supabase = createClient()

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) setAdminUserId(session?.user?.id ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return
      if (event === 'SIGNED_OUT' || !session?.user) {
        messagesCacheRef.current.clear()
        setAdminUserId(null)
        setConversations([])
        setMessages([])
        setHasMoreMessages(false)
        setActiveConvId(null)
      } else {
        setAdminUserId(session.user.id)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  // 1. Tải danh sách hội thoại (CHỈ chạy khi đổi tab active/closed — không phụ thuộc activeConvId!)
  const loadChatList = useCallback(async (status: 'active' | 'closed') => {
    setLoadingList(true)
    try {
      const data = await getAdminChatList(status)
      if (filterStatusRef.current !== status) return
      setConversations(data)
      setActiveConvId((prev) =>
        prev && data.some((c) => c.id === prev) ? prev : data[0]?.id ?? null
      )
    } catch (err) {
      console.warn('Lỗi tải danh sách chat:', err)
    } finally {
      if (filterStatusRef.current === status) {
        setLoadingList(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadChatList(filterStatus)
  }, [filterStatus, loadChatList])

  const scrollToBottom = useCallback((smooth = true) => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' })
    }
  }, [])

  // 2. Tải tin nhắn của hội thoại đang chọn: Ưu tiên hiển thị ngay từ RAM cache (0ms), không chặn bởi markChatAsRead!
  const loadMessages = useCallback(
    async (convId: string) => {
      const reqSeq = ++loadMessagesSeqRef.current
      const cached = messagesCacheRef.current.get(convId)
      const convMeta = conversationsRef.current.find((c) => c.id === convId)
      const hasUnread = (convMeta?.admin_unread_count ?? 0) > 0

      if (cached) {
        setMessages(cached.messages)
        setHasMoreMessages(cached.hasMore)
        setLoadingMessages(false)
        requestAnimationFrame(() => scrollToBottom(false))

        // Nếu đã có cache và không có tin mới chưa đọc thì không cần gọi lại DB
        if (!hasUnread) {
          return
        }
      } else {
        setLoadingMessages(true)
      }

      // Đánh dấu đã đọc chạy nền (fire-and-forget), tuyệt đối không giữ spinner "Đang tải..."
      if (hasUnread) {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, admin_unread_count: 0 } : c))
        )
        void markChatAsRead(convId, 'admin')
      }

      try {
        const page = await fetchConversationMessagesPage(convId)
        messagesCacheRef.current.set(convId, page)

        if (reqSeq !== loadMessagesSeqRef.current || activeConvIdRef.current !== convId) {
          return
        }

        setMessages(page.messages)
        setHasMoreMessages(page.hasMore)
        setLoadingMessages(false)
        requestAnimationFrame(() => scrollToBottom(false))
      } catch (err) {
        console.warn('Lỗi tải tin nhắn:', err)
        if (reqSeq === loadMessagesSeqRef.current) {
          setLoadingMessages(false)
        }
      }
    },
    [scrollToBottom]
  )

  useEffect(() => {
    setSendError(null)
    setReplyingTo(null)
    if (activeConvId) {
      void loadMessages(activeConvId)
    } else {
      setMessages([])
      setHasMoreMessages(false)
    }
  }, [activeConvId, loadMessages])

  // 3. Phân trang: Tải tin nhắn cũ hơn
  const handleLoadOlderMessages = useCallback(async () => {
    if (!activeConvId || isLoadingOlder || !hasMoreMessages || messages.length === 0) return
    const targetConvId = activeConvId
    const oldestCreatedAt = messages[0].created_at
    const container = messagesContainerRef.current
    const prevScrollHeight = container?.scrollHeight ?? 0

    setIsLoadingOlder(true)
    try {
      const olderPage = await fetchConversationMessagesPage(targetConvId, {
        before: oldestCreatedAt,
      })

      updateActiveAndCache(targetConvId, (prev) => ({
        messages: prependOlderMessages(prev.messages, olderPage.messages),
        hasMore: olderPage.hasMore,
      }))

      requestAnimationFrame(() => {
        if (container && activeConvIdRef.current === targetConvId) {
          container.scrollTop = container.scrollHeight - prevScrollHeight
        }
      })
    } catch (err) {
      console.warn('Lỗi tải tin nhắn cũ:', err)
    } finally {
      setIsLoadingOlder(false)
    }
  }, [activeConvId, isLoadingOlder, hasMoreMessages, messages, updateActiveAndCache])

  // 4a. Lắng nghe Realtime cho hội thoại đang mở
  useChatRealtime({
    conversationId: activeConvId,
    currentUserId: adminUserId,
    onNewMessage: (newMsg) => {
      updateActiveAndCache(newMsg.conversation_id, (prev) => ({
        ...prev,
        messages: mergeIncomingMessage(prev.messages, newMsg),
      }))

      if (newMsg.context_type && newMsg.context_id && !newMsg.context_data) {
        void hydrateChatContextCard(newMsg.context_type, newMsg.context_id).then((ctx) => {
          if (!ctx) return
          updateActiveAndCache(newMsg.conversation_id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === newMsg.id ? { ...m, context_data: ctx } : m
            ),
          }))
        })
      }

      if (newMsg.sender_role === 'user' && activeConvIdRef.current === newMsg.conversation_id) {
        void markChatAsRead(newMsg.conversation_id, 'admin')
      }

      setConversations((prev) =>
        sortConversationsByLatest(
          prev.map((c) =>
            c.id === newMsg.conversation_id
              ? {
                  ...c,
                  last_message_at: newMsg.created_at,
                  last_message_preview: buildMessagePreviewText(
                    newMsg.content,
                    newMsg.image_urls
                  ),
                  admin_unread_count: 0,
                }
              : c
          )
        )
      )
      setTimeout(() => scrollToBottom(true), 60)
    },
  })

  // 4b. Lắng nghe Realtime toàn bộ danh sách conversations (cập nhật khách hàng khác nhắn đến)
  useAdminConversationsRealtime({
    enabled: true,
    onConversationChange: (eventType, row) => {
      if (eventType === 'DELETE') {
        messagesCacheRef.current.delete(row.id)
        setConversations((prev) => prev.filter((c) => c.id !== row.id))
        return
      }

      const existing = conversationsRef.current.find((c) => c.id === row.id)
      const isCurrentActive = activeConvIdRef.current === row.id

      // Phát tiếng chuông nhẹ khi có khách ở cuộc hội thoại khác vừa gửi tin mới
      if (
        !isCurrentActive &&
        row.admin_unread_count > (existing?.admin_unread_count ?? 0)
      ) {
        playChimeSound()
      }

      // Nếu hội thoại chuyển sang trạng thái khác với tab đang lọc (vd: closed) thì ẩn khỏi tab hiện tại
      if (row.status !== filterStatusRef.current) {
        setConversations((prev) => prev.filter((c) => c.id !== row.id))
        return
      }

      if (existing) {
        setConversations((prev) =>
          sortConversationsByLatest(
            prev.map((c) =>
              c.id === row.id
                ? {
                    ...c,
                    ...row,
                    user_profile: c.user_profile,
                    admin_unread_count: isCurrentActive ? 0 : row.admin_unread_count,
                  }
                : c
            )
          )
        )
      } else {
        // Hội thoại mới tinh từ khách hàng mới: nạp kèm user_profile
        void getAdminConversationById(row.id).then((hydrated) => {
          if (!hydrated || hydrated.status !== filterStatusRef.current) return
          setConversations((prev) => {
            if (prev.some((c) => c.id === hydrated.id)) return prev
            return sortConversationsByLatest([hydrated, ...prev])
          })
          setActiveConvId((prev) => prev ?? hydrated.id)
        })
      }
    },
  })

  // 5. Xử lý ảnh đính kèm
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return

    const validImages = files
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 3 - selectedImages.length)

    if (validImages.length === 0) return

    setSelectedImages((prev) => [...prev, ...validImages])
    const newPreviews = validImages.map((file) => URL.createObjectURL(file))
    setImagePreviews((prev) => [...prev, ...newPreviews])

    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleRemoveImage = (index: number) => {
    URL.revokeObjectURL(imagePreviews[index])
    setSelectedImages((prev) => prev.filter((_, i) => i !== index))
    setImagePreviews((prev) => prev.filter((_, i) => i !== index))
  }

  // 6. Admin gửi tin nhắn: Optimistic UI 0ms + Upload ảnh song song
  const handleSend = async () => {
    if ((!inputText.trim() && selectedImages.length === 0) || !activeConvId || isSending) {
      return
    }

    const targetConvId = activeConvId
    setIsSending(true)
    setSendError(null)

    const textToSend = inputText.trim()
    const imagesToUpload = [...selectedImages]
    const localPreviewUrls = [...imagePreviews]
    const currentReply = replyingTo
    const nowIso = new Date().toISOString()
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

    const optimisticMsg: ChatMessage = {
      id: tempId,
      conversation_id: targetConvId,
      sender_id: adminUserId,
      sender_role: 'admin',
      content: textToSend || null,
      image_urls: localPreviewUrls,
      reply_to_id: currentReply?.id || null,
      reply_to: currentReply,
      context_type: null,
      context_id: null,
      context_data: null,
      is_read: false,
      created_at: nowIso,
      optimistic: true,
    }

    updateActiveAndCache(targetConvId, (prev) => ({
      ...prev,
      messages: [...prev.messages, optimisticMsg],
    }))

    setConversations((prev) =>
      sortConversationsByLatest(
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                last_message_at: nowIso,
                last_message_preview: buildMessagePreviewText(textToSend, localPreviewUrls),
              }
            : c
        )
      )
    )

    setInputText('')
    setSelectedImages([])
    setImagePreviews([])
    setReplyingTo(null)
    requestAnimationFrame(() => scrollToBottom(true))

    try {
      const uploadedUrls =
        imagesToUpload.length > 0
          ? await Promise.all(
              imagesToUpload.map(async (file) => {
                const compressedBlob = await compressImageToWebP(file)
                const formData = new FormData()
                formData.append('file', compressedBlob, `${file.name.split('.')[0]}.webp`)
                const res = await uploadChatImage(formData)
                if (!res.success || !res.url) {
                  throw new Error(res.error || 'Tải ảnh thất bại')
                }
                return res.url
              })
            )
          : []

      const result = await sendChatMessage({
        conversation_id: targetConvId,
        content: textToSend,
        image_urls: uploadedUrls,
        reply_to_id: currentReply?.id || null,
      })

      if (result.success && result.message) {
        updateActiveAndCache(targetConvId, (prev) => ({
          ...prev,
          messages: replaceOptimisticMessage(prev.messages, tempId, result.message!),
        }))
      } else {
        throw new Error(result.error || 'Lỗi gửi tin nhắn')
      }
    } catch (err: unknown) {
      updateActiveAndCache(targetConvId, (prev) => ({
        ...prev,
        messages: prev.messages.filter((m) => m.id !== tempId),
      }))
      if (textToSend && activeConvIdRef.current === targetConvId) {
        setInputText((cur) => cur || textToSend)
      }
      setSendError(err instanceof Error ? err.message : 'Lỗi gửi tin nhắn, vui lòng thử lại.')
    } finally {
      localPreviewUrls.forEach((url) => URL.revokeObjectURL(url))
      setIsSending(false)
    }
  }

  // 7. Admin Lưu trữ (Archive) cuộc hội thoại
  const handleArchive = async () => {
    if (!activeConvId) return
    const targetId = activeConvId
    const confirmed = window.confirm(
      'Bạn có chắc chắn muốn lưu trữ (đóng) cuộc trò chuyện này không? Phiên hỗ trợ sẽ chuyển sang trạng thái Closed.'
    )
    if (!confirmed) return

    const res = await archiveConversation(targetId)
    if (res.success) {
      messagesCacheRef.current.delete(targetId)
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== targetId)
        setActiveConvId(remaining[0]?.id ?? null)
        return remaining
      })
    } else {
      setSendError(res.error || 'Lỗi lưu trữ cuộc trò chuyện')
    }
  }

  // Ổn định callback cho React.memo(ChatMessageItem)
  const handleReplyMessage = useCallback((quote: QuotedMessagePreview) => {
    setReplyingTo(quote)
  }, [])

  const handleOpenLightbox = useCallback((imgs: string[], idx: number) => {
    setLightboxImages(imgs)
    setLightboxIndex(idx)
    setIsLightboxOpen(true)
  }, [])

  // Lọc theo tìm kiếm
  const filteredConversations = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return conversations
    return conversations.filter((c) => {
      const name = c.user_profile?.full_name?.toLowerCase() || ''
      const phone = c.user_profile?.phone || ''
      return name.includes(q) || phone.includes(q)
    })
  }, [conversations, searchQuery])

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId),
    [conversations, activeConvId]
  )

  return (
    <div className="bg-white dark:bg-zinc-900 border-2 border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-lg flex flex-col md:flex-row h-[700px]">
      {/* ──────────────────────────────────────────────────────────── */}
      {/* CỘT TRÁI: DANH SÁCH CUỘC TRÒ CHUYỆN (320px)                 */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="w-full md:w-80 border-r border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0 bg-zinc-50/50 dark:bg-zinc-900/50">
        {/* Bộ lọc Trạng thái & Tìm kiếm */}
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="flex bg-zinc-200/80 dark:bg-zinc-800 p-0.5 rounded-xl text-xs font-bold">
            <button
              onClick={() => setFilterStatus('active')}
              className={`flex-1 py-1.5 rounded-lg transition-colors ${
                filterStatus === 'active'
                  ? 'bg-white dark:bg-zinc-700 text-pink-600 dark:text-pink-400 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
              }`}
            >
              Đang mở
            </button>
            <button
              onClick={() => setFilterStatus('closed')}
              className={`flex-1 py-1.5 rounded-lg transition-colors ${
                filterStatus === 'closed'
                  ? 'bg-white dark:bg-zinc-700 text-pink-600 dark:text-pink-400 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
              }`}
            >
              Đã lưu trữ
            </button>
          </div>

          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm khách hàng (tên, SĐT)..."
              className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-pink-500"
            />
          </div>
        </div>

        {/* Danh sách các phiên trò chuyện */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/60">
          {loadingList ? (
            <div className="p-6 text-center text-xs text-zinc-400">Đang tải cuộc trò chuyện...</div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-400">
              Không có cuộc trò chuyện nào trong mục này
            </div>
          ) : (
            filteredConversations.map((c) => {
              const isSelected = c.id === activeConvId
              const user = c.user_profile

              return (
                <div
                  key={c.id}
                  onClick={() => setActiveConvId(c.id)}
                  className={`p-3 cursor-pointer transition-colors flex items-center gap-3 ${
                    isSelected
                      ? 'bg-rose-50 dark:bg-zinc-800 border-l-4 border-pink-500'
                      : 'hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-full bg-pink-100 dark:bg-pink-950 text-pink-600 font-bold flex items-center justify-center text-sm border border-pink-200 dark:border-pink-900">
                      {user?.full_name ? user.full_name.charAt(0).toUpperCase() : '👤'}
                    </div>
                    {c.admin_unread_count > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                        {c.admin_unread_count}
                      </span>
                    )}
                  </div>

                  {/* Thông tin & đoạn trích */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {user?.full_name || 'Khách hàng'}
                      </h4>
                      <span className="text-[10px] text-zinc-400">
                        {new Date(c.last_message_at).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {c.last_message_preview || 'Bắt đầu cuộc trò chuyện'}
                    </p>

                    {user?.phone && (
                      <span className="text-[10px] text-pink-500 font-medium">{user.phone}</span>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* CỘT PHẢI: KHUNG TRÒ CHUYỆN CHÍNH                            */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col bg-[var(--dp-color-surface)] overflow-hidden">
        {activeConv ? (
          <>
            {/* Header khung chat */}
            <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-pink-100 dark:bg-pink-950 text-pink-600 font-bold flex items-center justify-center text-sm">
                  {activeConv.user_profile?.full_name
                    ? activeConv.user_profile.full_name.charAt(0).toUpperCase()
                    : '👤'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                      {activeConv.user_profile?.full_name || 'Khách hàng'}
                    </h3>
                    {activeConv.user_profile?.kyc_status === 'verified' && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        ✓ Đã KYC
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-zinc-500">
                    SĐT: {activeConv.user_profile?.phone || 'Chưa cập nhật'}
                  </span>
                </div>
              </div>

              {/* Nút hành động Admin */}
              <div className="flex items-center gap-2">
                {activeConv.status === 'active' && (
                  <button
                    onClick={() => void handleArchive()}
                    className="px-3 py-1.5 rounded-control border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white hover:border-rose-600 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                    title="Lưu trữ cuộc trò chuyện và đóng phiên tư vấn"
                  >
                    <span>📁</span>
                    <span>Lưu trữ cuộc trò chuyện</span>
                  </button>
                )}
                {activeConv.status === 'closed' && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                    Đã đóng phiên
                  </span>
                )}
              </div>
            </div>

            {/* Vùng Tin Nhắn */}
            <div
              ref={messagesContainerRef}
              className="flex-1 overflow-y-auto p-4 space-y-2 bg-[var(--dp-color-ground)]"
            >
              {loadingMessages ? (
                <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                  Đang tải tin nhắn...
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                  Chưa có tin nhắn nào trong cuộc trò chuyện này
                </div>
              ) : (
                <>
                  {hasMoreMessages && (
                    <div className="text-center pb-1">
                      <button
                        type="button"
                        onClick={handleLoadOlderMessages}
                        disabled={isLoadingOlder}
                        className="px-3 py-1 text-[11px] font-bold clay-pill-secondary rounded-control disabled:opacity-50"
                      >
                        {isLoadingOlder ? 'Đang tải...' : '⬆ Tải tin nhắn cũ hơn'}
                      </button>
                    </div>
                  )}
                  {messages.map((msg) => (
                    <ChatMessageItem
                      key={msg.id}
                      message={msg}
                      isOwn={msg.sender_role === 'admin'}
                      onReply={handleReplyMessage}
                      onOpenImages={handleOpenLightbox}
                    />
                  ))}
                </>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Thông báo lỗi nếu có */}
            {sendError && (
              <div className="px-4 py-2 clay-cushion-pink border-t border-[var(--dp-color-border)] flex items-center justify-between text-xs font-bold">
                <span className="truncate pr-2">⚠ {sendError}</span>
                <button
                  type="button"
                  onClick={() => setSendError(null)}
                  className="font-black text-ink-secondary hover:text-ink"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Khung Nhập Liệu Admin */}
            <div className="p-3 border-t border-[var(--dp-color-border)] bg-[var(--dp-color-surface)]">
              {replyingTo && (
                <div className="mb-2 px-3 py-1.5 rounded-lg bg-pink-50 dark:bg-zinc-800 border-l-4 border-pink-500 flex items-center justify-between text-xs animate-in fade-in">
                  <div className="truncate pr-2">
                    <span className="font-bold text-pink-600 dark:text-pink-400 block text-[11px]">
                      Đang trả lời:
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-300 truncate block text-[11px]">
                      {replyingTo.content || '📷 [Hình ảnh]'}
                    </span>
                  </div>
                  <button
                    onClick={() => setReplyingTo(null)}
                    className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 font-bold p-1"
                  >
                    ✕
                  </button>
                </div>
              )}

              {imagePreviews.length > 0 && (
                <div className="flex gap-2 mb-2 p-1 overflow-x-auto">
                  {imagePreviews.map((preview, idx) => (
                    <div key={idx} className="relative w-14 h-14 shrink-0 rounded-media overflow-hidden clay-media-frame">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={preview} alt="Xem trước" className="w-full h-full object-contain" />
                      <button
                        onClick={() => handleRemoveImage(idx)}
                        className="absolute top-0.5 right-0.5 w-4 h-4 bg-black/60 text-white rounded-full flex items-center justify-center text-[10px]"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  multiple
                  onChange={handleImageSelect}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSending || selectedImages.length >= 3}
                  className="p-2 rounded-control clay-pill-secondary text-ink-secondary hover:text-ink transition-colors"
                  title="Gửi ảnh tư vấn"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </button>

                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void handleSend()
                    }
                  }}
                  rows={1}
                  placeholder="Gõ tin nhắn phản hồi khách hàng..."
                  className="flex-1 max-h-24 resize-none clay-inset-well rounded-control px-3 py-2 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[var(--focus)]"
                />

                <button
                  onClick={() => void handleSend()}
                  disabled={isSending || (!inputText.trim() && selectedImages.length === 0)}
                  className="p-2.5 rounded-control clay-pill-primary transition-all disabled:opacity-40"
                  aria-label="Gửi tin nhắn"
                >
                  {isSending ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <svg className="w-4 h-4 transform rotate-45 -mr-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.5}
                        d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-zinc-400">
            <span className="text-4xl mb-3">💬</span>
            <h4 className="font-bold text-sm text-zinc-700 dark:text-zinc-300">
              Chọn một cuộc trò chuyện để bắt đầu tư vấn
            </h4>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm">
              Bạn có thể xem lịch sử trao đổi, hỗ trợ kích cỡ trang phục, giải đáp thắc mắc về đơn hàng và lưu trữ phiên khi hoàn tất.
            </p>
          </div>
        )}
      </div>

      {/* Lightbox xem ảnh Admin */}
      <ChatLightbox
        images={lightboxImages}
        initialIndex={lightboxIndex}
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
      />
    </div>
  )
}
