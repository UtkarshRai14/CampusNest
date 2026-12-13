import { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import socket, { onReconnect } from '../api/socket'
import useAuthStore from '../store/authStore'
import useIsMobile from '../hooks/useIsMobile'
import { errorMessage } from '../constants'

const isInConversation = (msg, conv) => msg.listing_id === conv.listing_id
  && (msg.sender_id === conv.other_user_id || msg.receiver_id === conv.other_user_id)

const sameConversation = (a, b) => a?.listing_id === b?.listing_id && a?.other_user_id === b?.other_user_id

// A saved message can arrive twice (send response and live event) but is shown once.
// It takes the place of this tab's temporary copy of the same text, if there is one.
function withMessage(list, msg) {
  if (list.some(m => m.id === msg.id)) return list
  const tempIndex = list.findIndex(m => String(m.id).startsWith('temp-') && m.sender_id === msg.sender_id && m.content === msg.content)
  return tempIndex === -1 ? [...list, msg] : list.map((m, i) => (i === tempIndex ? msg : m))
}

export function mergeMessages(existing, incoming) {
  return incoming.reduce(withMessage, existing).sort((a, b) => {
    const timeDifference = new Date(a.created_at) - new Date(b.created_at)
    return timeDifference || String(a.id).localeCompare(String(b.id), undefined, { numeric: true })
  })
}

// Today's messages show the time; older ones also show the date.
export function formatMessageTime(value, now = new Date()) {
  const date = new Date(value)
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (date.toDateString() === now.toDateString()) return time
  const sameYear = date.getFullYear() === now.getFullYear()
  return `${date.toLocaleDateString([], { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })}, ${time}`
}

const avatar = (name, size) => (
  <div style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, background: '#00A896', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: size * 0.4 }}>
    {name?.[0]?.toUpperCase() || '?'}
  </div>
)

