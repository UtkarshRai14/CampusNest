import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import useAuthStore from '../store/authStore'
import { CONDITION_LABELS, categoryIcon, errorMessage, formatPrice, formatStatus, listingType } from '../constants'

// The status a listing moves to once the deal is done, by listing type.
const DONE_STATUS = { sell: 'sold', rent: 'rented', borrow: 'borrowed', swap: 'completed' }
// Sold and completed are final; rented and borrowed items can become available again.
const FINAL_STATUSES = ['sold', 'completed']

const card = { background: '#fff', borderRadius: 16, padding: 22, border: '1px solid #D0F5F0' }
const inputStyle = {
  width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #D0ECE8', outline: 'none',
  fontSize: 14, color: '#0D2B35', background: '#F8FFFE', fontFamily: 'inherit',
}
const smallButton = { padding: '7px 14px', borderRadius: 8, border: '1.5px solid #D0ECE8', background: '#fff', color: '#00A896', fontWeight: 600, fontSize: 13, cursor: 'pointer', textDecoration: 'none' }
const labelStyle = { fontSize: 12, fontWeight: 600, color: '#4A6572', display: 'block', marginBottom: 4 }

function EditListingForm({ item, onSaved, onCancel }) {
  const [form, setForm] = useState({ title: item.title, description: item.description || '', price: String(item.price), condition: item.condition })
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const title = form.title.trim()
    const description = form.description.trim()
    const price = Number(form.price)
    if (!title) { toast.error('Title is required'); return }
    if (!(price > 0)) { toast.error('Enter a price greater than 0'); return }

    // Only changed fields are sent.
    const changes = {}
    if (title !== item.title) changes.title = title
    if (description !== (item.description || '')) changes.description = description
    if (price !== item.price) changes.price = price
    if (form.condition !== item.condition) changes.condition = form.condition
    if (Object.keys(changes).length === 0) { onCancel(); return }

    setSaving(true)
    try {
      const res = await API.put(`/listings/${item.id}`, changes)
      toast.success('Listing updated')
      onSaved(res.data)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update listing'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <label style={labelStyle} htmlFor={`title-${item.id}`}>Title</label>
        <input id={`title-${item.id}`} style={inputStyle} maxLength={120} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
      </div>
      <div>
        <label style={labelStyle} htmlFor={`description-${item.id}`}>Description</label>
        <textarea id={`description-${item.id}`} style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }} maxLength={2000} value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 140px' }}>
          <label style={labelStyle} htmlFor={`price-${item.id}`}>Price (₹)</label>
          <input id={`price-${item.id}`} type="number" min="1" step="any" style={inputStyle} value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label style={labelStyle} htmlFor={`condition-${item.id}`}>Condition</label>
          <select id={`condition-${item.id}`} style={inputStyle} value={form.condition} onChange={e => setForm(f => ({ ...f, condition: Number(e.target.value) }))}>
            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{CONDITION_LABELS[n]}</option>)}
          </select>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={onCancel} disabled={saving} style={{ ...smallButton, color: '#4A6572' }}>Cancel</button>
        <button onClick={save} disabled={saving} style={{ ...smallButton, background: '#00A896', borderColor: '#00A896', color: '#fff' }}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </div>
  )
}

