'use client'

import { useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { ChatMessage, Conversation } from '@/types/chat'

let sharedAudioContext: AudioContext | null = null

/**
 * Phát âm thanh 'ting' nhẹ nhàng kiểu Messenger bằng Web Audio API
 * Tái sử dụng 1 AudioContext duy nhất để tránh rò rỉ tài nguyên trình duyệt
 */
export function playChimeSound() {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioCtx()
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume()
    }

    const ctx = sharedAudioContext
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(587.33, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1)

    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start()
    osc.stop(ctx.currentTime + 0.25)
  } catch {
    // Trình duyệt có thể chặn autoplay audio nếu chưa có user gesture
  }
}

interface UseChatRealtimeOptions {
  conversationId: string | null
  onNewMessage: (msg: ChatMessage) => void
  currentUserId?: string | null
  enableSound?: boolean
}

export function useChatRealtime({
  conversationId,
  onNewMessage,
  currentUserId,
  enableSound = true,
}: UseChatRealtimeOptions) {
  const onNewMessageRef = useRef(onNewMessage)
  onNewMessageRef.current = onNewMessage

  const currentUserIdRef = useRef(currentUserId)
  currentUserIdRef.current = currentUserId

  const enableSoundRef = useRef(enableSound)
  enableSoundRef.current = enableSound

  useEffect(() => {
    if (!conversationId) return

    const supabase = createClient()
    const channelName = `chat_room_${conversationId}`

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const newMsg = payload.new as ChatMessage
          onNewMessageRef.current({
            ...newMsg,
            image_urls: newMsg.image_urls ?? [],
          })

          // Chỉ phát âm thanh khi tin nhắn đến từ đối phương
          if (enableSoundRef.current && newMsg.sender_id !== currentUserIdRef.current) {
            playChimeSound()
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [conversationId])
}

interface UseAdminConversationsRealtimeOptions {
  enabled?: boolean
  onConversationChange: (eventType: 'INSERT' | 'UPDATE' | 'DELETE', row: Conversation) => void
}

/**
 * Lắng nghe Realtime cập nhật bảng conversations cho Admin Chat Studio
 * để danh sách khách hàng bên trái tự nhảy lên đầu & cập nhật badge chưa đọc tức thì
 */
export function useAdminConversationsRealtime({
  enabled = true,
  onConversationChange,
}: UseAdminConversationsRealtimeOptions) {
  const callbackRef = useRef(onConversationChange)
  callbackRef.current = onConversationChange

  useEffect(() => {
    if (!enabled) return

    const supabase = createClient()
    const channel = supabase
      .channel('admin_conversations_feed')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conversations',
        },
        (payload) => {
          const eventType = payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE'
          const row = (eventType === 'DELETE' ? payload.old : payload.new) as Conversation
          if (row?.id) {
            callbackRef.current(eventType, row)
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [enabled])
}
