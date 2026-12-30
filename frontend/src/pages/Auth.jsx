import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Logo, Reveal } from '../components/ui'

export default function Auth({ register }) {
  const { signIn } = useAuth()
  const go = useNavigate(), { state } = useLocation()
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const user = await signIn(register ? '/auth/register' : '/auth/login', register ? f : { email: f.email, password: f.password })
      go(state?.from || (user.role === 'admin' ? '/admin' : '/dashboard'), { replace: true })
    } catch (err) { setError(err.message); setBusy(false) }
  }
  const field = (k, label, type = 'text') => <label>{label}<input type={type} required value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  return (
    <div className="split">
      <div className="split-form"><Logo />
        <form onSubmit={submit} className="stack">
          <h1>{register ? 'Open your wallet' : 'Welcome back'}</h1>
          {register && field('name', 'Full name')}
          {field('email', 'Email', 'email')}
          {field('password', 'Password', 'password')}
          {error && <p className="alert bad" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}</button>
          <p>{register ? <>Have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}</p>
        </form>
      </div>
      <aside className="mesh brand"><Reveal className="glass"><h2>“I see every customer payment the moment it lands.”</h2><p>Adaeze Okafor, fabric trader, Balogun Market (demo testimonial)</p></Reveal></aside>
    </div>
  )
}
