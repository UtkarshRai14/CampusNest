import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import API from '../api/axios'
import useAuthStore from '../store/authStore'
import useIsMobile from '../hooks/useIsMobile'

export default function Login() {
  const isMobile = useIsMobile()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [needsVerification, setNeedsVerification] = useState(false)
  const { login } = useAuthStore()
  const navigate = useNavigate()

  const handleSubmit = async () => {
    if (!form.email) { toast.error('Enter your email'); return }
    if (!form.password) { toast.error('Enter your password'); return }
    setLoading(true)
    setNeedsVerification(false)
    try {
      const res = await API.post('/users/login', {
        email: form.email.trim().toLowerCase(),
        password: form.password,
      })
      const { access_token, user } = res.data
      login(user, access_token)
      toast.success('Welcome back, ' + user.name + '! 🎓')
      navigate('/')
    } catch (err) {
      const detail = err.response?.data?.detail
      // 403: the password was right but the email address has not been verified yet.
      if (err.response?.status === 403) setNeedsVerification(true)
      if (typeof detail === 'string') toast.error(detail)
      else if (err.message === 'Network Error') toast.error('Could not reach the server. Please try again in a minute.')
      else toast.error('Login failed')
    } finally { setLoading(false) }
  }

  const inputStyle = {
    width: '100%', padding: isMobile ? '8px 12px' : '12px 16px', borderRadius: 10,
    border: '1.5px solid #D0ECE8', outline: 'none', fontSize: isMobile ? 13 : 15,
    color: '#0D2B35', background: '#F8FFFE', boxSizing: 'border-box',
    transition: 'border 0.2s', fontFamily: 'inherit',
  }

  return (
    <div style={{ minHeight: 'unset', background: 'linear-gradient(160deg, #FFFFFF 0%, #E8FDFB 50%, #D0F8F3 100%)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: isMobile ? '12px 16px' : '40px 20px', paddingTop: isMobile ? '12px' : '40px' }}>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
        style={{ background: '#fff', borderRadius: 24, padding: isMobile ? '24px 20px' : '48px 44px', boxShadow: '0 8px 40px rgba(0,201,177,0.12)', border: '1px solid #D0F5F0', width: '100%', maxWidth: 440 }}>

        <div style={{ textAlign: 'center', marginBottom: isMobile ? 16 : 32 }}>
          <div style={{ fontSize: isMobile ? 28 : 40, marginBottom: isMobile ? 4 : 8 }}>🎓</div>
          <h1 style={{ fontSize: isMobile ? 20 : 26, fontWeight: 900, color: '#0D2B35', marginBottom: 6 }}>Welcome Back</h1>
          <p style={{ color: '#7A9BA8', fontSize: 14 }}>Sign in to your CampusNest account</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 10 : 18 }}>

          <div>
            <label htmlFor="login-email" style={{ fontSize: 13, fontWeight: 600, color: '#4A6572', display: 'block', marginBottom: 6 }}>Email Address</label>
            <input id="login-email" type="email" autoComplete="email" placeholder="yourname@iiitsonepat.ac.in"
              value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })}
              onFocus={e => e.target.style.borderColor = '#00C9B1'}
              onBlur={e => e.target.style.borderColor = '#D0ECE8'}
              onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor="login-password" style={{ fontSize: 13, fontWeight: 600, color: '#4A6572', display: 'block', marginBottom: 6 }}>Password</label>
            <div style={{ position: 'relative' }}>
              <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="••••••••"
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                style={{ ...inputStyle, paddingRight: 44 }}
                onFocus={e => e.target.style.borderColor = '#00C9B1'}
                onBlur={e => e.target.style.borderColor = '#D0ECE8'}
              />
              <button type="button" onClick={() => setShowPassword(s => !s)} style={{
                position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', cursor: 'pointer', fontSize: 16,
                color: '#7A9BA8', padding: 0, display: 'flex', alignItems: 'center',
              }}>{showPassword ? '🙈' : '👁️'}</button>
            </div>
          </div>

          <div style={{ textAlign: 'right', marginTop: -10 }}>
            <Link to="/forgot-password" style={{ color: '#00A896', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>Forgot password?</Link>
          </div>

          {needsVerification && (
            <div role="alert" style={{ background: '#FFF8E8', border: '1px solid #F5DFA0', borderRadius: 10, padding: '12px 14px', fontSize: 13, color: '#8A5A00', lineHeight: 1.5 }}>
              Your email address is not verified yet.{' '}
              <Link to="/verify-email" style={{ color: '#00A896', fontWeight: 700 }}>Resend the verification email</Link>
            </div>
          )}

          <motion.button onClick={handleSubmit} disabled={loading}
            whileHover={{ scale: loading ? 1 : 1.02 }} whileTap={{ scale: loading ? 1 : 0.98 }}
            style={{ width: '100%', padding: isMobile ? '10px' : '14px', borderRadius: 10, border: 'none', background: loading ? '#B2EFE8' : 'linear-gradient(135deg, #00C9B1, #00A896)', color: '#fff', fontWeight: 700, fontSize: 16, cursor: loading ? 'not-allowed' : 'pointer', boxShadow: loading ? 'none' : '0 6px 20px rgba(0,201,177,0.35)', marginTop: 4 }}>
            {loading ? '⏳ Signing in...' : 'Sign In →'}
          </motion.button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '24px 0 16px' }}>
          <div style={{ flex: 1, height: 1, background: '#E0F0EC' }} />
          <span style={{ color: '#A0BCBB', fontSize: 13 }}>New to CampusNest?</span>
          <div style={{ flex: 1, height: 1, background: '#E0F0EC' }} />
        </div>

        <Link to="/register" style={{ display: 'block', textAlign: 'center', padding: '13px', borderRadius: 10, border: '1.5px solid #00C9B1', color: '#00A896', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>
          Create Account
        </Link>
      </motion.div>
    </div>
  )
}
