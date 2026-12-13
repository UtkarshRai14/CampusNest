import { Link } from 'react-router-dom'

const LINKS = [
  ['/', 'Home'],
  ['/listings', 'Browse'],
  ['/post', 'Sell an item'],
]

export default function Footer() {
  return (
    <footer style={{ background: '#0D2B35', padding: '32px 20px', textAlign: 'center' }}>
      <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginBottom: 6 }}>CampusNest</div>
      <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13 }}>Buy and sell with students on your campus</p>
      <nav style={{ display: 'flex', gap: 20, justifyContent: 'center', marginTop: 14, flexWrap: 'wrap' }}>
        {LINKS.map(([to, label]) => (
          <Link key={to} to={to} style={{ color: 'rgba(255,255,255,0.6)', textDecoration: 'none', fontSize: 13 }}>{label}</Link>
        ))}
      </nav>
    </footer>
  )
}
