import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { api, naira, toKobo } from '../lib/api'
import { useAuth } from '../lib/auth'
import { AppShell, Stat, Table, Pager } from '../components/ui'

const LIMIT = 20

export default function Dashboard() {
  const { user } = useAuth()
  const [wallet, setWallet] = useState(null)
  const [tx, setTx] = useState(null), [page, setPage] = useState(1)
  const [loadError, setLoadError] = useState('')
  const [params, setParams] = useSearchParams()
  const [verify, setVerify] = useState(null)
  const verified = useRef(false)

  const load = useCallback(async () => {
    setLoadError('')
    try {
      const [w, t] = await Promise.all([api('/wallet'), api(`/wallet/transactions?page=${page}&limit=${LIMIT}`)])
      setWallet(w.wallet); setTx(t)
    } catch (e) { setLoadError(e.message) }
  }, [page])
  useEffect(() => { load() }, [load])

  const check = async reference => {
    setVerify({ reference, text: 'Confirming your payment…' })
    try {
      const r = await api(`/funding/verify/${encodeURIComponent(reference)}`)
      const text = r.status === 'success'
        ? (r.credit === 'duplicate' ? `${naira(r.amountKobo)} was already added to your wallet.` : `${naira(r.amountKobo)} added to your wallet.`)
        : r.status === 'pending' ? 'Payment is still pending.' : 'Payment failed. Your wallet was not credited.'
      setVerify({ reference, text, status: r.status })
      setParams({}, { replace: true }); load()
    } catch (e) { setVerify({ reference, text: e.message, status: 'error' }) }
  }
  useEffect(() => {
    const ref = params.get('reference')
    if (ref && !verified.current) { verified.current = true; check(ref) }
  }, [])

  const rows = tx?.transactions
  const sum = types => rows && naira(rows.filter(r => types.includes(r.type) && !['failed', 'pending'].includes(r.status)).reduce((a, r) => a + r.amountKobo, 0))

  return (
    <AppShell title={`Hello, ${user.name}`}>
      {verify && <div className={`alert ${verify.status === 'success' ? 'good' : ''}`} role="status">{verify.text}
        {['pending', 'error'].includes(verify.status) && <button className="btn ghost" onClick={() => check(verify.reference)}>Check again</button>}</div>}
      {loadError && <div className="alert bad">{loadError} <button className="btn ghost" onClick={load}>Retry</button></div>}
      {wallet?.status === 'frozen' && <p className="alert bad">Your wallet is frozen, so you can’t send money. Contact support.</p>}
      <motion.section className="balance mesh" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <span>Wallet balance</span><strong>{wallet ? naira(wallet.balanceKobo) : '…'}</strong><span>Status: {wallet?.status ?? '…'}</span>
      </motion.section>
      <div className="grid three">
        <Stat label="All transactions" value={tx?.total} />
        <Stat label="Money in (this page)" value={sum(['fund', 'transfer_in'])} />
        <Stat label="Money out (this page)" value={sum(['transfer_out'])} />
      </div>
      <div className="grid two">
        <Fund />
        <Send userId={user.id} frozen={wallet?.status === 'frozen'} onDone={load} />
      </div>
      <section className="card"><h2>Transaction history</h2>
        <Table rows={rows} cols={['createdAt', 'type', 'counterpartyName', 'amountKobo', 'status', 'reference']} />
        <Pager page={page} set={setPage} total={tx?.total} size={LIMIT} />
      </section>
    </AppShell>
  )
}

function Fund() {
  const [amount, setAmount] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const submit = async e => {
    e.preventDefault(); setError('')
    const amountKobo = toKobo(amount)
    if (!amountKobo) return setError('Enter an amount like 5000 or 5000.50')
    setBusy(true)
    try {
      const r = await api('/funding/initialize', { method: 'POST', body: { amountKobo } })
      window.location.assign(r.authorizationUrl)
    } catch (err) { setError(err.message); setBusy(false) }
  }
  return (<form className="card stack" onSubmit={submit}><h2>Fund wallet</h2>
    <label>Amount (₦)<input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
    {error && <p className="alert bad">{error}</p>}
    <button className="btn" disabled={busy}>{busy ? 'Opening Paystack…' : 'Continue to Paystack'}</button>
    <small>Paystack test mode. No real money moves.</small>
  </form>)
}

function Send({ userId, frozen, onDone }) {
  const empty = { recipientEmail: '', amount: '', narration: '' }
  const [f, setF] = useState(empty), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false)
  const store = `pending-transfer-${userId}`
  const submit = async e => {
    e.preventDefault(); setMsg(null)
    const amountKobo = toKobo(f.amount)
    if (!amountKobo) return setMsg({ bad: true, text: 'Enter a valid amount.' })
    const body = { recipientEmail: f.recipientEmail.trim(), amountKobo, narration: f.narration.trim() }
    const sig = JSON.stringify(body)
    // Same details reuse the same key, even after a reload; changed details get a new one
    let pending = JSON.parse(sessionStorage.getItem(store) || 'null')
    if (pending?.sig !== sig) pending = { sig, key: crypto.randomUUID() }
    sessionStorage.setItem(store, JSON.stringify(pending))
    setBusy(true)
    try {
      const r = await api('/transfers', { method: 'POST', body, headers: { 'Idempotency-Key': pending.key } })
      sessionStorage.removeItem(store); setF(empty)
      setMsg({ text: `Sent ${naira(r.transaction.amountKobo)}. Reference: ${r.transaction.reference}` }); onDone()
    } catch (err) {
      if (err.code === 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_BODY') sessionStorage.removeItem(store)
      const unsure = err.code === 'NETWORK' || err.status >= 500
      setMsg({ bad: true, text: unsure ? `${err.message} To retry safely, press Send again without changing anything.` : err.message })
    } finally { setBusy(false) }
  }
  const field = (k, label, props) => <label>{label}<input value={f[k]} disabled={busy} onChange={e => setF({ ...f, [k]: e.target.value })} {...props} /></label>
  return (<form className="card stack" onSubmit={submit}><h2>Send money</h2>
    {field('recipientEmail', 'Recipient email', { type: 'email', required: true })}
    {field('amount', 'Amount (₦)', { inputMode: 'decimal', required: true })}
    {field('narration', 'Narration')}
    {msg && <p className={`alert ${msg.bad ? 'bad' : 'good'}`} role="status">{msg.text}</p>}
    <button className="btn" disabled={busy || frozen}>{busy ? 'Sending…' : 'Send money'}</button>
  </form>)
}
