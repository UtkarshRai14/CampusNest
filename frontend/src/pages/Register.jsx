import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import API from '../api/axios'
import { errorMessage } from '../constants'
import { AuthCard, authInput, authLabel, primaryAuthButton } from '../components/AuthCard'

const COLLEGE_EMAIL_DOMAIN = 'iiitsonepat.ac.in'
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8]

// Same rule as the server: a name without spaces or "@", then "@" and the college domain.
function isCollegeEmail(email) {
  const [name, domain, ...rest] = email.trim().toLowerCase().split('@')
  return /^\S+$/.test(name || '') && domain === COLLEGE_EMAIL_DOMAIN && rest.length === 0
}

export default function Register() {
  const navigate = useNavigate()
  const [schools, setSchools] = useState([])
  const [schoolsError, setSchoolsError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    name: '', email: '', password: '', confirm: '', enrollment_no: '', school: '', department: '', semester: '',
  })

  useEffect(() => {
    API.get('/categories/schools')
      .then(r => {
        const list = Array.isArray(r.data?.schools) ? r.data.schools : []
        setSchools(list)
        // With a single college there is nothing to choose.
        if (list.length === 1) setForm(f => ({ ...f, school: list[0].name }))
      })
      .catch(() => setSchoolsError(true))
  }, [])

  const update = (key, value) => setForm(f => ({ ...f, [key]: value, ...(key === 'school' ? { department: '' } : {}) }))
  const departments = schools.find(s => s.name === form.school)?.departments || []

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) { toast.error('Enter your name'); return }
    if (!isCollegeEmail(form.email)) { toast.error(`Use your college email ending in @${COLLEGE_EMAIL_DOMAIN}`); return }
    if (form.password.length < 8) { toast.error('Password must be at least 8 characters'); return }
    if (new TextEncoder().encode(form.password).length > 72) { toast.error('Password is too long'); return }
    if (form.password !== form.confirm) { toast.error('Passwords do not match'); return }
    if (!form.enrollment_no.trim()) { toast.error('Enter your enrollment number'); return }
    if (!form.school || !form.department) { toast.error('Choose your school and department'); return }
    if (!form.semester) { toast.error('Choose your semester'); return }

    setLoading(true)
    try {
      const res = await API.post('/users/register', {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        enrollment_no: form.enrollment_no.trim(),
        school: form.school,
        department: form.department,
        semester: Number(form.semester),
      })
      toast.success(res.data.message, { duration: 8000 })
      navigate('/verify-email', { state: { email: form.email.trim().toLowerCase() } })
    } catch (err) {
      toast.error(errorMessage(err, 'Registration failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard title="Create your account" subtitle={`For students with an @${COLLEGE_EMAIL_DOMAIN} email`}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label htmlFor="name" style={authLabel}>Full name</label>
          <input id="name" autoComplete="name" style={authInput} maxLength={100} value={form.name} onChange={e => update('name', e.target.value)} />
        </div>
        <div>
          <label htmlFor="email" style={authLabel}>College email</label>
          <input id="email" type="email" autoComplete="email" placeholder={`yourname@${COLLEGE_EMAIL_DOMAIN}`} style={authInput}
            value={form.email} onChange={e => update('email', e.target.value)} />
        </div>
        <div>
          <label htmlFor="password" style={authLabel}>Password</label>
          <input id="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" style={authInput}
            value={form.password} onChange={e => update('password', e.target.value)} />
        </div>
        <div>
          <label htmlFor="confirm" style={authLabel}>Confirm password</label>
          <input id="confirm" type="password" autoComplete="new-password" style={authInput}
            value={form.confirm} onChange={e => update('confirm', e.target.value)} />
          {form.confirm && form.password !== form.confirm && (
            <p style={{ fontSize: 12, marginTop: 4, color: '#E05555' }}>Passwords do not match</p>
          )}
        </div>
        <div>
          <label htmlFor="enrollment" style={authLabel}>Enrollment number</label>
          <input id="enrollment" style={authInput} maxLength={50} value={form.enrollment_no} onChange={e => update('enrollment_no', e.target.value)} />
        </div>
        {schools.length > 1 && (
          <div>
            <label htmlFor="school" style={authLabel}>School</label>
            <select id="school" style={{ ...authInput, cursor: 'pointer' }} value={form.school} onChange={e => update('school', e.target.value)}>
              <option value="">Choose your school</option>
              {schools.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="department" style={authLabel}>Department</label>
          <select id="department" style={{ ...authInput, cursor: 'pointer' }} value={form.department} onChange={e => update('department', e.target.value)} disabled={!form.school}>
            <option value="">{schoolsError ? 'Could not load departments — refresh the page' : 'Choose your department'}</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="semester" style={authLabel}>Current semester</label>
          <select id="semester" style={{ ...authInput, cursor: 'pointer' }} value={form.semester} onChange={e => update('semester', e.target.value)}>
            <option value="">Choose your semester</option>
            {SEMESTERS.map(s => <option key={s} value={s}>Semester {s}</option>)}
          </select>
        </div>
        <button type="submit" disabled={loading} style={{ ...primaryAuthButton(loading), marginTop: 6 }}>{loading ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p style={{ textAlign: 'center', marginTop: 22, color: '#7A9BA8', fontSize: 14 }}>
        Already have an account? <Link to="/login" style={{ color: '#00A896', fontWeight: 700, textDecoration: 'none' }}>Sign in</Link>
      </p>
    </AuthCard>
  )
}
