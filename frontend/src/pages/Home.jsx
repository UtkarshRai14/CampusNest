import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import API from '../api/axios'
import { CATEGORIES } from '../constants'
import ListingCard from '../components/ListingCard'

const STEPS = [
  { icon: '📸', title: 'Post your item', text: 'Add a title, price and photo. It takes a minute.' },
  { icon: '💬', title: 'Chat with buyers', text: 'Students message you about the listing right here.' },
  { icon: '🤝', title: 'Meet on campus', text: 'Agree on a time and place, then mark it as sold.' },
]

const sectionStyle = { maxWidth: 1200, margin: '0 auto', padding: '48px 20px' }
const primaryButton = { textDecoration: 'none', padding: '13px 28px', borderRadius: 10, background: '#00A896', color: '#fff', fontWeight: 700, fontSize: 15, textAlign: 'center' }
const secondaryButton = { textDecoration: 'none', padding: '13px 28px', borderRadius: 10, border: '1.5px solid #00A896', color: '#00A896', background: '#fff', fontWeight: 700, fontSize: 15, textAlign: 'center' }

export default function Home() {
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    API.get('/listings/', { params: { limit: 8, sort: 'newest' } })
      .then(r => setListings(Array.isArray(r.data) ? r.data : []))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div>
      <section style={{ background: 'linear-gradient(160deg, #FFFFFF 0%, #E8FDFB 60%, #D0F8F3 100%)', borderBottom: '1px solid #D0F5F0' }}>
        <div style={{ ...sectionStyle, padding: '64px 20px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 'clamp(32px, 5vw, 52px)', fontWeight: 900, color: '#0D2B35', lineHeight: 1.15, marginBottom: 16 }}>
            Buy and sell on campus
          </h1>
          <p style={{ fontSize: 18, color: '#4A6572', lineHeight: 1.6, maxWidth: 560, margin: '0 auto 32px' }}>
            Books, calculators, laptops and hostel essentials from students at your college.
          </p>
          <div className="hero-buttons" style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/listings" style={primaryButton}>Browse listings</Link>
            <Link to="/post" style={secondaryButton}>Sell an item</Link>
          </div>
        </div>
      </section>

      <section style={{ ...sectionStyle, paddingBottom: 0 }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0D2B35', marginBottom: 16 }}>Categories</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {CATEGORIES.map(c => (
            <Link key={c.name} to={`/listings?category=${encodeURIComponent(c.name)}`}
              style={{ padding: '8px 16px', borderRadius: 50, background: '#fff', border: '1px solid #D0ECE8', color: '#4A6572', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>
              {c.icon} {c.name}
            </Link>
          ))}
        </div>
      </section>

      <section style={sectionStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0D2B35' }}>Latest listings</h2>
          <Link to="/listings" style={{ color: '#00A896', fontWeight: 700, textDecoration: 'none' }}>View all →</Link>
        </div>

        {loading ? (
          <p style={{ color: '#7A9BA8', textAlign: 'center', padding: 48 }}>Loading listings…</p>
        ) : error ? (
          <p style={{ color: '#7A9BA8', textAlign: 'center', padding: 48, background: '#fff', borderRadius: 16, border: '1px dashed #F5B5B5' }}>
            Unable to load listings. Please refresh the page.
          </p>
        ) : listings.length === 0 ? (
          <p style={{ color: '#7A9BA8', textAlign: 'center', padding: 48, background: '#fff', borderRadius: 16, border: '1px dashed #B2EFE8' }}>
            No listings yet. <Link to="/post" style={{ color: '#00A896', fontWeight: 700 }}>Be the first to sell something!</Link>
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 18 }}>
            {listings.map(item => <ListingCard key={item.id} item={item} />)}
          </div>
        )}
      </section>

      <section style={{ ...sectionStyle, paddingTop: 0 }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0D2B35', marginBottom: 16 }}>How it works</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          {STEPS.map(step => (
            <div key={step.title} style={{ background: '#fff', borderRadius: 16, padding: 24, border: '1px solid #E0F5F0' }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>{step.icon}</div>
              <h3 style={{ fontWeight: 800, color: '#0D2B35', fontSize: 16, marginBottom: 6 }}>{step.title}</h3>
              <p style={{ color: '#6A8A96', fontSize: 14, lineHeight: 1.6 }}>{step.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
