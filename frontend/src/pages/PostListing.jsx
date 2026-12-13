import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import { CATEGORIES, CONDITION_LABELS, LISTING_TYPES, errorMessage } from '../constants'

const MAX_IMAGE_MB = 10
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const inputStyle = {
  width: '100%', padding: '12px 14px', borderRadius: 10, border: '1.5px solid #D0ECE8', outline: 'none',
  fontSize: 15, color: '#0D2B35', background: '#F8FFFE', fontFamily: 'inherit',
}
const labelStyle = { fontSize: 13, fontWeight: 600, color: '#4A6572', display: 'block', marginBottom: 6 }

function choiceStyle(active) {
  return {
    padding: '9px 16px', borderRadius: 10, border: active ? '1.5px solid #00A896' : '1.5px solid #D0ECE8',
    background: active ? '#00A896' : '#fff', color: active ? '#fff' : '#4A6572',
    fontWeight: 600, fontSize: 14, cursor: 'pointer',
  }
}

export default function PostListing() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ title: '', description: '', category: '', listing_type: 'sell', price: '', condition: 3 })
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const previewRef = useRef(null)

  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current) }, [])

  const update = (key, value) => setForm(f => ({ ...f, [key]: value }))

  const handleImage = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) { toast.error('Use a JPEG, PNG or WebP photo'); return }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) { toast.error(`Photo must be under ${MAX_IMAGE_MB} MB`); return }
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = URL.createObjectURL(file)
    setImage(file)
    setPreview(previewRef.current)
  }

  const removeImage = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = null
    setImage(null)
    setPreview(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) { toast.error('Enter a title'); return }
    if (!form.category) { toast.error('Choose a category'); return }
    if (!(Number(form.price) > 0)) { toast.error('Enter a price greater than 0'); return }

    setSubmitting(true)
    try {
      const data = new FormData()
      Object.entries(form).forEach(([key, value]) => data.append(key, typeof value === 'string' ? value.trim() : value))
      if (image) data.append('image', image)
      const res = await API.post('/listings/', data, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Listing posted!')
      navigate(`/listings/${res.data.id}`)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to post the listing'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '32px 16px 48px' }}>
      <h1 style={{ fontSize: 28, fontWeight: 900, color: '#0D2B35', marginBottom: 6 }}>Sell an item</h1>
      <p style={{ color: '#7A9BA8', marginBottom: 24 }}>Students at your college will see your listing.</p>

      <form onSubmit={handleSubmit} style={{ background: '#fff', borderRadius: 18, padding: 'clamp(20px, 5vw, 32px)', border: '1px solid #D0F5F0', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <label htmlFor="title" style={labelStyle}>Title *</label>
          <input id="title" style={inputStyle} placeholder="e.g. Casio fx-991EX calculator" maxLength={120}
            value={form.title} onChange={e => update('title', e.target.value)} />
        </div>

        <div>
          <label htmlFor="category" style={labelStyle}>Category *</label>
          <select id="category" style={{ ...inputStyle, cursor: 'pointer' }} value={form.category} onChange={e => update('category', e.target.value)}>
            <option value="">Choose a category</option>
            {CATEGORIES.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </div>

        <div>
          <span style={labelStyle}>Listing type *</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {Object.entries(LISTING_TYPES).map(([id, t]) => (
              <button type="button" key={id} onClick={() => update('listing_type', id)} style={choiceStyle(form.listing_type === id)}>{t.label}</button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="price" style={labelStyle}>
            Price (₹) *{LISTING_TYPES[form.listing_type].unit && <span style={{ fontWeight: 400 }}> per {LISTING_TYPES[form.listing_type].unit.slice(1)}</span>}
          </label>
          <input id="price" type="number" min="1" step="any" inputMode="decimal" style={inputStyle} placeholder="e.g. 500"
            value={form.price} onChange={e => update('price', e.target.value)} />
        </div>

        <div>
          <span style={labelStyle}>Condition *</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[1, 2, 3, 4, 5].map(n => (
              <button type="button" key={n} onClick={() => update('condition', n)} style={choiceStyle(form.condition === n)}>{CONDITION_LABELS[n]}</button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="description" style={labelStyle}>Description</label>
          <textarea id="description" style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }} maxLength={2000}
            placeholder="Edition, age, any defects, what is included…"
            value={form.description} onChange={e => update('description', e.target.value)} />
        </div>

        <div>
          <span style={labelStyle}>Photo</span>
          {preview ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <img src={preview} alt="Selected item" style={{ width: 120, height: 120, objectFit: 'contain', borderRadius: 10, border: '1px solid #D0ECE8', background: '#F8FFFE' }} />
              <button type="button" onClick={removeImage} style={{ ...choiceStyle(false), color: '#E05555' }}>Remove photo</button>
            </div>
          ) : (
            <label style={{ display: 'block', border: '2px dashed #B2EFE8', borderRadius: 12, padding: 24, textAlign: 'center', cursor: 'pointer', background: '#F8FFFE' }}>
              <span style={{ color: '#00A896', fontWeight: 600 }}>Choose a photo</span>
              <span style={{ display: 'block', color: '#7A9BA8', fontSize: 13, marginTop: 4 }}>JPEG, PNG or WebP, up to {MAX_IMAGE_MB} MB</span>
              <input type="file" accept={IMAGE_TYPES.join(',')} onChange={handleImage} style={{ display: 'none' }} />
            </label>
          )}
        </div>

        <button type="submit" disabled={submitting}
          style={{ padding: 14, borderRadius: 10, border: 'none', background: submitting ? '#B2EFE8' : '#00A896', color: '#fff', fontWeight: 700, fontSize: 16, cursor: submitting ? 'not-allowed' : 'pointer' }}>
          {submitting ? 'Posting…' : 'Post listing'}
        </button>
      </form>
    </div>
  )
}
