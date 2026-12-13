import { useState, useEffect, useRef } from 'react'
import { Navigate, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import useAuthStore from '../store/authStore'
import { errorMessage, formatPrice, listingType } from '../constants'

const PAGE_SIZE = 50
const thStyle = { padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#7A9BA8', borderBottom: '1px solid #E0F5F0', whiteSpace: 'nowrap' }
const tdStyle = { padding: '10px 14px', fontSize: 14, color: '#0D2B35', borderBottom: '1px solid #F0F8F6' }
const button = { padding: '7px 14px', borderRadius: 8, border: '1.5px solid #D0ECE8', background: '#fff', color: '#4A6572', fontWeight: 600, fontSize: 13, cursor: 'pointer' }
const deleteButton = { ...button, padding: '4px 12px', fontSize: 12, borderColor: '#FFD0D0', color: '#E05555' }

function tabStyle(active) {
  return { ...button, background: active ? '#00A896' : '#fff', borderColor: active ? '#00A896' : '#D0ECE8', color: active ? '#fff' : '#4A6572' }
}

export default function Admin() {
  const user = useAuthStore(state => state.user)
  const [tab, setTab] = useState('listings')
  const [stats, setStats] = useState(null)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const requestSequence = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => { setPage(1) }, [tab, debouncedSearch])

  useEffect(() => {
    if (!user?.is_admin) return
    const sequence = ++requestSequence.current
    setLoading(true)
    const params = { page, limit: PAGE_SIZE }
    if (debouncedSearch) params.search = debouncedSearch
    Promise.all([API.get('/admin/stats'), API.get(`/admin/${tab}`, { params })])
      .then(([s, list]) => {
        if (sequence !== requestSequence.current) return
        setStats(s.data)
        setRows(Array.isArray(list.data) ? list.data : [])
        setTotal(Number(list.headers['x-total-count'] || 0))
      })
      .catch(err => { if (sequence === requestSequence.current) toast.error(errorMessage(err, 'Failed to load admin data')) })
      .finally(() => { if (sequence === requestSequence.current) setLoading(false) })
  }, [user?.is_admin, tab, page, debouncedSearch, reloadKey])

  // The API enforces admin rights; this only decides what to show.
  if (user && user.is_admin === false) return <Navigate to="/" replace />

  const remove = async (kind, item) => {
    const label = kind === 'users' ? `user ${item.name} and all their listings and messages` : `listing "${item.title}"`
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return
    try {
      const res = await API.delete(`/admin/${kind}/${item.id}`)
      if (res.data?.image_cleanup === 'pending') toast.error(res.data.message)
      else toast.success(res.data?.message || 'Deleted')
      setReloadKey(k => k + 1)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete'))
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '28px 16px 48px' }}>
      <h1 style={{ fontSize: 26, fontWeight: 900, color: '#0D2B35', marginBottom: 18 }}>Admin</h1>

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, marginBottom: 24 }}>
          {[
            ['Users', stats.total_users],
            ['Available listings', stats.total_listings],
            ['For sale', stats.sell_listings],
            ['For rent', stats.rent_listings],
            ['To borrow', stats.borrow_listings],
            ['Swaps', stats.swap_listings],
          ].map(([label, value]) => (
            <div key={label} style={{ background: '#fff', borderRadius: 12, padding: 16, border: '1px solid #D0F5F0' }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#00A896' }}>{value}</div>
              <div style={{ fontSize: 12, color: '#7A9BA8' }}>{label}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => { setTab('listings'); setSearch('') }} style={tabStyle(tab === 'listings')}>Listings</button>
        <button onClick={() => { setTab('users'); setSearch('') }} style={tabStyle(tab === 'users')}>Users</button>
        <input type="search" placeholder={tab === 'users' ? 'Search name, email or enrollment no.' : 'Search titles'} aria-label={`Search ${tab}`}
          value={search} onChange={e => setSearch(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: 8, border: '1.5px solid #D0ECE8', outline: 'none', fontSize: 14, flex: '1 1 220px', maxWidth: 360 }} />
      </div>

      <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #D0F5F0', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          {loading ? (
            <p style={{ padding: 40, textAlign: 'center', color: '#7A9BA8' }}>Loading…</p>
          ) : rows.length === 0 ? (
            <p style={{ padding: 40, textAlign: 'center', color: '#7A9BA8' }}>Nothing found.</p>
          ) : tab === 'users' ? (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>{['ID', 'Name', 'Email', 'Enrollment no.', 'Department', 'Sem', 'Listings', 'Joined', ''].map(h => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map(u => (
                  <tr key={u.id}>
                    <td style={tdStyle}>#{u.id}</td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{u.name}{u.is_admin && <span style={{ color: '#00A896', fontSize: 11 }}> (admin)</span>}</td>
                    <td style={tdStyle}>{u.email}</td>
                    <td style={{ ...tdStyle, fontFamily: 'monospace' }}>{u.enrollment_no || '—'}</td>
                    <td style={{ ...tdStyle, fontSize: 12 }}>{u.department || '—'}</td>
                    <td style={tdStyle}>{u.semester || '—'}</td>
                    <td style={tdStyle}>{u.listings_count}</td>
                    <td style={{ ...tdStyle, fontSize: 12, whiteSpace: 'nowrap' }}>{u.created_at?.split('T')[0]}</td>
                    <td style={tdStyle}>{u.id !== user?.id && <button onClick={() => remove('users', u)} style={deleteButton}>Delete</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr>{['ID', 'Title', 'Category', 'Type', 'Price', 'Status', 'Seller', 'Posted', ''].map(h => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map(l => (
                  <tr key={l.id}>
                    <td style={tdStyle}>#{l.id}</td>
                    <td style={{ ...tdStyle, fontWeight: 600, maxWidth: 260 }}><Link to={`/listings/${l.id}`} style={{ color: '#0D2B35' }}>{l.title}</Link></td>
                    <td style={tdStyle}>{l.category}</td>
                    <td style={tdStyle}>{listingType(l.listing_type).label}</td>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{formatPrice(l.price)}</td>
                    <td style={tdStyle}>{l.availability_status}</td>
                    <td style={tdStyle}>#{l.seller_id}</td>
                    <td style={{ ...tdStyle, fontSize: 12, whiteSpace: 'nowrap' }}>{l.created_at?.split('T')[0]}</td>
                    <td style={tdStyle}><button onClick={() => remove('listings', l)} style={deleteButton}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div style={{ padding: '10px 14px', borderTop: '1px solid #E0F5F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13, color: '#7A9BA8' }}>
          <span>{total} {tab}</span>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} style={button}>Previous</button>
            Page {page} of {totalPages}
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} style={button}>Next</button>
          </span>
        </div>
      </div>
    </div>
  )
}
