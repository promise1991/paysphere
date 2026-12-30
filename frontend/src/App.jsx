import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './lib/auth'
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Dashboard from './pages/Dashboard'
import Admin from './pages/Admin'

function Guard({ admin, children }) {
  const { user, loading, error } = useAuth()
  const location = useLocation()
  if (loading) return <p className="center">Loading your account…</p>
  if (error) return <p className="center">{error} <button className="btn" onClick={() => window.location.reload()}>Try again</button></p>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (admin && user.role !== 'admin') return <Navigate to="/dashboard" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Auth key="login" />} />
      <Route path="/register" element={<Auth key="register" register />} />
      <Route path="/dashboard" element={<Guard><Dashboard /></Guard>} />
      <Route path="/admin" element={<Guard admin><Admin /></Guard>} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  )
}
