import { createContext, useContext, useEffect, useState } from 'react'
import { api } from './api'
const Ctx = createContext()
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(!!localStorage.getItem('token'))
  const [error, setError] = useState('')
  useEffect(() => {
    if (!localStorage.getItem('token')) return
    api('/auth/me').then(d => setUser(d.user)).catch(e => setError(e.message)).finally(() => setLoading(false))
  }, [])
  const signIn = async (path, body) => {
    const d = await api(path, { method: 'POST', body })
    localStorage.setItem('token', d.token); setError(''); setUser(d.user)
    return d.user
  }
  const logout = () => { localStorage.removeItem('token'); setUser(null) }
  return <Ctx.Provider value={{ user, loading, error, signIn, logout }}>{children}</Ctx.Provider>
}
