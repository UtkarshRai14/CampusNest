import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import useAuthStore from '../store/authStore'
import { CONDITION_LABELS, categoryIcon, errorMessage, formatPrice, formatStatus, listingType } from '../constants'
import useIsMobile from '../hooks/useIsMobile'

const SUGGESTIONS = [
  'Hi! Is this still available?',
  'Hi! Is the price negotiable?',
  'Hi! Where and when can we meet on campus?',
]

const card = { background: '#fff', borderRadius: 16, padding: 22, border: '1px solid #D0F5F0' }
const contactLink = { display: 'block', color: '#00A896', fontWeight: 700, fontSize: 14, textDecoration: 'none', marginTop: 8, wordBreak: 'break-all' }

export default function ListingDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated, user } = useAuthStore()
  const isMobile = useIsMobile()
  const [listing, setListing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setListing(null)
    setImgError(false)
    setMessage('')
    API.get(`/listings/${id}`, { signal: controller.signal })
      .then(r => setListing(r.data))
      .catch(err => {
        if (controller.signal.aborted) return
        toast.error(err.response?.status === 404 ? 'Listing not found' : 'Unable to load listing. Please try again.')
        navigate('/listings')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, isAuthenticated, navigate])

  const sendMessage = async () => {
    const content = message.trim()
    if (!content || sending) return
    setSending(true)
    try {
      await API.post('/messages/', { content, listing_id: listing.id, receiver_id: listing.seller_id })
      toast.success('Message sent to the seller')
      navigate('/messages', { state: { open: { listing_id: listing.id, other_user_id: listing.seller_id } } })
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to send message'))
    } finally {
      setSending(false)
    }
  }

  if (loading) return <p style={{ color: '#7A9BA8', textAlign: 'center', padding: 80 }}>Loading listing…</p>
  if (!listing) return null

  const type = listingType(listing.listing_type)
  const isOwner = user?.id === listing.seller_id
  const isAvailable = listing.availability_status === 'available'
  const hasContact = Boolean(listing.seller_email || listing.seller_whatsapp)

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: isMobile ? 16 : '28px 24px 48px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, fontSize: 14, color: '#7A9BA8', flexWrap: 'wrap' }}>
        <Link to="/listings" style={{ color: '#00A896', textDecoration: 'none', fontWeight: 600 }}>← Browse</Link>
        <span>/</span>
        <Link to={`/listings?category=${encodeURIComponent(listing.category)}`} style={{ color: '#7A9BA8', textDecoration: 'none' }}>{listing.category}</Link>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 380px', gap: 24, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ borderRadius: 16, border: '1px solid #D0F5F0', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: isMobile ? 240 : 360 }}>
            {listing.image_url && !imgError ? (
              <img src={listing.image_url} alt={listing.title} onError={() => setImgError(true)}
                style={{ width: '100%', maxHeight: 440, objectFit: 'contain', padding: 16 }} />
            ) : (
              <span style={{ fontSize: 80, opacity: 0.3 }}>{categoryIcon(listing.category)}</span>
            )}
          </div>

          <div style={card}>
            <h2 style={{ fontWeight: 800, color: '#0D2B35', marginBottom: 10, fontSize: 17 }}>Description</h2>
            <p style={{ color: '#4A6572', lineHeight: 1.7, fontSize: 15, whiteSpace: 'pre-line' }}>{listing.description || 'No description provided.'}</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={card}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <span style={{ padding: '3px 12px', borderRadius: 20, background: type.bg, color: type.color, fontWeight: 700, fontSize: 12 }}>{type.label.toUpperCase()}</span>
              <span style={{ padding: '3px 12px', borderRadius: 20, background: isAvailable ? '#E8FBF8' : '#FFF0F0', color: isAvailable ? '#00A896' : '#E05555', fontWeight: 700, fontSize: 12 }}>
                {formatStatus(listing.availability_status).toUpperCase()}
              </span>
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 900, color: '#0D2B35', marginBottom: 8, lineHeight: 1.3 }}>{listing.title}</h1>
            <div style={{ fontSize: 30, fontWeight: 900, color: '#00A896', marginBottom: 14 }}>
              {formatPrice(listing.price)}
              {type.unit && <span style={{ fontSize: 14, color: '#7A9BA8', fontWeight: 600 }}>{type.unit}</span>}
            </div>
            {[
              ['Category', listing.category],
              ['Condition', `${CONDITION_LABELS[listing.condition] || '—'} (${listing.condition}/5)`],
              ['Department', listing.department_tag || '—'],
              ['Posted', new Date(listing.created_at).toLocaleDateString()],
            ].map(([label, value]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderTop: '1px solid #F0F8F6', fontSize: 14 }}>
                <span style={{ color: '#7A9BA8' }}>{label}</span>
                <span style={{ color: '#0D2B35', fontWeight: 600, textAlign: 'right' }}>{value}</span>
              </div>
            ))}
          </div>

          <div style={card}>
            <h3 style={{ fontWeight: 700, color: '#0D2B35', marginBottom: 12, fontSize: 15 }}>Seller</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#00A896', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: 18, flexShrink: 0 }}>
                {listing.seller_name?.[0]?.toUpperCase() || '?'}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: '#0D2B35' }}>{listing.seller_name || 'Student'}</div>
                <div style={{ fontSize: 13, color: '#7A9BA8' }}>{[listing.seller_school, listing.seller_department].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
            {!isOwner && isAuthenticated && hasContact && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #F0F8F6' }}>
                {listing.seller_email && <a href={`mailto:${listing.seller_email}`} style={contactLink}>✉️ {listing.seller_email}</a>}
                {listing.seller_whatsapp && (
                  <a href={`https://wa.me/91${listing.seller_whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" style={contactLink}>
                    📱 WhatsApp +91 {listing.seller_whatsapp}
                  </a>
                )}
              </div>
            )}
          </div>

          {isOwner ? (
            <div style={{ ...card, background: '#F0FFFE', textAlign: 'center' }}>
              <p style={{ color: '#00A896', fontWeight: 700, marginBottom: 12 }}>This is your listing</p>
              <Link to="/profile" style={{ display: 'block', padding: 12, borderRadius: 10, background: '#00A896', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>
                Manage in your profile
              </Link>
            </div>
          ) : !isAvailable ? (
            <div style={{ ...card, background: '#FFF8F8', color: '#E05555', fontWeight: 600, textAlign: 'center' }}>
              This item is no longer available.
            </div>
          ) : !isAuthenticated ? (
            <div style={card}>
              <p style={{ color: '#4A6572', marginBottom: 12, fontSize: 14 }}>Log in with your college account to message the seller.</p>
              <Link to="/login" state={{ from: location.pathname }}
                style={{ display: 'block', textAlign: 'center', padding: 12, borderRadius: 10, background: '#00A896', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>
                Log in to contact seller
              </Link>
            </div>
          ) : (
            <div style={card}>
              <h3 style={{ fontWeight: 800, color: '#0D2B35', marginBottom: 12, fontSize: 15 }}>Message the seller</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {SUGGESTIONS.map(text => (
                  <button key={text} onClick={() => setMessage(text)}
                    style={{ padding: '6px 10px', borderRadius: 16, border: '1px solid #D0ECE8', background: message === text ? '#E8FBF8' : '#fff', color: '#4A6572', fontSize: 12, cursor: 'pointer' }}>
                    {text.replace('Hi! ', '')}
                  </button>
                ))}
              </div>
              <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3} maxLength={2000}
                aria-label="Message to seller" placeholder="Write your message…"
                style={{ width: '100%', padding: 12, borderRadius: 10, border: '1.5px solid #D0ECE8', outline: 'none', fontSize: 14, color: '#0D2B35', background: '#F8FFFE', resize: 'vertical', fontFamily: 'inherit', marginBottom: 10 }} />
              <button onClick={sendMessage} disabled={sending || !message.trim()}
                style={{ width: '100%', padding: 12, borderRadius: 10, border: 'none', background: sending || !message.trim() ? '#B2EFE8' : '#00A896', color: '#fff', fontWeight: 700, fontSize: 15, cursor: sending || !message.trim() ? 'not-allowed' : 'pointer' }}>
                {sending ? 'Sending…' : 'Send message'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