export default function Profile() {
  const { user, logout, updateUser } = useAuthStore()
  const navigate = useNavigate()
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [whatsapp, setWhatsapp] = useState(user?.whatsapp || '')
  const [shareEmail, setShareEmail] = useState(Boolean(user?.share_email))
  const [shareWhatsapp, setShareWhatsapp] = useState(Boolean(user?.share_whatsapp))
  const [savingContact, setSavingContact] = useState(false)

  const loadListings = () => {
    setLoading(true)
    setLoadError(false)
    API.get('/listings/my-listings')
      .then(r => setListings(Array.isArray(r.data) ? r.data : []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  useEffect(loadListings, [])

  // The saved settings can arrive after the page opens (the app refreshes the user on load).
  useEffect(() => {
    setWhatsapp(user?.whatsapp || '')
    setShareEmail(Boolean(user?.share_email))
    setShareWhatsapp(Boolean(user?.share_whatsapp))
  }, [user?.whatsapp, user?.share_email, user?.share_whatsapp])

  const saveContact = async () => {
    const value = whatsapp.trim()
    if (shareWhatsapp && !value) { toast.error('Add a WhatsApp number before sharing it'); return }
    setSavingContact(true)
    try {
      const res = await API.put('/users/me', { whatsapp: value, share_email: shareEmail, share_whatsapp: shareWhatsapp })
      updateUser(res.data.user)
      toast.success('Contact settings saved')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save'))
    } finally {
      setSavingContact(false)
    }
  }

  const replaceListing = (updated) => setListings(prev => prev.map(l => (l.id === updated.id ? updated : l)))

  const updateStatus = async (item, status) => {
    if (FINAL_STATUSES.includes(status) && !window.confirm(`Mark "${item.title}" as ${status}? Buyers will no longer see it.`)) return
    try {
      const res = await API.put(`/listings/${item.id}/availability`, { availability_status: status })
      replaceListing(res.data)
      toast.success('Status updated')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update status'))
    }
  }

  const deleteListing = async (item) => {
    if (!window.confirm(`Delete "${item.title}"?`)) return
    try {
      await API.delete(`/listings/${item.id}`)
      setListings(prev => prev.filter(l => l.id !== item.id))
      toast.success('Listing deleted')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete'))
    }
  }

  const handleLogout = () => { logout(); navigate('/') }

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '28px 16px 48px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ width: 72, height: 72, borderRadius: '50%', flexShrink: 0, background: '#00A896', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 900, fontSize: 30 }}>
          {user?.name?.[0]?.toUpperCase() || '?'}
        </div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: '#0D2B35', marginBottom: 4 }}>{user?.name}</h1>
          <p style={{ color: '#7A9BA8', fontSize: 14, wordBreak: 'break-all' }}>{user?.email}</p>
          <p style={{ color: '#7A9BA8', fontSize: 14 }}>{[user?.school, user?.department, user?.semester && `Semester ${user.semester}`].filter(Boolean).join(' · ')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/post" style={{ ...smallButton, background: '#00A896', borderColor: '#00A896', color: '#fff', padding: '10px 18px' }}>+ Sell an item</Link>
          <button onClick={handleLogout} style={{ ...smallButton, color: '#E05555', borderColor: '#FFD0D0', padding: '10px 18px' }}>Log out</button>
        </div>
      </div>

      <div style={card}>
        <h2 style={{ fontSize: 17, fontWeight: 800, color: '#0D2B35', marginBottom: 4 }}>Contact settings</h2>
        <p style={{ fontSize: 13, color: '#7A9BA8', marginBottom: 14 }}>Buyers can always message you here. Choose whether logged-in students can also see your email or WhatsApp on your listings.</p>
        <label htmlFor="whatsapp" style={labelStyle}>WhatsApp number</label>
        <input id="whatsapp" type="tel" placeholder="e.g. 9876543210" value={whatsapp} onChange={e => setWhatsapp(e.target.value)}
          style={{ ...inputStyle, maxWidth: 320, marginBottom: 12 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#4A6572', fontSize: 14 }}>
            <input type="checkbox" checked={shareEmail} onChange={e => setShareEmail(e.target.checked)} />
            Share my email on my listings and in first replies
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#4A6572', fontSize: 14 }}>
            <input type="checkbox" checked={shareWhatsapp} onChange={e => setShareWhatsapp(e.target.checked)} />
            Share my WhatsApp on my listings and in first replies
          </label>
        </div>
        <button onClick={saveContact} disabled={savingContact}
          style={{ ...smallButton, background: '#00A896', borderColor: '#00A896', color: '#fff', padding: '10px 18px', cursor: savingContact ? 'not-allowed' : 'pointer' }}>
          {savingContact ? 'Saving…' : 'Save contact settings'}
        </button>
      </div>

      <div>
        <h2 style={{ fontSize: 19, fontWeight: 800, color: '#0D2B35', marginBottom: 12 }}>My listings{!loading && !loadError ? ` (${listings.length})` : ''}</h2>
        {loading ? (
          <p style={{ color: '#7A9BA8', textAlign: 'center', padding: 40 }}>Loading…</p>
        ) : loadError ? (
          <div style={{ ...card, textAlign: 'center' }}>
            <p style={{ color: '#0D2B35', marginBottom: 12 }}>Unable to load your listings.</p>
            <button onClick={loadListings} style={smallButton}>Try again</button>
          </div>
        ) : listings.length === 0 ? (
          <div style={{ ...card, textAlign: 'center' }}>
            <p style={{ color: '#7A9BA8', marginBottom: 12 }}>You have not listed anything yet.</p>
            <Link to="/post" style={{ ...smallButton, background: '#00A896', borderColor: '#00A896', color: '#fff' }}>Post your first listing</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {listings.map(item => {
              const type = listingType(item.listing_type)
              const status = item.availability_status || 'available'
              const doneStatus = DONE_STATUS[item.listing_type] || 'sold'
              const isAvailable = status === 'available'
              return (
                <div key={item.id} style={{ ...card, padding: 16, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', borderColor: editingId === item.id ? '#00A896' : '#D0F5F0' }}>
                  {editingId === item.id ? (
                    <EditListingForm item={item} onCancel={() => setEditingId(null)} onSaved={(updated) => { replaceListing(updated); setEditingId(null) }} />
                  ) : (
                    <>
                      {item.image_url
                        ? <img src={item.image_url} alt={item.title} style={{ width: 60, height: 60, borderRadius: 10, objectFit: 'contain', background: '#F8FFFE', border: '1px solid #E0F5F0', flexShrink: 0 }} />
                        : <div style={{ width: 60, height: 60, borderRadius: 10, background: '#E8FBF8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, flexShrink: 0 }}>{categoryIcon(item.category)}</div>}
                      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                        <Link to={`/listings/${item.id}`} style={{ fontWeight: 700, color: '#0D2B35', textDecoration: 'none' }}>{item.title}</Link>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 4, fontSize: 12, color: '#7A9BA8' }}>
                          <span style={{ padding: '2px 8px', borderRadius: 20, background: type.bg, color: type.color, fontWeight: 700 }}>{type.label}</span>
                          <span style={{ padding: '2px 8px', borderRadius: 20, background: isAvailable ? '#E8FBF8' : '#FFF0F0', color: isAvailable ? '#00A896' : '#E05555', fontWeight: 700 }}>{formatStatus(status)}</span>
                          <span style={{ fontWeight: 800, color: '#00A896', fontSize: 14 }}>{formatPrice(item.price)}</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {isAvailable ? (
                          <button onClick={() => updateStatus(item, doneStatus)} style={smallButton}>Mark as {doneStatus}</button>
                        ) : !FINAL_STATUSES.includes(status) && (
                          <button onClick={() => updateStatus(item, 'available')} style={smallButton}>Mark as available</button>
                        )}
                        <button onClick={() => setEditingId(item.id)} style={smallButton}>Edit</button>
                        <button onClick={() => deleteListing(item)} style={{ ...smallButton, color: '#E05555', borderColor: '#FFD0D0' }}>Delete</button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
