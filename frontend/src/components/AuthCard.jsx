// Shared layout and styles for the login, registration, verification and reset pages.
export const authInput = {
  width: '100%', padding: '12px 14px', borderRadius: 10, border: '1.5px solid #D0ECE8', outline: 'none',
  fontSize: 15, color: '#0D2B35', background: '#F8FFFE', fontFamily: 'inherit',
}

export const authLabel = { fontSize: 13, fontWeight: 600, color: '#4A6572', display: 'block', marginBottom: 6 }

export function primaryAuthButton(disabled) {
  return {
    width: '100%', padding: 13, borderRadius: 10, border: 'none', background: disabled ? '#B2EFE8' : '#00A896',
    color: '#fff', fontWeight: 700, fontSize: 15, cursor: disabled ? 'not-allowed' : 'pointer',
  }
}

export function AuthCard({ title, subtitle, children }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: 'clamp(16px, 5vw, 48px) 16px', background: 'linear-gradient(160deg, #FFFFFF 0%, #E8FDFB 60%, #D0F8F3 100%)', minHeight: '70vh' }}>
      <div style={{ background: '#fff', borderRadius: 20, padding: 'clamp(22px, 5vw, 40px)', border: '1px solid #D0F5F0', boxShadow: '0 8px 30px rgba(0,168,150,0.08)', width: '100%', maxWidth: 440, alignSelf: 'flex-start' }}>
        <h1 style={{ fontSize: 24, fontWeight: 900, color: '#0D2B35', marginBottom: 6, textAlign: 'center' }}>{title}</h1>
        {subtitle && <p style={{ color: '#7A9BA8', fontSize: 14, marginBottom: 24, textAlign: 'center', lineHeight: 1.5 }}>{subtitle}</p>}
        {children}
      </div>
    </div>
  )
}
