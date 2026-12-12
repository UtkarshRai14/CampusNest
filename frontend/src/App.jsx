import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import Login from './pages/Login'
import PasswordReset from './pages/PasswordReset'
import Register from './pages/Register'
import VerifyEmail from './pages/VerifyEmail'
import Listings from './pages/Listings'
import PostListing from './pages/PostListing'
import ListingDetail from './pages/ListingDetail'
import Messages from './pages/Messages'
import Profile from './pages/Profile'
import Admin from './pages/Admin'
import NotFound from './pages/NotFound'
import ServerStatusBanner from './components/ServerStatusBanner'
import API from './api/axios'
import socket from './api/socket'
import useAuthStore from './store/authStore'

// Sends signed-out visitors to the login page, which returns them here afterwards.
function RequireAuth({ children }) {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated)
  const location = useLocation()
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return children
}

export default function App() {
  const { isAuthenticated, token, updateUser } = useAuthStore()

  // Keep the stored user (contact settings, admin flag) in sync with the server.
  useEffect(() => {
    if (!isAuthenticated) return
    API.get('/users/me').then(res => updateUser(res.data)).catch(() => {})
  }, [isAuthenticated, updateUser])

  // Messages and the unread badge update live over this connection. A new login reconnects
  // with the new token.
  useEffect(() => {
    if (!token) return
    socket.connect()
    return () => { socket.disconnect() }
  }, [token])

  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{
        style: { background: '#fff', color: '#0D2B35', border: '1px solid #D0F5F0', borderRadius: '10px' },
        success: { iconTheme: { primary: '#00C9B1', secondary: '#fff' } },
      }} />
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Navbar />
        <ServerStatusBanner />
        <main style={{ flex: 1, background: '#F5FFFE' }}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/forgot-password" element={<PasswordReset />} />
            <Route path="/reset-password" element={<PasswordReset />} />
            <Route path="/listings" element={<Listings />} />
            <Route path="/listings/:id" element={<ListingDetail />} />
            <Route path="/post" element={<RequireAuth><PostListing /></RequireAuth>} />
            <Route path="/messages" element={<RequireAuth><Messages /></RequireAuth>} />
            <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
            <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  )
}
