import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import { errorMessage } from '../constants'
import { AuthCard, authInput, primaryAuthButton } from '../components/AuthCard'

// A verification token works once. React may run the effect twice in development, so each
// token's request is shared instead of being sent again (a repeat would report "invalid").
const verificationRequests = new Map()
function verifyToken(token) {
  if (!verificationRequests.has(token)) {
    verificationRequests.set(token, API.get('/users/verify-email', { params: { token } }))
  }
  return verificationRequests.get(token)
}

export default function VerifyEmail() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const token = searchParams.get('token')
  const [status, setStatus] = useState(token ? 'loading' : 'resend')
  const [message, setMessage] = useState(token ? 'Verifying your email…' : 'We sent a verification link to your college email. Open it to activate your account.')
  const [email, setEmail] = useState(location.state?.email || '')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!token) return
    let active = true
    verifyToken(token)
      .then(res => { if (active) { setStatus('success'); setMessage(res.data.message) } })
      .catch(err => { if (active) { setStatus('resend'); setMessage(errorMessage(err, 'This verification link is invalid or has expired.')) } })
    return () => { active = false }
  }, [token])

  const resend = async (e) => {
    e.preventDefault()
    if (!email.trim()) { toast.error('Enter your college email'); return }
    setSending(true)
    try {
      const res = await API.post('/users/resend-verification', { email: email.trim().toLowerCase() })
      toast.success(res.data.message)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not resend the verification email'))
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthCard title={status === 'success' ? 'Email verified' : 'Verify your email'}>
      <p style={{ color: '#4A6572', lineHeight: 1.6, textAlign: 'center' }}>{message}</p>
      {status === 'success' && (
        <Link to="/login" style={{ ...primaryAuthButton(false), display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 20 }}>Sign in</Link>
      )}
      {status === 'resend' && (
        <form onSubmit={resend} style={{ marginTop: 20 }}>
          <p style={{ color: '#7A9BA8', fontSize: 13, marginBottom: 8 }}>Didn't get it? Check your spam folder, or request a new link:</p>
          <input type="email" aria-label="College email" placeholder="yourname@iiitsonepat.ac.in" value={email} onChange={e => setEmail(e.target.value)} style={authInput} />
          <button type="submit" disabled={sending} style={{ ...primaryAuthButton(sending), marginTop: 10 }}>
            {sending ? 'Sending…' : 'Resend verification email'}
          </button>
          <p style={{ textAlign: 'center', marginTop: 18 }}>
            <Link to="/login" style={{ color: '#00A896', fontWeight: 700, textDecoration: 'none' }}>Back to sign in</Link>
          </p>
        </form>
      )}
    </AuthCard>
  )
}
