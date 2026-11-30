import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const { api, toast, authStore, login } = vi.hoisted(() => ({
  api: { get: vi.fn(), put: vi.fn(), post: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
  authStore: vi.fn(),
  login: vi.fn(),
}))

vi.mock('../api/axios', () => ({ default: api }))
vi.mock('../api/socket', () => ({ default: {}, onReconnect: vi.fn(() => vi.fn()) }))
vi.mock('react-hot-toast', () => ({ default: toast }))
vi.mock('../store/authStore', () => ({ default: authStore }))

import ListingDetail from '../pages/ListingDetail'
import Login from '../pages/Login'
import { formatMessageTime } from '../pages/Messages'
import { Route, Routes } from 'react-router-dom'

const baseListing = {
  id: 3, title: 'Casio calculator', description: 'Works well', price: 1,
  condition: 4, category: 'Calculator', listing_type: 'sell', department_tag: 'IT',
  semester_tag: 2, image_url: null, is_active: true, availability_status: 'available',
  seller_id: 9, seller_name: 'Seller', seller_school: 'IIIT Sonepat',
  seller_department: 'IT', seller_semester: 4, seller_email: '', seller_whatsapp: null,
}

function renderListing() {
  return render(
    <MemoryRouter initialEntries={['/listings/3']}>
      <Routes><Route path="/listings/:id" element={<ListingDetail />} /></Routes>
    </MemoryRouter>
  )
}

describe('listing contact panel', () => {
  beforeEach(() => {
    authStore.mockReturnValue({ isAuthenticated: true, user: { id: 7, name: 'Buyer' } })
  })

  it('tells a signed-in buyer the seller keeps contacts private and keeps the message box', async () => {
    api.get.mockResolvedValue({ data: baseListing })
    renderListing()
    fireEvent.click(await screen.findByRole('button', { name: /Get seller contact directly/ }))
    expect(screen.getByText(/keeps their contact details private/)).toBeInTheDocument()
    expect(screen.queryByText(/to see the seller's contact details/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send Message/ })).toBeInTheDocument()
  })

  it('shows a shared WhatsApp number even when the email is private', async () => {
    api.get.mockResolvedValue({ data: { ...baseListing, seller_whatsapp: '9876543210' } })
    renderListing()
    fireEvent.click(await screen.findByRole('button', { name: /Get seller contact directly/ }))
    expect(screen.getByRole('link', { name: /WhatsApp: \+91 9876543210/ })).toHaveAttribute('href', 'https://wa.me/919876543210')
  })

  it('shows a ₹1 price as a price, not as "Negotiable"', async () => {
    api.get.mockResolvedValue({ data: baseListing })
    renderListing()
    expect(await screen.findByText('₹1')).toBeInTheDocument()
    expect(screen.queryByText('Negotiable')).not.toBeInTheDocument()
  })
})

describe('login', () => {
  beforeEach(() => {
    authStore.mockReturnValue({ login })
    localStorage.clear()
  })

  it('offers to resend verification when the account is not verified', async () => {
    api.post.mockRejectedValue({ response: { status: 403, data: { detail: 'Verify your email before signing in.' } } })
    render(<MemoryRouter><Login /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: 'student@iiitsonepat.ac.in' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-password' } })
    fireEvent.click(screen.getByRole('button', { name: /Sign In/ }))
    expect(await screen.findByRole('link', { name: 'Resend the verification email' })).toHaveAttribute('href', '/verify-email')
    expect(login).not.toHaveBeenCalled()
  })

  it('does not remember or prefill emails in this browser', async () => {
    api.post.mockResolvedValue({ data: { access_token: 'token', user: { id: 1, name: 'Student' } } })
    render(<MemoryRouter><Login /></MemoryRouter>)
    expect(screen.getByLabelText('Email Address')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: 'student@iiitsonepat.ac.in' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-password' } })
    fireEvent.click(screen.getByRole('button', { name: /Sign In/ }))
    await waitFor(() => expect(login).toHaveBeenCalled())
    expect(localStorage.getItem('saved_emails')).toBeNull()
  })
})

describe('message timestamps', () => {
  it('shows only the time today and adds the date for older messages', () => {
    const now = new Date(2026, 11, 1, 18, 0)
    expect(formatMessageTime(new Date(2026, 11, 1, 9, 5).toISOString(), now)).not.toMatch(/Dec|,/)
    expect(formatMessageTime(new Date(2026, 10, 28, 9, 5).toISOString(), now)).toMatch(/28/)
    expect(formatMessageTime(new Date(2025, 10, 28, 9, 5).toISOString(), now)).toMatch(/2025/)
  })
})
