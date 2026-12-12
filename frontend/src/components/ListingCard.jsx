import { useState } from 'react'
import { Link } from 'react-router-dom'
import { categoryIcon, formatPrice, listingType, CONDITION_LABELS } from '../constants'

export default function ListingCard({ item }) {
  const [imgError, setImgError] = useState(false)
  const type = listingType(item.listing_type)

  return (
    <Link to={`/listings/${item.id}`} className="listing-card" style={{ textDecoration: 'none', display: 'block', background: '#fff', borderRadius: 16, overflow: 'hidden', border: '1px solid #E0F5F0', height: '100%' }}>
      <div style={{ height: 180, background: '#F8FFFE', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        {item.image_url && !imgError ? (
          <img src={item.image_url} alt={item.title} loading="lazy" onError={() => setImgError(true)}
            style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 10 }} />
        ) : (
          <span style={{ fontSize: 48, opacity: 0.4 }}>{categoryIcon(item.category)}</span>
        )}
        <span style={{ position: 'absolute', top: 10, left: 10, background: type.bg, color: type.color, borderRadius: 20, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>
          {type.label.toUpperCase()}
        </span>
      </div>
      <div style={{ padding: '14px 16px 16px' }}>
        <h3 style={{ fontWeight: 700, color: '#0D2B35', fontSize: 15, lineHeight: 1.35, marginBottom: 8, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {item.title}
        </h3>
        <div style={{ fontSize: 19, fontWeight: 800, color: '#00A896' }}>
          {formatPrice(item.price)}
          {type.unit && <span style={{ fontSize: 12, color: '#7A9BA8', fontWeight: 600 }}>{type.unit}</span>}
        </div>
        <div style={{ fontSize: 12, color: '#7A9BA8', marginTop: 6 }}>
          {item.category} · {CONDITION_LABELS[item.condition] || 'Used'}
          {item.seller_name && <> · {item.seller_name}</>}
        </div>
      </div>
    </Link>
  )
}
