import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import API from '../api/axios'
import useAuthStore from '../store/authStore'
import useIsMobile from '../hooks/useIsMobile'
import toast from 'react-hot-toast'

const suggestions = [
  'What books do I need for IT Sem 3?',
  'Is anyone selling a calculator?',
  'What is the borrow feature?',
]

const GREETING = { role: 'aria', text: "Hi! I'm ARIA 🤖 — the CampusNest assistant, powered by Gemini. Ask me about current listings or how selling, renting and borrowing work." }

export default function ARIAChat() {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const [messages, setMessages] = useState([GREETING])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [clearingHistory, setClearingHistory] = useState(false)
  const bottomRef = useRef(null)
  const { isAuthenticated } = useAuthStore()

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  const send = async (text) => {
    const msg = (text || input).trim()
    // One question at a time, so replies cannot arrive out of order.
    if (!msg || loading) return
    setInput('')
    setMessages(prev => [...prev, { role: 'user', text: msg }])
    setLoading(true)
    try {
      const endpoint = isAuthenticated ? '/chat/' : '/chat/guest'
      const res = await API.post(endpoint, { message: msg })
      setMessages(prev => [...prev, { role: 'aria', text: res.data.response }])
    } catch (err) {
      const detail = err.response?.data?.detail
      setMessages(prev => [...prev, {
        role: 'aria',
        text: typeof detail === 'string' ? detail : "Sorry, I'm having trouble connecting right now. Please try again!",
      }])
    } finally {
      setLoading(false)
    }
  }

  const clearHistory = async () => {
    if (!isAuthenticated || clearingHistory) return
    if (!window.confirm('Clear your saved ARIA conversation history? This cannot be undone.')) return
    setClearingHistory(true)
    try {
      await API.delete('/chat/history')
      setMessages([GREETING])
      toast.success('ARIA history cleared')
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Could not clear ARIA history')
    } finally {
      setClearingHistory(false)
    }
  }

  return (
    <>
      <motion.button
        onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Close ARIA chat' : 'Open ARIA chat'}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        style={{
          position: 'fixed', bottom: 20, right: 16, zIndex: 9999,
          width: isMobile ? 52 : 60, height: isMobile ? 52 : 60, borderRadius: '50%', border: 'none',
          background: 'linear-gradient(135deg, #00C9B1, #00A896)',
          boxShadow: '0 6px 24px rgba(0,201,177,0.5)',
          cursor: 'pointer', fontSize: isMobile ? 22 : 26,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {open ? '✕' : '🤖'}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.9 }}
            transition={{ type: 'spring', damping: 20 }}
            style={{
              position: 'fixed', bottom: isMobile ? 80 : 100, right: isMobile ? 8 : 12, zIndex: 9998,
              width: isMobile ? 'calc(100vw - 16px)' : 'min(380px, calc(100vw - 24px))',
              height: isMobile ? 'min(75vh, 560px)' : 'min(560px, calc(100vh - 140px))',
              borderRadius: 24,
              background: '#fff', border: '1px solid #D0F5F0',
              boxShadow: '0 20px 60px rgba(0,201,177,0.2)',
              display: 'flex', flexDirection: 'column', overflow: 'hidden',
            }}
          >
            <div style={{
              background: 'linear-gradient(135deg, #00C9B1, #00A896)',
              padding: isMobile ? '12px 14px' : '18px 20px',
              display: 'flex', alignItems: 'center', gap: 12,
            }}>
              <div style={{
                width: isMobile ? 34 : 40, height: isMobile ? 34 : 40, borderRadius: '50%',
                background: 'rgba(255,255,255,0.25)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: isMobile ? 17 : 20, flexShrink: 0,
              }}>🤖</div>
              <div style={{ minWidth: 0, overflow: 'hidden', flex: 1 }}>
                <div style={{ fontWeight: 800, color: '#fff', fontSize: isMobile ? 14 : 16 }}>ARIA</div>
                <div style={{ fontSize: isMobile ? 10 : 12, color: 'rgba(255,255,255,0.8)', whiteSpace: 'nowrap' }}>
                  CampusNest assistant • Gemini
                </div>
              </div>
              {isAuthenticated && (
                <button type="button" onClick={clearHistory} disabled={clearingHistory}
                  aria-label="Clear ARIA conversation history" title="Clear ARIA history"
                  style={{ border: '1px solid rgba(255,255,255,0.5)', borderRadius: 8, padding: '4px 8px', color: '#fff', background: 'rgba(255,255,255,0.15)', fontSize: 11, cursor: clearingHistory ? 'wait' : 'pointer', flexShrink: 0 }}>
                  {clearingHistory ? 'Clearing…' : 'Clear history'}
                </button>
              )}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '12px' : '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {messages.map((m, i) => (
                <motion.div key={i}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}
                >
                  <div style={{
                    maxWidth: isMobile ? '88%' : '82%', padding: isMobile ? '9px 12px' : '10px 14px', borderRadius: 16,
                    borderBottomRightRadius: m.role === 'user' ? 4 : 16,
                    borderBottomLeftRadius: m.role !== 'user' ? 4 : 16,
                    background: m.role === 'user' ? 'linear-gradient(135deg, #00C9B1, #00A896)' : '#F5FFFE',
                    color: m.role === 'user' ? '#fff' : '#0D2B35',
                    fontSize: isMobile ? 13 : 14, lineHeight: 1.5,
                    border: m.role === 'user' ? 'none' : '1px solid #D0F5F0',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                    whiteSpace: 'pre-line',
                  }}>
                    {m.text}
                  </div>
                </motion.div>
              ))}

              {loading && (
                <div style={{ display: 'flex', gap: 6, padding: '10px 14px', background: '#F5FFFE', borderRadius: 16, width: 'fit-content', border: '1px solid #D0F5F0' }}>
                  {[0, 1, 2].map(i => (
                    <motion.div key={i}
                      animate={{ y: [0, -5, 0] }}
                      transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }}
                      style={{ width: 7, height: 7, borderRadius: '50%', background: '#00C9B1' }}
                    />
                  ))}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {messages.length <= 1 && (
              <div style={{ padding: isMobile ? '0 10px 6px' : '0 12px 8px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {suggestions.map(s => (
                  <button key={s} onClick={() => send(s)} style={{
                    padding: isMobile ? '4px 10px' : '5px 12px', borderRadius: 20,
                    border: '1px solid #B2EFE8', background: '#F0FFFE',
                    color: '#00A896', fontSize: isMobile ? 11 : 12,
                    fontWeight: 500, cursor: 'pointer',
                  }}>{s}</button>
                ))}
              </div>
            )}

            <div style={{
              padding: isMobile ? '10px 12px' : '12px 16px', borderTop: '1px solid #E0F5F0',
              display: 'flex', gap: isMobile ? 6 : 10, alignItems: 'center',
              background: '#fff',
            }}>
              <input
                value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && send()}
                aria-label="Message ARIA"
                placeholder="Ask ARIA anything..."
                maxLength={1000}
                style={{
                  flex: 1, minWidth: 0, padding: isMobile ? '9px 12px' : '10px 14px', borderRadius: 20,
                  border: '1.5px solid #D0ECE8', outline: 'none',
                  fontSize: isMobile ? 13 : 14, color: '#0D2B35', background: '#F8FFFE',
                }}
              />
              <motion.button
                whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.95 }}
                onClick={() => send()}
                disabled={loading}
                aria-label="Send message"
                style={{
                  width: isMobile ? 36 : 40, height: isMobile ? 36 : 40, borderRadius: '50%', border: 'none',
                  background: 'linear-gradient(135deg, #00C9B1, #00A896)',
                  color: '#fff', fontSize: isMobile ? 16 : 18, cursor: loading ? 'wait' : 'pointer', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 3px 10px rgba(0,0,0,0.2)',
                }}
              >↑</motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
