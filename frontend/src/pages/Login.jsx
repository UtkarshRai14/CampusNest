import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import useAuthStore from '../store/authStore'
import { errorMessage } from '../constants'
import { AuthCard, authInput, authLabel, primaryAuthButton } from '../components/AuthCard'

// Only same-site paths are followed after login.
function safeRedirect(from) {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && from !== '/login' ? from : '/'
}

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [needsVerification, setNeedsVerification] = useState(false)
  const login = useAuthStore(state => state.login)
  const navigate = useNavigate()
  const location = useLocation()

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.email.trim()) { toast.error('Enter your email'); return }
    if (!form.password) { toast.error('Enter your password'); return }
    setLoading(true)
    setNeedsVerification(false)
    try {
      const res = await API.post('/users/login', { email: form.email.trim().toLowerCase(), password: form.password })
      login(res.data.user, res.data.access_token)
      toast.success(`Welcome back, ${res.data.user.name}!`)
      navigate(safeRedirect(location.state?.from), { replace: true })
    } catch (err) {
      if (err.response?.status === 403) setNeedsVerification(true)
      toast.error(errorMessage(err, 'Login failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to your CampusNest account">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label htmlFor="email" style={authLabel}>College email</label>
          <input id="email" type="email" autoComplete="email" placeholder="yourname@iiitsonepat.ac.in" style={authInput}
            value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
        </div>
        <div>
          <label htmlFor="password" style={authLabel}>Password</label>
          <div style={{ position: 'relative' }}>
            <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" style={{ ...authInput, paddingRight: 64 }}
              value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
            <button type="button" onClick={() => setShowPassword(s => !s)}
              style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#00A896', fontSize: 12, fontWeight: 700 }}>
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>
        <div style={{ textAlign: 'right', marginTop: -6 }}>
          <Link to="/forgot-password" style={{ color: '#00A896', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>Forgot password?</Link>
        </div>
        {needsVerification && (
          <p style={{ background: '#FFF8E8', border: '1px solid #F5DFA0', borderRadius: 10, padding: 12, fontSize: 13, color: '#8A6100' }}>
            Your email is not verified yet. <Link to="/verify-email" style={{ color: '#00A896', fontWeight: 700 }}>Send a new verification link</Link>
          </p>
        )}
        <button type="submit" disabled={loading} style={primaryAuthButton(loading)}>{loading ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p style={{ textAlign: 'center', marginTop: 22, color: '#7A9BA8', fontSize: 14 }}>
        New to CampusNest? <Link to="/register" style={{ color: '#00A896', fontWeight: 700, textDecoration: 'none' }}>Create an account</Link>
      </p>
    </AuthCard>
  )
}
