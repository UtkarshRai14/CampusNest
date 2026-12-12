import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'

const { api, toast, authStore, authState } = vi.hoisted(() => ({
  api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
  authStore: vi.fn(),
  authState: { current: null },
}))

vi.mock('../api/axios', () => ({ default: api }))
vi.mock('../api/socket', () => ({ default: { on: vi.fn(), off: vi.fn() }, onReconnect: vi.fn(() => vi.fn()) }))
vi.mock('react-hot-toast', () => ({ default: toast }))
vi.mock('../store/authStore', () => ({ default: authStore }))

import PasswordReset from '../pages/PasswordReset'
import Profile from '../pages/Profile'
import ListingDetail from '../pages/ListingDetail'
import Login from '../pages/Login'
import VerifyEmail from '../pages/VerifyEmail'
import { mergeMessages, formatMessageTime } from '../pages/Messages'
import { formatPrice } from '../constants'

const student = { id: 7, name: 'Student', email: 'student@iiitsonepat.ac.in', whatsapp: null, share_email: false, share_whatsapp: false }

function setAuth(overrides = {}) {
  authState.current = { isAuthenticated: true, user: student, updateUser: vi.fn(), login: vi.fn(), logout: vi.fn(), ...overrides }
  // Supports both useAuthStore() and useAuthStore(selector).
  authStore.mockImplementation(selector => (selector ? selector(authState.current) : authState.current))
}

const listing = (overrides = {}) => ({
  id: 2, title: 'Second listing', description: 'Available now', price: 100,
  condition: 3, category: 'Books', listing_type: 'sell', department_tag: 'CSE',
  semester_tag: 1, image_url: null, is_active: true, availability_status: 'available',
  seller_id: 9, seller_name: 'Seller', seller_school: 'IIIT Sonepat', seller_department: 'CSE',
  seller_semester: 3, seller_email: '', seller_whatsapp: null, created_at: '2026-01-01T10:00:00.000Z',
  ...overrides,
})

function renderListing(data) {
  api.get.mockResolvedValue({ data })
  return render(
    <MemoryRouter initialEntries={['/listings/2']}>
      <Routes><Route path="/listings/:id" element={<ListingDetail />} /></Routes>
    </MemoryRouter>
  )
}

