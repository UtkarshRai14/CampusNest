// Keep in sync with CATEGORIES in backend/src/config/constants.js.
export const CATEGORIES = [
  { name: 'Books', icon: '📚' },
  { name: 'Laptop', icon: '💻' },
  { name: 'Calculator', icon: '🔢' },
  { name: 'Drawing Instruments', icon: '📐' },
  { name: 'Stationery', icon: '✏️' },
  { name: 'Fan', icon: '🌀' },
  { name: 'Cooler', icon: '❄️' },
  { name: 'Hostel Items', icon: '🏠' },
  { name: 'Electronics', icon: '⚡' },
  { name: 'Other', icon: '📦' },
]

export const categoryIcon = (name) => CATEGORIES.find(c => c.name === name)?.icon || '📦'

// Indexed by condition (1-5).
export const CONDITION_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very Good', 'Like New']

export const LISTING_TYPES = {
  sell:   { label: 'Sell',   bg: '#E8FBF8', color: '#00A896' },
  rent:   { label: 'Rent',   bg: '#EBF5FF', color: '#0080CC', unit: '/month' },
  borrow: { label: 'Borrow', bg: '#FFF8E8', color: '#CC8800', unit: '/day' },
  swap:   { label: 'Swap',   bg: '#F5EEFF', color: '#7B2FBE' },
}

export const listingType = (type) => LISTING_TYPES[type] || LISTING_TYPES.sell

export function formatPrice(price) {
  const amount = Number(price)
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : '₹—'
}

export function formatStatus(status) {
  const value = status || 'available'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

// The server's error message when there is one, otherwise the given fallback.
export function errorMessage(err, fallback) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (err?.message === 'Network Error') return 'Could not reach the server. Please try again in a minute.'
  return fallback
}