const iconButton = { height: 34, padding: '0 12px', borderRadius: 17, border: '1.5px solid #D0ECE8', background: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#00A896', flexShrink: 0 }

export default function Messages() {
  const { user } = useAuthStore()
  const isMobile = useIsMobile()
  const location = useLocation()
  const navigate = useNavigate()
  const [conversations, setConversations] = useState([])
  const [activeConv, setActiveConv] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const [olderCursor, setOlderCursor] = useState(null)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const bottomRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const shouldScrollToBottomRef = useRef(true)
  // Socket handlers are registered once, so they read the open conversation through a ref.
  const activeConvRef = useRef(null)
  const sendingRef = useRef(false)
  // A conversation to open once the list loads (after messaging a seller from a listing).
  const pendingOpenRef = useRef(location.state?.open || null)

  useEffect(() => {
    if (shouldScrollToBottomRef.current) bottomRef.current?.scrollIntoView({ block: 'end' })
    shouldScrollToBottomRef.current = true
  }, [messages])

  const fetchConversations = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await API.get('/messages/conversations')
      const data = Array.isArray(res.data?.conversations) ? res.data.conversations : []
      setConversations(data)
      setLoadError(false)
      // Keep the open conversation's details (name, contact settings) current.
      const open = activeConvRef.current && data.find(c => sameConversation(c, activeConvRef.current))
      if (open) { activeConvRef.current = open; setActiveConv(open) }
      return data
    } catch {
      if (!silent) setLoadError(true)
      return null
    } finally {
      if (!silent) setLoading(false)
    }
  }

  // Opening a thread also marks the messages you received in it as read.
  const fetchThread = async (conv, beforeId = null) => {
    const params = { limit: 50 }
    if (beforeId) params.before_id = beforeId
    const res = await API.get(`/messages/${conv.listing_id}/${conv.other_user_id}`, { params })
    return {
      messages: Array.isArray(res.data) ? res.data : [],
      hasMore: res.headers['x-has-more'] === 'true',
      nextBeforeId: res.headers['x-next-before-id'] || null,
    }
  }

  const isStillActive = (conv) => sameConversation(activeConvRef.current, conv)

  const markRead = (conv) => API.post(`/messages/${conv.listing_id}/${conv.other_user_id}/read`).catch(() => {})

  const closeConversation = () => {
    activeConvRef.current = null
    setActiveConv(null)
    setMessages([])
    setHasMoreMessages(false)
    setOlderCursor(null)
  }

  const applyThread = (conv, result, mergeWithCurrent) => {
    if (!isStillActive(conv)) return
    setMessages(prev => mergeMessages(mergeWithCurrent ? prev : [], result.messages))
    setHasMoreMessages(result.hasMore)
    setOlderCursor(result.nextBeforeId)
  }

  const openConversation = async (conv) => {
    activeConvRef.current = conv
    setActiveConv(conv)
    setMessages([])
    setHasMoreMessages(false)
    setOlderCursor(null)
    shouldScrollToBottomRef.current = true
    try {
      const result = await fetchThread(conv)
      // Keep anything that arrived live while the thread was loading.
      applyThread(conv, result, true)
      fetchConversations(true)
    } catch {
      toast.error('Failed to load messages')
    }
  }

  const reloadActiveThread = async () => {
    const conv = activeConvRef.current
    if (!conv) return
    try { applyThread(conv, await fetchThread(conv), true) } catch {}
  }

  useEffect(() => {
    fetchConversations().then(data => {
      const pending = pendingOpenRef.current
      pendingOpenRef.current = null
      if (!pending || !data) return
      navigate(location.pathname, { replace: true, state: null })
      const conv = data.find(c => sameConversation(c, pending))
      if (conv) openConversation(conv)
    })

    const onNewMessage = async (msg) => {
      const conv = activeConvRef.current
      if (conv && isInConversation(msg, conv)) {
        setMessages(prev => mergeMessages(prev, [msg]))
        // The conversation is open, so a message from the other person is read on arrival.
        if (msg.sender_id === conv.other_user_id) await markRead(conv)
      }
      fetchConversations(true)
    }
    // Messages were deleted, or live updates were missed while offline.
    const reload = async () => {
      const updated = await fetchConversations(true)
      const conv = activeConvRef.current
      if (conv && updated && !updated.some(item => sameConversation(item, conv))) {
        closeConversation()
        return
      }
      await reloadActiveThread()
    }

    socket.on('message:new', onNewMessage)
    socket.on('messages:deleted', reload)
    const stopReconnectReload = onReconnect(reload)
    return () => {
      socket.off('message:new', onNewMessage)
      socket.off('messages:deleted', reload)
      stopReconnectReload()
    }
  }, [])

  const loadOlderMessages = async () => {
    const conv = activeConvRef.current
    if (!conv || !hasMoreMessages || !olderCursor || loadingOlder) return
    const container = messagesContainerRef.current
    const previousHeight = container?.scrollHeight || 0
    const previousTop = container?.scrollTop || 0
    setLoadingOlder(true)
    shouldScrollToBottomRef.current = false
    try {
      const result = await fetchThread(conv, olderCursor)
      if (!isStillActive(conv)) { shouldScrollToBottomRef.current = true; return }
      setMessages(prev => mergeMessages(result.messages, prev))
      setHasMoreMessages(result.hasMore)
      setOlderCursor(result.nextBeforeId)
      requestAnimationFrame(() => {
        if (container) container.scrollTop = previousTop + (container.scrollHeight - previousHeight)
      })
    } catch {
      shouldScrollToBottomRef.current = true
      toast.error('Failed to load older messages')
    } finally {
      setLoadingOlder(false)
    }
  }

  const hideConversation = async () => {
    if (!activeConv) return
    if (!window.confirm('Remove this conversation from your inbox? The other person keeps their copy, and it comes back if either of you writes again.')) return
    try {
      await API.delete(`/messages/${activeConv.listing_id}/${activeConv.other_user_id}`)
      toast.success('Conversation removed')
      closeConversation()
      fetchConversations(true)
    } catch {
      toast.error('Failed to remove the conversation')
    }
  }

  const sendMessage = async () => {
    const text = input.trim()
    const conv = activeConv
    if (!text || !conv || sendingRef.current) return
    sendingRef.current = true
    setInput('')
    setSending(true)

    const tempMsg = {
      id: `temp-${Date.now()}`,
      content: text,
      sender_id: user.id,
      receiver_id: conv.other_user_id,
      listing_id: conv.listing_id,
      created_at: new Date().toISOString(),
    }
    setMessages(prev => [...prev, tempMsg])

    try {
      const res = await API.post('/messages/', { content: text, listing_id: conv.listing_id, receiver_id: conv.other_user_id })
      // The live event for this message may have arrived first.
      if (isStillActive(conv)) setMessages(prev => mergeMessages(prev.filter(m => m.id !== tempMsg.id), [res.data]))
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to send'))
      setMessages(prev => prev.filter(m => m.id !== tempMsg.id))
      setInput(text)
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const showList = !isMobile || !activeConv
  const showThread = !isMobile || activeConv

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 20px' }}>
      <h1 style={{ fontSize: 24, fontWeight: 900, color: '#0D2B35', marginBottom: 16 }}>Messages</h1>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '300px 1fr', gap: 16, height: isMobile ? 'calc(100vh - 170px)' : '72vh', minHeight: 420 }}>
        {showList && (
          <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #D0F5F0', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #E0F5F0', fontWeight: 800, color: '#0D2B35', display: 'flex', alignItems: 'center' }}>
              Conversations
              <button onClick={() => fetchConversations()} style={{ marginLeft: 'auto', ...iconButton, height: 28 }}>Refresh</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {loading ? (
                <p style={{ padding: 20, color: '#7A9BA8' }}>Loading…</p>
              ) : loadError ? (
                <div style={{ padding: 20, textAlign: 'center' }}>
                  <p style={{ color: '#7A9BA8', fontSize: 14, marginBottom: 10 }}>Unable to load conversations.</p>
                  <button onClick={() => fetchConversations()} style={iconButton}>Try again</button>
                </div>
              ) : conversations.length === 0 ? (
                <div style={{ padding: '32px 20px', textAlign: 'center' }}>
                  <p style={{ color: '#7A9BA8', fontSize: 14, marginBottom: 12 }}>No messages yet. Find something you like and message the seller.</p>
                  <Link to="/listings" style={{ color: '#00A896', fontWeight: 700 }}>Browse listings</Link>
                </div>
              ) : conversations.map(conv => {
                const active = sameConversation(activeConv, conv)
                return (
                  <button key={conv.conversation_id} onClick={() => openConversation(conv)}
                    style={{ display: 'flex', width: '100%', textAlign: 'left', alignItems: 'center', gap: 12, padding: '12px 16px', cursor: 'pointer', border: 'none', borderBottom: '1px solid #F0F8F6', borderLeft: `3px solid ${active ? '#00A896' : 'transparent'}`, background: active ? '#F0FFFE' : '#fff', fontFamily: 'inherit' }}>
                    {avatar(conv.other_user_name, 40)}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, color: '#0D2B35', fontSize: 14 }}>{conv.other_user_name}</div>
                      <div style={{ fontSize: 12, color: '#00A896', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{conv.listing_title}</div>
                      {conv.last_message && (
                        <div style={{ fontSize: 12, color: conv.unread_count > 0 ? '#0D2B35' : '#7A9BA8', fontWeight: conv.unread_count > 0 ? 700 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{conv.last_message}</div>
                      )}
                    </div>
                    {conv.unread_count > 0 && (
                      <span style={{ background: '#00A896', color: '#fff', borderRadius: 10, minWidth: 20, height: 20, padding: '0 6px', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{conv.unread_count}</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {showThread && (
          <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #D0F5F0', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {!activeConv ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7A9BA8', padding: 20, textAlign: 'center' }}>
                Select a conversation to read and reply.
              </div>
            ) : (
              <>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid #E0F5F0', display: 'flex', alignItems: 'center', gap: 10 }}>
                  {isMobile && (
                    <button onClick={closeConversation} aria-label="Back to conversations" style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#00A896', padding: 0 }}>←</button>
                  )}
                  {avatar(activeConv.other_user_name, 36)}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, color: '#0D2B35', fontSize: 14 }}>{activeConv.other_user_name}</div>
                    <Link to={`/listings/${activeConv.listing_id}`} style={{ fontSize: 12, color: '#00A896', fontWeight: 600, textDecoration: 'none', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {activeConv.listing_title}
                    </Link>
                    {(activeConv.other_user_email || activeConv.other_user_whatsapp) && (
                      <div style={{ display: 'flex', gap: 10, marginTop: 2, flexWrap: 'wrap', fontSize: 12 }}>
                        {activeConv.other_user_email && <a href={`mailto:${activeConv.other_user_email}`} style={{ color: '#7A9BA8', textDecoration: 'none' }}>✉️ {activeConv.other_user_email}</a>}
                        {activeConv.other_user_whatsapp && (
                          <a href={`https://wa.me/91${activeConv.other_user_whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" style={{ color: '#1DA851', fontWeight: 700, textDecoration: 'none' }}>📱 WhatsApp</a>
                        )}
                      </div>
                    )}
                  </div>
                  <button onClick={hideConversation} title="Remove conversation from your inbox" style={{ ...iconButton, color: '#E05555', borderColor: '#FFD0D0' }}>Remove</button>
                </div>

                <div ref={messagesContainerRef} style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10, background: '#FAFFFE' }}>
                  {hasMoreMessages && (
                    <button type="button" onClick={loadOlderMessages} disabled={loadingOlder} style={{ ...iconButton, alignSelf: 'center' }}>
                      {loadingOlder ? 'Loading…' : 'Load older messages'}
                    </button>
                  )}
                  {messages.map(m => {
                    const isMine = m.sender_id === user?.id
                    return (
                      <div key={m.id} style={{ display: 'flex', justifyContent: isMine ? 'flex-end' : 'flex-start' }}>
                        <div style={{
                          maxWidth: isMobile ? '82%' : '65%', padding: '9px 14px', borderRadius: 16,
                          borderBottomRightRadius: isMine ? 4 : 16, borderBottomLeftRadius: isMine ? 16 : 4,
                          background: isMine ? '#00A896' : '#fff', color: isMine ? '#fff' : '#0D2B35',
                          border: isMine ? 'none' : '1px solid #E0F5F0', fontSize: 14, lineHeight: 1.5,
                          whiteSpace: 'pre-line', overflowWrap: 'anywhere',
                        }}>
                          {m.content}
                          <div style={{ fontSize: 10, opacity: 0.75, marginTop: 3, textAlign: 'right' }}>{formatMessageTime(m.created_at)}</div>
                        </div>
                      </div>
                    )
                  })}
                  <div ref={bottomRef} />
                </div>

                <form onSubmit={e => { e.preventDefault(); sendMessage() }}
                  style={{ padding: 10, borderTop: '1px solid #E0F5F0', display: 'flex', gap: 8 }}>
                  <input value={input} onChange={e => setInput(e.target.value)} maxLength={2000} aria-label="Type a message"
                    placeholder="Type a message…"
                    style={{ flex: 1, minWidth: 0, padding: '11px 14px', borderRadius: 22, border: '1.5px solid #D0ECE8', outline: 'none', fontSize: 14, color: '#0D2B35', background: '#F8FFFE' }} />
                  <button type="submit" disabled={sending || !input.trim()}
                    style={{ padding: '0 18px', borderRadius: 22, border: 'none', background: input.trim() ? '#00A896' : '#E0F5F0', color: input.trim() ? '#fff' : '#7A9BA8', fontWeight: 700, cursor: input.trim() ? 'pointer' : 'not-allowed' }}>
                    Send
                  </button>
                </form>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