describe('account and marketplace UI', () => {
  beforeEach(() => {
    api.get.mockReset()
    api.put.mockReset()
    api.post.mockReset()
    setAuth()
  })

  it('sends a generic forgot-password request for the entered email', async () => {
    api.post.mockResolvedValue({ data: { message: 'If an account exists for that email, password reset instructions will be sent.' } })
    render(<MemoryRouter initialEntries={['/forgot-password']}><PasswordReset /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('College email'), { target: { value: 'Student@IIITSONEPAT.AC.IN' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/users/forgot-password', { email: 'student@iiitsonepat.ac.in' }))
    expect(toast.success).toHaveBeenCalled()
  })

  it('submits a valid reset token and returns the user to login', async () => {
    api.post.mockResolvedValue({ data: { message: 'Password reset successfully. Please log in again.' } })
    render(
      <MemoryRouter initialEntries={['/reset-password?token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']}>
        <Routes>
          <Route path="/reset-password" element={<PasswordReset />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    )
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'valid-password-123' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'valid-password-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/users/reset-password', {
      token: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      password: 'valid-password-123',
    }))
    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })

  it('persists seller contact consent from profile controls', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/listings/my-listings') return Promise.resolve({ data: [] })
      return Promise.reject(new Error(`unexpected request ${url}`))
    })
    api.put.mockResolvedValue({ data: { user: { ...student, share_email: true } } })
    render(<MemoryRouter><Profile /></MemoryRouter>)
    fireEvent.click(await screen.findByLabelText('Share my email on my listings and in first replies'))
    fireEvent.click(screen.getByRole('button', { name: 'Save contact settings' }))
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/users/me', {
      whatsapp: '', share_email: true, share_whatsapp: false,
    }))
    expect(authState.current.updateUser).toHaveBeenCalledWith(expect.objectContaining({ share_email: true }))
  })

  it('lets a seller mark an available listing as sold', async () => {
    const item = listing({ seller_id: 7 })
    api.get.mockResolvedValue({ data: [item] })
    api.put.mockResolvedValue({ data: { ...item, availability_status: 'sold' } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<MemoryRouter><Profile /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as sold' }))
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/listings/2/availability', { availability_status: 'sold' }))
    expect(await screen.findByText('Sold')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark as available' })).not.toBeInTheDocument()
  })

  it('discards an older listing request when the route id changes', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/listings/1') {
        return new Promise((resolve, reject) => {
          config.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        })
      }
      return Promise.resolve({ data: listing() })
    })

    render(
      <MemoryRouter initialEntries={['/listings/1']}>
        <Link to="/listings/2">Open next listing</Link>
        <Routes><Route path="/listings/:id" element={<ListingDetail />} /></Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/listings/1', expect.objectContaining({ signal: expect.any(AbortSignal) })))
    fireEvent.click(screen.getByRole('link', { name: 'Open next listing' }))
    expect(await screen.findByRole('heading', { name: 'Second listing' })).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows a WhatsApp-only seller contact to a logged-in buyer', async () => {
    renderListing(listing({ seller_whatsapp: '9876543210' }))
    expect(await screen.findByRole('link', { name: /WhatsApp \+91 9876543210/ })).toHaveAttribute('href', 'https://wa.me/919876543210')
    expect(screen.queryByText(/Log in/)).not.toBeInTheDocument()
  })

  it('does not offer to message the seller about a sold listing', async () => {
    renderListing(listing({ availability_status: 'sold' }))
    expect(await screen.findByText('This item is no longer available.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument()
  })

  it('asks a signed-out visitor to log in before messaging', async () => {
    setAuth({ isAuthenticated: false, user: null })
    renderListing(listing())
    expect(await screen.findByRole('link', { name: 'Log in to contact seller' })).toBeInTheDocument()
  })

  it('opens the new conversation after messaging a seller', async () => {
    renderListing(listing())
    api.post.mockResolvedValue({ data: { id: 1 } })
    fireEvent.change(await screen.findByLabelText('Message to seller'), { target: { value: 'Is this available?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/messages/', { content: 'Is this available?', listing_id: 2, receiver_id: 9 }))
  })

  it('returns to the requested page after login', async () => {
    setAuth({ isAuthenticated: false, user: null })
    api.post.mockResolvedValue({ data: { access_token: 'token', user: student } })
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/post' } }]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/post" element={<div>Post page</div>} />
        </Routes>
      </MemoryRouter>
    )
    fireEvent.change(screen.getByLabelText('College email'), { target: { value: 'student@iiitsonepat.ac.in' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'valid-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Post page')).toBeInTheDocument()
    expect(authState.current.login).toHaveBeenCalledWith(student, 'token')
  })

  it('offers a new verification link when login is blocked for an unverified email', async () => {
    setAuth({ isAuthenticated: false, user: null })
    api.post.mockRejectedValue({ response: { status: 403, data: { detail: 'Verify your email before signing in.' } } })
    render(<MemoryRouter><Login /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('College email'), { target: { value: 'student@iiitsonepat.ac.in' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'valid-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('link', { name: 'Send a new verification link' })).toBeInTheDocument()
    expect(toast.error).toHaveBeenCalledWith('Verify your email before signing in.')
  })

  it('sends each email verification token once, even under StrictMode', async () => {
    api.get.mockResolvedValue({ data: { message: 'Email verified successfully. You can now log in.' } })
    const token = 'b'.repeat(64)
    render(<StrictMode><MemoryRouter initialEntries={[`/verify-email?token=${token}`]}><VerifyEmail /></MemoryRouter></StrictMode>)
    expect(await screen.findByText('Email verified successfully. You can now log in.')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it('sorts and merges messages by stable timestamps without duplicates', () => {
    const earlier = { id: 10, content: 'buyer message', created_at: '2026-01-01T10:00:00.000Z' }
    const later = { id: 11, content: 'automatic reply', created_at: '2026-01-01T10:00:01.000Z' }
    expect(mergeMessages([later], [earlier, later])).toEqual([earlier, later])
  })

  it('shows the date on messages from earlier days', () => {
    const now = new Date(2026, 5, 15, 12, 0)
    expect(formatMessageTime(new Date(2026, 5, 15, 9, 30), now)).not.toMatch(/Jun/)
    expect(formatMessageTime(new Date(2026, 5, 10, 9, 30), now)).toMatch(/10/)
    expect(formatMessageTime(new Date(2025, 5, 10, 9, 30), now)).toMatch(/2025/)
  })

  it('formats prices as rupees, including a price of 1', () => {
    expect(formatPrice(1)).toBe('₹1')
    expect(formatPrice(25000)).toBe('₹25,000')
  })
})
