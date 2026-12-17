'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useChatStore } from '@/store/useChatStore'
import { useChatRealtime } from '@/hooks/useChatRealtime'
import {
  getUserChatSummary,
  getOrCreateUserConversation,
  fetchConversationMessagesPage,
  hydrateChatContextCard,
  sendChatMessage,
  markChatAsRead,
  startNewConversationSession,
  uploadChatImage,
} from '@/lib/supabase/chat-actions'
import { compressImageToWebP } from '@/lib/utils/image-compression'
import {
  mergeIncomingMessage,
  replaceOptimisticMessage,
  prependOlderMessages,
} from '@/lib/utils/chat-helpers'
import { ChatMessageItem } from './ChatMessageItem'
import { ChatLightbox } from './ChatLightbox'
import type { Conversation, ChatMessage, QuotedMessagePreview } from '@/types/chat'

export function FloatingChatWidget() {
  const router = useRouter()
  const pathname = usePathname()
  const {
    isOpen,
    isMinimized,
    activeContext,
    replyingTo,
    unreadCount,
    toggleChat,
    closeChat,
    minimizeChat,
    clearContext,
    setReplyingTo,
    setUnreadCount,
    resetUnreadCount,
  } = useChatStore()

  const [userId, setUserId] = useState<string | null>(null)
  const [conversation, setConversation] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [inputText, setInputText] = useState('')
  const [selectedImages, setSelectedImages] = useState<File[]>([])
  const [imagePreviews, setImagePreviews] = useState<string[]>([])
  const [isSending, setIsSending] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [showLoginPrompt, setShowLoginPrompt] = useState(false)

  // Lightbox state
  const [lightboxImages, setLightboxImages] = useState<string[]>([])
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)

  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Refs ngăn re-fetch trùng lặp khi đóng/mở/thu nhỏ cửa sổ chat
  const prevUserIdRef = useRef<string | null | undefined>(undefined)
  const hasLoadedFullMessagesRef = useRef(false)
  const isFetchingFullRef = useRef(false)
  const isOpenRef = useRef(isOpen)
  isOpenRef.current = isOpen
  const isMinimizedRef = useRef(isMinimized)
  isMinimizedRef.current = isMinimized

  const clearLocalDraftsAndMessages = useCallback(() => {
    setConversation(null)
    setMessages([])
    setHasMoreMessages(false)
    setInputText('')
    setSelectedImages([])
    setImagePreviews((prev) => {
      prev.forEach((url) => URL.revokeObjectURL(url))
      return []
    })
    setSendError(null)
    setReplyingTo(null)
    hasLoadedFullMessagesRef.current = false
    isFetchingFullRef.current = false
  }, [setReplyingTo])

  // 1. Đọc session tức thì từ cookie (0ms) & lắng nghe đổi tài khoản / đăng xuất
  useEffect(() => {
    let mounted = true
    const supabase = createClient()

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      setUserId(session?.user?.id ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return
      const nextId = session?.user?.id ?? null
      setUserId(nextId)

      if (event === 'SIGNED_OUT' || !nextId) {
        clearLocalDraftsAndMessages()
        useChatStore.getState().resetChatState()
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [clearLocalDraftsAndMessages])

  // 2. Khi userId thực sự thay đổi: reset dữ liệu cũ & chỉ nạp tóm tắt nhẹ nếu chat đang đóng
  useEffect(() => {
    if (prevUserIdRef.current === userId) return
    prevUserIdRef.current = userId

    clearLocalDraftsAndMessages()

    if (!userId) {
      useChatStore.getState().resetChatState()
      return
    }

    let cancelled = false
    // Nếu khung chat chưa mở, chỉ lấy summary 1 query nhẹ (không tải lịch sử tin nhắn, không tạo dòng rỗng)
    if (!isOpenRef.current) {
      getUserChatSummary()
        .then((res) => {
          if (cancelled || !res.conversation) return
          setConversation((prev) => prev ?? res.conversation)
          setUnreadCount(res.conversation.user_unread_count || 0)
        })
        .catch(() => {})
    }

    return () => {
      cancelled = true
    }
  }, [userId, clearLocalDraftsAndMessages, setUnreadCount])

  const scrollToBottom = useCallback((smooth = true) => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: smooth ? 'smooth' : 'auto',
      })
    }
  }, [])

  // 3. Chỉ nạp toàn bộ tin nhắn 1 LẦN DUY NHẤT khi người dùng thực sự mở cửa sổ chat
  useEffect(() => {
    if (!userId || !isOpen || isMinimized) return
    if (hasLoadedFullMessagesRef.current || isFetchingFullRef.current) return

    let cancelled = false
    isFetchingFullRef.current = true
    setIsLoading(true)

    getOrCreateUserConversation()
      .then((res) => {
        if (cancelled) return
        hasLoadedFullMessagesRef.current = true
        if (res.conversation) {
          const unread = res.conversation.user_unread_count || 0
          setConversation({ ...res.conversation, user_unread_count: 0 })
          setMessages(res.messages)
          setHasMoreMessages(res.hasMore)
          resetUnreadCount()

          if (unread > 0) {
            void markChatAsRead(res.conversation.id, 'user')
          }
          requestAnimationFrame(() => scrollToBottom(false))
        }
      })
      .catch((err) => {
        console.warn('Lỗi tải cuộc hội thoại:', err)
      })
      .finally(() => {
        isFetchingFullRef.current = false
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [userId, isOpen, isMinimized, resetUnreadCount, scrollToBottom])

  // 4. Khi mở lại từ trạng thái thu nhỏ/đóng (đã có sẵn cache trong RAM): cuộn xuống & xóa badge chưa đọc nếu cần
  useEffect(() => {
    if (!isOpen || isMinimized || !conversation) return

    requestAnimationFrame(() => scrollToBottom(false))

    if (unreadCount > 0 || (conversation.user_unread_count ?? 0) > 0) {
      resetUnreadCount()
      setConversation((prev) => (prev ? { ...prev, user_unread_count: 0 } : prev))
      void markChatAsRead(conversation.id, 'user')
    }
  }, [isOpen, isMinimized, conversation, unreadCount, resetUnreadCount, scrollToBottom])

  // 5. Phân trang: Tải thêm các tin nhắn cũ hơn
  const handleLoadOlderMessages = useCallback(async () => {
    if (!conversation || isLoadingOlder || !hasMoreMessages || messages.length === 0) return
    const oldestCreatedAt = messages[0].created_at
    const container = messagesContainerRef.current
    const prevScrollHeight = container?.scrollHeight ?? 0

    setIsLoadingOlder(true)
    try {
      const page = await fetchConversationMessagesPage(conversation.id, {
        before: oldestCreatedAt,
      })
      setMessages((prev) => prependOlderMessages(prev, page.messages))
      setHasMoreMessages(page.hasMore)

      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight
        }
      })
    } catch (err) {
      console.warn('Lỗi tải tin nhắn cũ:', err)
    } finally {
      setIsLoadingOlder(false)
    }
  }, [conversation, isLoadingOlder, hasMoreMessages, messages])

  // 6. Lắng nghe Realtime (kèm tự giải quyết reply_to cục bộ & hydrate thẻ ngữ cảnh)
  useChatRealtime({
    conversationId: conversation?.id || null,
    currentUserId: userId,
    onNewMessage: (newMsg) => {
      setMessages((prev) => mergeIncomingMessage(prev, newMsg))

      if (newMsg.context_type && newMsg.context_id && !newMsg.context_data) {
        void hydrateChatContextCard(newMsg.context_type, newMsg.context_id).then((ctx) => {
          if (!ctx) return
          setMessages((prev) =>
            prev.map((m) => (m.id === newMsg.id ? { ...m, context_data: ctx } : m))
          )
        })
      }

      const isFromAdmin = newMsg.sender_role === 'admin'
      if (isFromAdmin) {
        if (isOpenRef.current && !isMinimizedRef.current && conversation) {
          void markChatAsRead(conversation.id, 'user')
          resetUnreadCount()
        } else {
          useChatStore.getState().incrementUnreadCount()
        }
      }

      if (isOpenRef.current && !isMinimizedRef.current) {
        setTimeout(() => scrollToBottom(true), 60)
      }
    },
  })

  // 7. Xử lý mở Chat (Kiểm tra đăng nhập)
  const handleToggleClick = () => {
    if (!userId) {
      setShowLoginPrompt(true)
      return
    }
    toggleChat()
  }

  // 8. Xử lý chọn ảnh đính kèm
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

  // 9. Gửi tin nhắn: Optimistic UI 0ms + Nén/Upload ảnh song song
  const handleSend = async () => {
    if ((!inputText.trim() && selectedImages.length === 0) || !conversation || isSending) {
      return
    }

    setIsSending(true)
    setSendError(null)

    const textToSend = inputText.trim()
    const imagesToUpload = [...selectedImages]
    const localPreviewUrls = [...imagePreviews]
    const currentReplyingTo = replyingTo
    const currentContext = activeContext
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

    // Hiển thị ngay bong bóng tin nhắn tạm (0ms)
    const optimisticMsg: ChatMessage = {
      id: tempId,
      conversation_id: conversation.id,
      sender_id: userId,
      sender_role: 'user',
      content: textToSend || null,
      image_urls: localPreviewUrls,
      reply_to_id: currentReplyingTo?.id || null,
      reply_to: currentReplyingTo,
      context_type: currentContext?.type || null,
      context_id: currentContext?.id || null,
      context_data: currentContext
        ? {
            type: currentContext.type,
            id: currentContext.id,
            title: currentContext.title,
            subtitle: currentContext.subtitle,
            image: currentContext.image,
            price: currentContext.price,
            status: currentContext.status,
          }
        : null,
      is_read: false,
      created_at: new Date().toISOString(),
      optimistic: true,
    }

    setMessages((prev) => [...prev, optimisticMsg])
    setInputText('')
    setSelectedImages([])
    setImagePreviews([])
    setReplyingTo(null)
    clearContext()
    requestAnimationFrame(() => scrollToBottom(true))

    try {
      // Nén & upload toàn bộ ảnh đính kèm SONG SONG (nhanh gấp 3 lần khi gửi nhiều ảnh)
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
        conversation_id: conversation.id,
        content: textToSend,
        image_urls: uploadedUrls,
        reply_to_id: currentReplyingTo?.id || null,
        context_type: currentContext?.type || null,
        context_id: currentContext?.id || null,
      })

      if (result.success && result.message) {
        setMessages((prev) => replaceOptimisticMessage(prev, tempId, result.message!))
      } else {
        throw new Error(result.error || 'Không thể gửi tin nhắn')
      }
    } catch (err: unknown) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId))
      if (textToSend) {
        setInputText((cur) => cur || textToSend)
      }
      setSendError(err instanceof Error ? err.message : 'Lỗi gửi tin nhắn, vui lòng thử lại.')
    } finally {
      localPreviewUrls.forEach((url) => URL.revokeObjectURL(url))
      setIsSending(false)
    }
  }

  // 10. Bắt đầu phiên hỗ trợ mới khi phiên cũ đã đóng
  const handleStartNewSession = async () => {
    setIsLoading(true)
    setSendError(null)
    try {
      const res = await startNewConversationSession()
      if (res.conversation) {
        setConversation(res.conversation)
        setMessages([])
        setHasMoreMessages(false)
        hasLoadedFullMessagesRef.current = true
      }
    } catch (err) {
      console.warn('Lỗi mở phiên mới:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // Ổn định tham chiếu callback cho React.memo(ChatMessageItem)
  const handleReplyMessage = useCallback(
    (quote: QuotedMessagePreview) => {
      setReplyingTo(quote)
    },
    [setReplyingTo]
  )

  const handleOpenLightbox = useCallback((images: string[], index: number) => {
    setLightboxImages(images)
    setLightboxIndex(index)
    setIsLightboxOpen(true)
  }, [])

  const isAuthPage =
    pathname === '/login' ||
    pathname?.startsWith('/login/') ||
    pathname === '/register' ||
    pathname?.startsWith('/register/')

  const isAdminPage =
    pathname === '/dashboard' ||
    pathname?.startsWith('/dashboard/') ||
    pathname === '/admin' ||
    pathname?.startsWith('/admin/')

  useEffect(() => {
    if (isAuthPage || isAdminPage) {
      closeChat()
    }
  }, [isAuthPage, isAdminPage, closeChat])

  if (isAuthPage || isAdminPage) {
    return null
  }

  return (
    <>
      {/* ──────────────────────────────────────────────────────────── */}
      {/* 1. NÚT BONG BÓNG CHAT NỔI (FLOATING ACTION BUTTON)          */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-20 md:bottom-6 right-5 md:right-6 z-50 select-none">
        <button
          onClick={handleToggleClick}
          className="relative w-14 h-14 clay-pill-primary flex items-center justify-center transition-all duration-300 shadow-xl"
          aria-label="Mở hộp chat tư vấn"
        >
          {isOpen ? (
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
            </svg>
          ) : (
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
              />
            </svg>
          )}

          {unreadCount > 0 && !isOpen && (
            <span className="absolute -top-1 -right-1 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-black w-5 h-5 rounded-full flex items-center justify-center shadow-md animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 2. CỬA SỔ CHAT (PC POPOVER & MOBILE FULLSCREEN)              */}
      {/* ──────────────────────────────────────────────────────────── */}
      {isOpen && (
        <div
          className={`fixed z-50 clay-tray flex flex-col shadow-2xl transition-all duration-300 overflow-hidden ${
            isMinimized
              ? 'hidden'
              : 'inset-0 md:inset-auto md:bottom-24 md:right-6 md:w-[380px] md:h-[530px] md:rounded-tray'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 clay-surface border-b border-[var(--border)] text-ink flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <div className="w-9 h-9 rounded-full clay-cushion-pink flex items-center justify-center text-base font-black shadow-inner">
                  🌸
                </div>
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-zinc-800 rounded-full"></span>
              </div>
              <div>
                <h3 className="font-sans font-black text-sm tracking-wide leading-tight text-ink">CosRent Support</h3>
                <span className="text-[11px] text-ink-secondary flex items-center gap-1 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Trực tuyến tư vấn
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={minimizeChat}
                className="hidden md:inline-flex p-1.5 rounded-control clay-pill-secondary text-ink-secondary hover:text-ink transition-colors"
                title="Thu nhỏ"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M20 12H4" />
                </svg>
              </button>

              <button
                onClick={closeChat}
                className="p-1.5 rounded-control clay-pill-secondary text-ink-secondary hover:text-ink transition-colors"
                title="Đóng chat"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Thẻ Ngữ Cảnh ghim nếu người dùng mở từ trang chi tiết */}
          {activeContext && (
            <div className="px-3.5 py-2.5 clay-cushion-warm border-b border-[var(--border)] flex items-center justify-between text-xs text-ink animate-in slide-in-from-top-1">
              <div className="flex items-center gap-2 truncate">
                {activeContext.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeContext.image}
                    alt={activeContext.title}
                    className="w-8 h-10 object-contain rounded-media shrink-0 clay-media-frame p-0.5"
                  />
                )}
                <div className="truncate">
                  <span className="text-[10px] uppercase font-black text-accent block">
                    Đang hỏi về:
                  </span>
                  <span className="font-bold text-ink truncate block">
                    {activeContext.title}
                  </span>
                </div>
              </div>
              <button
                onClick={clearContext}
                className="p-1 text-ink-secondary hover:text-ink transition-colors font-black"
                title="Bỏ ghim"
              >
                ✕
              </button>
            </div>
          )}

          {/* Vùng Tin Nhắn */}
          <div
            ref={messagesContainerRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-2 bg-transparent"
          >
            {isLoading ? (
              <div className="h-full flex flex-col items-center justify-center text-ink-secondary text-xs gap-2">
                <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin"></div>
                <span>Đang tải tin nhắn...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4">
                <div className="w-16 h-16 rounded-full clay-cushion-pink flex items-center justify-center text-2xl mb-3 shadow-inner">
                  💬
                </div>
                <h4 className="font-sans font-black text-sm text-ink">
                  Chào mừng bạn đến CosRent!
                </h4>
                <p className="text-xs text-ink-secondary mt-1 max-w-[240px] font-medium">
                  Bạn cần tư vấn về kích cỡ trang phục, tóc giả hay ngày thuê? Hãy gửi tin nhắn cho shop nhé!
                </p>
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
                    isOwn={msg.sender_role === 'user'}
                    onReply={handleReplyMessage}
                    onOpenImages={handleOpenLightbox}
                  />
                ))}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Thông báo lỗi gửi tin nếu có */}
          {sendError && (
            <div className="px-3.5 py-2 clay-cushion-pink border-t border-[var(--border)] flex items-center justify-between text-xs font-bold">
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

          {/* Banner Thông Báo Khi Phiên Đã Đóng */}
          {conversation?.status === 'closed' && (
            <div className="p-3 clay-surface border-t border-[var(--border)] text-center space-y-2">
              <p className="text-xs text-ink-secondary font-medium">
                Phiên hỗ trợ này đã được lưu trữ (kết thúc).
              </p>
              <button
                onClick={handleStartNewSession}
                className="text-xs font-bold px-4 py-2 clay-pill-primary"
              >
                🌸 Bắt đầu phiên hỗ trợ mới
              </button>
            </div>
          )}

          {/* Khung Nhập Liệu (Chỉ hiện khi phiên 'active') */}
          {conversation?.status !== 'closed' && (
            <div className="p-3 clay-surface border-t border-[var(--border)]">
              {replyingTo && (
                <div className="mb-2 px-3 py-1.5 rounded-control clay-cushion-pink flex items-center justify-between text-xs animate-in fade-in text-ink">
                  <div className="truncate pr-2">
                    <span className="font-black text-accent block text-[11px]">
                      Đang trả lời:
                    </span>
                    <span className="text-ink truncate block text-[11px] font-medium">
                      {replyingTo.content || '📷 [Hình ảnh]'}
                    </span>
                  </div>
                  <button
                    onClick={() => setReplyingTo(null)}
                    className="text-ink-secondary hover:text-ink font-black p-1"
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
                  className="p-2.5 clay-pill-secondary text-ink-secondary hover:text-accent transition-colors disabled:opacity-40"
                  title="Gửi ảnh (tối đa 3 ảnh)"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
                  placeholder="Nhập tin nhắn tư vấn..."
                  className="flex-1 max-h-24 resize-none clay-inset-well rounded-control px-3.5 py-2 text-xs outline-none text-ink placeholder-ink-secondary font-medium"
                />

                <button
                  onClick={() => void handleSend()}
                  disabled={isSending || (!inputText.trim() && selectedImages.length === 0)}
                  className="p-2.5 clay-pill-primary transition-opacity disabled:opacity-40 flex items-center justify-center shrink-0"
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
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 3. MODAL YÊU CẦU ĐĂNG NHẬP DÀNH CHO KHÁCH VÃNG LAI         */}
      {/* ──────────────────────────────────────────────────────────── */}
      {showLoginPrompt && (
        <div
          className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowLoginPrompt(false)}
        >
          <div
            className="clay-tray rounded-tray p-6 sm:p-7 max-w-sm w-full text-center shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 rounded-full clay-cushion-pink text-ink mx-auto flex items-center justify-center text-2xl mb-4">
              💬
            </div>
            <h3 className="font-sans font-black text-base text-ink">
              Trò chuyện cùng Shop CosRent
            </h3>
            <p className="text-xs text-ink-secondary mt-2 leading-relaxed font-medium">
              Vui lòng đăng nhập hoặc tạo tài khoản để bắt đầu trò chuyện trực tiếp với Shop về trang phục và đơn hàng nhé!
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                onClick={() => setShowLoginPrompt(false)}
                className="flex-1 py-2.5 text-xs font-black clay-pill-secondary text-ink-secondary"
              >
                Để sau
              </button>
              <button
                onClick={() => {
                  setShowLoginPrompt(false)
                  closeChat()
                  router.push('/login?redirect=' + encodeURIComponent(window.location.pathname))
                }}
                className="flex-1 py-2.5 text-xs font-black clay-pill-primary"
              >
                Đăng nhập ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 4. TRÌNH XEM ẢNH LIGHTBOX                                   */}
      {/* ──────────────────────────────────────────────────────────── */}
      <ChatLightbox
        images={lightboxImages}
        initialIndex={lightboxIndex}
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
      />
    </>
  )
}
