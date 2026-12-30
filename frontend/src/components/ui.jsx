import { motion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut, Orbit } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { naira } from '../lib/api'

export const Logo = () => <Link to="/" className="logo"><Orbit size={24} />PaySphere</Link>
export const Reveal = ({ children, delay = 0, ...p }) => (
  <motion.div initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: .5, delay }} {...p}>{children}</motion.div>
)
export function AppShell({ title, children }) {
  const { user, logout } = useAuth()
  const go = useNavigate()
  return (<>
    <header className="nav"><div className="wrap row">
      <Logo />
      <nav className="row">
        <Link to="/dashboard">Wallet</Link>
        {user.role === 'admin' && <Link to="/admin">Admin</Link>}
        <button className="btn ghost" onClick={() => { logout(); go('/') }}><LogOut size={16} />Log out</button>
      </nav>
    </div></header>
    <main className="wrap app"><h1>{title}</h1>{children}</main>
  </>)
}
export const Stat = ({ label, value }) => <div className="card"><small>{label}</small><strong className="big">{value ?? '…'}</strong></div>

const show = (k, v) => v == null ? '—' : k.endsWith('Kobo') ? naira(v) : k === 'createdAt' ? new Date(v).toLocaleString('en-NG') : typeof v === 'object' ? (v.name || v.email || JSON.stringify(v)) : String(v)
const nice = k => k.replace(/Kobo$/, '').replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())

export function Table({ rows, cols, action }) {
  if (!rows) return <p>Loading…</p>
  if (!rows.length) return <p className="muted">Nothing to show yet.</p>
  const keys = cols || Object.keys(rows[0])
  return (<div className="scroll"><table>
    <thead><tr>{keys.map(k => <th key={k}>{nice(k)}</th>)}{action && <th />}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.id}>{keys.map(k => <td key={k}>{show(k, r[k])}</td>)}{action && <td>{action(r)}</td>}</tr>)}</tbody>
  </table></div>)
}
export const Pager = ({ page, set, total, size }) => (
  <div className="row pager">
    <button className="btn ghost" disabled={page <= 1} onClick={() => set(page - 1)}>Previous</button>
    <span className="muted">Page {page}, {total ?? 0} records</span>
    <button className="btn ghost" disabled={!size || page * size >= total} onClick={() => set(page + 1)}>Next</button>
  </div>
)
