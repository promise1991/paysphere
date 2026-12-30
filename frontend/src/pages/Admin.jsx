import { useCallback, useEffect, useState } from 'react'
import { api, naira } from '../lib/api'
import { AppShell, Stat, Table, Pager } from '../components/ui'

function useGet(path) {
  const [data, setData] = useState(null), [error, setError] = useState(null)
  const load = useCallback(() => api(path).then(d => { setData(d); setError(null) }).catch(setError), [path])
  useEffect(() => { load() }, [load])
  return { data, error, load }
}
const Err = ({ e }) => e && <p className="alert bad">{e.message}</p>

function usePaged(base, key, query) {
  const [page, setPage] = useState(1), [size, setSize] = useState(0)
  const r = useGet(`${base}?${new URLSearchParams({ ...query, page })}`)
  const rows = r.data?.[key]
  useEffect(() => { if (page === 1 && rows) setSize(rows.length) }, [rows])
  return { ...r, rows, page, setPage, size }
}

export default function Admin() {
  const overview = useGet('/admin/overview'), audit = useGet('/admin/ledger/audit')
  const [search, setSearch] = useState(''), [filter, setFilter] = useState({ status: '', type: '' })
  const users = usePaged('/admin/users', 'users', { search })
  const txs = usePaged('/admin/transactions', 'transactions', Object.fromEntries(Object.entries(filter).filter(([, v]) => v)))
  const [target, setTarget] = useState(null), [reason, setReason] = useState('')
  const [actionError, setActionError] = useState(null), [busy, setBusy] = useState(false)

  if ([overview, audit, users, txs].some(r => r.error?.status === 403))
    return <AppShell title="Admin"><p className="alert bad">{(overview.error || users.error || audit.error || txs.error).message}</p></AppShell>

  const verb = target?.walletStatus === 'frozen' ? 'unfreeze' : 'freeze'
  const act = async e => {
    e.preventDefault(); setBusy(true); setActionError(null)
    try {
      await api(`/admin/wallets/${target.walletId}/${verb}`, { method: 'POST', body: { reason: reason.trim() } })
      setTarget(null); setReason(''); users.load(); overview.load()
    } catch (err) { setActionError(err) } finally { setBusy(false) }
  }
  const o = overview.data, a = audit.data
  const pick = (k, label, opts) => <label>{label}<select value={filter[k]} onChange={e => { setFilter({ ...filter, [k]: e.target.value }); txs.setPage(1) }}><option value="">All</option>{opts.map(v => <option key={v}>{v}</option>)}</select></label>

  return (
    <AppShell title="Admin">
      <Err e={overview.error} />
      <div className="grid stats">
        <Stat label="Users" value={o?.totalUsers} /><Stat label="Wallets" value={o?.totalWallets} />
        <Stat label="Total balance" value={o && naira(o.totalBalanceKobo)} />
        <Stat label="Transactions today" value={o?.transactionsToday} /><Stat label="Failed today" value={o?.failedToday} />
      </div>
      <section className="card"><h2>Ledger audit</h2><Err e={audit.error} />
        {a && <><p className={`alert ${a.balanced ? 'good' : 'bad'}`}>{a.balanced ? 'Ledger is balanced' : 'Ledger is NOT balanced. Investigate now.'}</p>
          <div className="grid three"><Stat label="Total debits" value={naira(a.totalDebitsKobo)} /><Stat label="Total credits" value={naira(a.totalCreditsKobo)} /><Stat label="Total funded" value={naira(a.totalFundedKobo)} /></div></>}
      </section>
      <section className="card"><h2>Users</h2>
        <label>Search<input value={search} onChange={e => { setSearch(e.target.value); users.setPage(1) }} /></label>
        {target && <form className="alert stack" onSubmit={act}>
          <label>Reason to {verb} {target.name}’s wallet<input required autoFocus value={reason} onChange={e => setReason(e.target.value)} /></label>
          <Err e={actionError} />
          <div className="row"><button className="btn" disabled={busy || !reason.trim()}>Confirm {verb}</button><button type="button" className="btn ghost" onClick={() => setTarget(null)}>Cancel</button></div>
        </form>}
        <Err e={users.error} />
        <Table rows={users.rows} cols={['name', 'email', 'role', 'walletStatus', 'balanceKobo', 'createdAt']}
          action={u => <button className="btn ghost" onClick={() => { setTarget(u); setReason(''); setActionError(null) }}>{u.walletStatus === 'frozen' ? 'Unfreeze' : 'Freeze'}</button>} />
        <Pager page={users.page} set={users.setPage} total={users.data?.total} size={users.size} />
      </section>
      <section className="card"><h2>Transactions</h2>
        <div className="row">{pick('status', 'Status', ['completed', 'pending', 'failed'])}{pick('type', 'Type', ['fund', 'transfer_in', 'transfer_out'])}</div>
        <Err e={txs.error} /><Table rows={txs.rows} />
        <Pager page={txs.page} set={txs.setPage} total={txs.data?.total} size={txs.size} />
      </section>
    </AppShell>
  )
}
