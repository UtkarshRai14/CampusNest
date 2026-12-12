import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import { errorMessage } from '../constants'
import { AuthCard, authInput, primaryAuthButton } from '../components/AuthCard'

// /forgot-password asks for the email; the emailed link opens /reset-password?token=…
export default function PasswordReset() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (token) {
      if (password.length < 8) { toast.error('Password must be at least 8 characters'); return }
      if (new TextEncoder().encode(password).length > 72) { toast.error('Password is too long'); return }
      if (password !== confirm) { toast.error('Passwords do not match'); return }
    }
    setLoading(true)
    try {
      const response = token
        ? await API.post('/users/reset-password', { token, password })
        : await API.post('/users/forgot-password', { email: email.trim().toLowerCase() })
      toast.success(response.data.message)
      if (token) navigate('/login', { replace: true })
      else setSent(true)
    } catch (error) {
      toast.error(errorMessage(error, 'Could not complete the request. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard
      title={token ? 'Choose a new password' : 'Reset your password'}
      subtitle={token ? 'Use at least 8 characters.' : 'Enter your college email and we will send you a reset link.'}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
        {token ? (
          <>
            <input type="password" autoComplete="new-password" aria-label="New password" placeholder="New password" value={password} onChange={e => setPassword(e.target.value)} style={authInput} required />
            <input type="password" autoComplete="new-password" aria-label="Confirm password" placeholder="Confirm new password" value={confirm} onChange={e => setConfirm(e.target.value)} style={authInput} required />
          </>
        ) : (
          <input type="email" autoComplete="email" aria-label="College email" placeholder="yourname@iiitsonepat.ac.in" value={email} onChange={e => setEmail(e.target.value)} style={authInput} required />
        )}
        {sent && <p style={{ color: '#00A896', fontSize: 13 }}>If an account exists for that email, a reset link is on its way. It expires in 30 minutes.</p>}
        <button type="submit" disabled={loading} style={primaryAuthButton(loading)}>
          {loading ? 'Please wait…' : token ? 'Update password' : 'Send reset link'}
        </button>
      </form>
      <p style={{ textAlign: 'center', marginTop: 18 }}>
        <Link to="/login" style={{ color: '#00A896', textDecoration: 'none', fontWeight: 600 }}>Back to sign in</Link>
      </p>
    </AuthCard>
  )
}
