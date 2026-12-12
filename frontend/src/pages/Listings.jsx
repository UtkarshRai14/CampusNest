import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import API from '../api/axios'
import { CATEGORIES, CONDITION_LABELS, LISTING_TYPES } from '../constants'
import ListingCard from '../components/ListingCard'
import useIsMobile from '../hooks/useIsMobile'

const PAGE_SIZE = 24

const inputStyle = {
  padding: '10px 12px', borderRadius: 10, border: '1.5px solid #D0ECE8', outline: 'none',
  fontSize: 14, color: '#0D2B35', background: '#F8FFFE', width: '100%',
}
const sectionLabel = { fontSize: 11, fontWeight: 700, color: '#7A9BA8', letterSpacing: 1, marginBottom: 8 }

function pillStyle(active) {
  return {
    padding: '6px 14px', borderRadius: 20, border: active ? '1px solid #00A896' : '1px solid #D0ECE8',
    background: active ? '#00A896' : '#fff', color: active ? '#fff' : '#4A6572',
    fontWeight: 600, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap',
  }
}

export default function Listings() {
  const isMobile = useIsMobile()
  const [searchParams, setSearchParams] = useSearchParams()
  const category = searchParams.get('category') || ''
  const [listings, setListings] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [type, setType] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [minCondition, setMinCondition] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const searchTimer = useRef(null)

  const setCategory = (name) => {
    const next = new URLSearchParams(searchParams)
    if (name) next.set('category', name)
    else next.delete('category')
    setSearchParams(next, { replace: true })
  }

  const handleSearchInput = (value) => {
    setSearchInput(value)
    clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => setSearch(value.trim()), 400)
  }
  useEffect(() => () => clearTimeout(searchTimer.current), [])

  // Any filter change starts again from the first page.
  useEffect(() => { setPage(1) }, [category, type, minPrice, maxPrice, minCondition, search, sort])

  useEffect(() => {
    let ignore = false
    setLoading(true)
    setError(false)
    const params = { sort, limit: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }
    if (category) params.category = category
    if (type) params.listing_type = type
    if (minPrice !== '') params.min_price = minPrice
    if (maxPrice !== '') params.max_price = maxPrice
    if (minCondition) params.min_condition = minCondition
    if (search) params.search = search

    API.get('/listings/', { params })
      .then(r => {
        if (ignore) return
        setListings(Array.isArray(r.data) ? r.data : [])
        setTotal(Number(r.headers['x-total-count'] || 0))
      })
      .catch(() => { if (!ignore) { setListings([]); setTotal(0); setError(true) } })
      .finally(() => { if (!ignore) setLoading(false) })
    // A newer request supersedes this one, so a slow older response cannot overwrite it.
    return () => { ignore = true }
  }, [category, type, minPrice, maxPrice, minCondition, search, sort, page, reloadKey])

  const clearFilters = () => {
    setCategory('')
    setType('')
    setMinPrice('')
    setMaxPrice('')
    setMinCondition(0)
    setSearchInput('')
    setSearch('')
  }

  const activeFilterCount = [category, type, minPrice, maxPrice, minCondition, search].filter(Boolean).length
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filtersVisible = !isMobile || showFilters

  return (
    <div style={{ maxWidth: 1300, margin: '0 auto', padding: '20px 16px 48px' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <input value={searchInput} onChange={e => handleSearchInput(e.target.value)} type="search"
          placeholder="Search books, calculators, laptops…" aria-label="Search listings"
          style={{ ...inputStyle, flex: '1 1 240px', width: 'auto', background: '#fff' }} />
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort listings"
          style={{ ...inputStyle, width: 'auto', background: '#fff', cursor: 'pointer' }}>
          <option value="newest">Newest first</option>
          <option value="price_low">Price: low to high</option>
          <option value="price_high">Price: high to low</option>
          <option value="condition">Best condition</option>
        </select>
        {isMobile && (
          <button onClick={() => setShowFilters(s => !s)} aria-expanded={showFilters}
            style={{ ...pillStyle(showFilters), padding: '10px 14px' }}>
            Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6, marginBottom: 18 }}>
        <button onClick={() => setCategory('')} style={pillStyle(!category)}>All</button>
        {CATEGORIES.map(c => (
          <button key={c.name} onClick={() => setCategory(c.name)} style={pillStyle(category === c.name)}>
            {c.icon} {c.name}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexDirection: isMobile ? 'column' : 'row' }}>
        {filtersVisible && (
          <aside style={{ width: isMobile ? '100%' : 230, flexShrink: 0, background: '#fff', borderRadius: 16, padding: 20, border: '1px solid #D0F5F0' }}>
            <div style={{ marginBottom: 20 }}>
              <p style={sectionLabel}>TYPE</p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button onClick={() => setType('')} style={pillStyle(!type)}>Any</button>
                {Object.entries(LISTING_TYPES).map(([id, t]) => (
                  <button key={id} onClick={() => setType(id)} style={pillStyle(type === id)}>{t.label}</button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <p style={sectionLabel}>PRICE (₹)</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" min="0" placeholder="Min" aria-label="Minimum price" value={minPrice} onChange={e => setMinPrice(e.target.value)} style={inputStyle} />
                <input type="number" min="0" placeholder="Max" aria-label="Maximum price" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} style={inputStyle} />
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <p style={sectionLabel}>CONDITION</p>
              <select value={minCondition} onChange={e => setMinCondition(Number(e.target.value))} aria-label="Minimum condition"
                style={{ ...inputStyle, cursor: 'pointer' }}>
                <option value={0}>Any condition</option>
                {[2, 3, 4, 5].map(n => <option key={n} value={n}>{CONDITION_LABELS[n]} or better</option>)}
              </select>
            </div>

            <button onClick={clearFilters} disabled={!activeFilterCount}
              style={{ width: '100%', padding: 10, borderRadius: 10, border: '1.5px solid #D0ECE8', background: '#fff', color: '#4A6572', fontWeight: 600, fontSize: 13, cursor: activeFilterCount ? 'pointer' : 'default', opacity: activeFilterCount ? 1 : 0.6 }}>
              Clear filters
            </button>
          </aside>
        )}

        <div style={{ flex: 1, minWidth: 0, width: '100%' }}>
          <p style={{ color: '#7A9BA8', fontSize: 13, marginBottom: 12 }}>
            {loading ? 'Loading…' : error ? '' : `${total} listing${total === 1 ? '' : 's'}`}
          </p>

          {loading ? (
            <p style={{ color: '#7A9BA8', textAlign: 'center', padding: 60 }}>Loading listings…</p>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', background: '#fff', borderRadius: 16, border: '1px dashed #F5B5B5' }}>
              <p style={{ color: '#0D2B35', fontWeight: 700, marginBottom: 14 }}>Unable to load listings.</p>
              <button onClick={() => setReloadKey(k => k + 1)} style={{ padding: '10px 22px', borderRadius: 10, border: 'none', background: '#00A896', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Try again</button>
            </div>
          ) : listings.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', background: '#fff', borderRadius: 16, border: '1px dashed #B2EFE8' }}>
              <p style={{ color: '#0D2B35', fontWeight: 700, marginBottom: 6 }}>No listings found.</p>
              <p style={{ color: '#7A9BA8', marginBottom: 18 }}>Try different filters, or post the first one.</p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                {activeFilterCount > 0 && <button onClick={clearFilters} style={{ padding: '10px 20px', borderRadius: 10, border: '1.5px solid #00A896', color: '#00A896', background: '#fff', fontWeight: 600, cursor: 'pointer' }}>Clear filters</button>}
                <Link to="/post" style={{ padding: '10px 20px', borderRadius: 10, background: '#00A896', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Sell an item</Link>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 16 }}>
                {listings.map(item => <ListingCard key={item.id} item={item} />)}
              </div>
              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 28 }}>
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
                    style={{ ...pillStyle(false), opacity: page <= 1 ? 0.5 : 1, cursor: page <= 1 ? 'default' : 'pointer' }}>Previous</button>
                  <span style={{ color: '#7A9BA8', fontSize: 13 }}>Page {page} of {totalPages}</span>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}
                    style={{ ...pillStyle(false), opacity: page >= totalPages ? 0.5 : 1, cursor: page >= totalPages ? 'default' : 'pointer' }}>Next</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
