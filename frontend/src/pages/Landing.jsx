import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence, animate, useInView } from 'framer-motion'
import { Wallet, Send, Link2, Landmark, CreditCard, Banknote, ShieldCheck, Code2, ChevronDown } from 'lucide-react'
import { Logo, Reveal } from '../components/ui'

const products = [
  [Wallet, 'Wallets', 'A naira home for your money, with every kobo accounted for.'],
  [Send, 'Transfers', 'Pay any PaySphere user with just their email.'],
  [Link2, 'Payment Links', 'Drop a link in WhatsApp and get paid.', 1],
  [Landmark, 'Virtual Accounts', 'A dedicated account number per customer.', 1],
  [CreditCard, 'Cards', 'Naira cards with limits you set.', 1],
  [Banknote, 'Payouts', 'Run salary day in one upload.', 1],
  [ShieldCheck, 'Fraud Shield', 'Odd patterns flagged before money leaves.', 1],
  [Code2, 'Developer API', 'Build PaySphere into your own product.', 1]
]
const quotes = [
  ['Tunde Bakare', 'Logistics owner, Ikeja', 'Riders get paid before they finish parking.', 12],
  ['Chioma Eze', 'Bakery founder, Enugu', 'Reconciliation used to eat my Sunday. Not anymore.', 5],
  ['Musa Ibrahim', 'Phone dealer, Kano', 'Customers send, I see it, they carry their goods.', 33]
]
const plans = [['Starter', '₦0', ['Free wallet', 'Fund with Paystack', 'Email transfers']], ['Business', '₦5,000/mo', ['Everything in Starter', 'Priority support', 'Team access (coming soon)']], ['Scale', 'Custom', ['Volume pricing', 'Dedicated manager', 'API access (coming soon)']]]
const faqs = [
  ['How do I add money?', 'Choose Fund wallet and pay through Paystack. This demo runs in test mode.'],
  ['What if my network drops during a transfer?', 'Retry with the same details. The request carries the same key, so you are not debited twice.'],
  ['Who can I send money to?', 'Anyone with a PaySphere account, using their email address.']
]

function Count({ to, pre = '', suf = '', dec = 0 }) {
  const ref = useRef(), seen = useInView(ref, { once: true })
  const [n, setN] = useState(0)
  useEffect(() => { if (seen) { const c = animate(0, to, { duration: 1.6, onUpdate: setN }); return () => c.stop() } }, [seen, to])
  return <b ref={ref}>{pre}{n.toFixed(dec)}{suf}</b>
}

export default function Landing() {
  const [open, setOpen] = useState(0)
  return (<>
    <header className="nav"><div className="wrap row"><Logo />
      <nav className="row"><a className="hide" href="#products">Products</a><a className="hide" href="#developers">Developers</a><a className="hide" href="#pricing">Pricing</a><Link to="/login">Login</Link><Link className="btn" to="/register">Get Started</Link></nav>
    </div></header>

    <section className="mesh hero"><div className="wrap grid two">
      <Reveal><h1>Money movement, <span>built for Nigeria</span></h1>
        <p>Fund a wallet, send naira in seconds and see every transaction clearly.</p>
        <div className="row"><Link className="btn" to="/register">Create free wallet</Link><a className="btn ghost" href="#developers">See the code</a></div></Reveal>
      <motion.div className="glass mock" animate={{ y: [0, -14, 0] }} transition={{ duration: 6, repeat: Infinity }}>
        <small>Wallet balance (demo)</small><strong className="big">₦248,500.00</strong>
        <svg viewBox="0 0 300 70" aria-hidden="true"><motion.path d="M0 60 C40 55 60 30 100 40 S160 60 190 30 S260 30 300 8" fill="none" stroke="#00c48c" strokeWidth="4" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2 }} /></svg>
        {[['Ngozi A.', '−₦12,000'], ['Card funding', '+₦50,000'], ['Femi O.', '+₦8,500']].map(([a, b]) => <div className="line" key={a}><span>{a}</span><b>{b}</b></div>)}
      </motion.div>
    </div></section>

    <div className="marquee" aria-label="Demo company names"><div>{[0, 1].map(i => ['Kudu Logistics', 'ÀjọMart', 'Lekki Grocers', 'Zuma Health', 'Niger Threads', 'Eko Rides'].map(n => <span key={n + i} aria-hidden={i === 1}>{n}</span>))}</div></div>

    <section className="dark"><div className="wrap grid four counts">
      <div><Count to={2.4} dec={1} pre="₦" suf="B+" />processed</div><div><Count to={50} suf="k+" />wallets</div>
      <div><Count to={99.99} dec={2} suf="%" />uptime</div><div><Count to={120} suf="ms" />transfers</div>
    </div><p className="wrap note">Illustrative figures for a portfolio demo.</p></section>

    <section id="products" className="wrap sec"><h2>One wallet now, much more coming</h2>
      <div className="grid four">{products.map(([I, t, d, soon], i) => <Reveal key={t} delay={(i % 4) * .08} className="card lift"><span className="icon"><I /></span><h3>{t}</h3><p>{d}</p>{soon && <em>Coming soon</em>}</Reveal>)}</div>
    </section>

    <section className="wrap sec"><h2>Start in three steps</h2>
      <motion.div className="bar" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 1.2 }} />
      <div className="grid three">{[['Create your account', 'Name, email, password. Your wallet opens instantly.'], ['Fund your wallet', 'Pay securely through Paystack.'], ['Send money', 'Enter an email and amount, then send.']].map(([t, d], i) => <Reveal key={t} delay={i * .2}><span className="step">{i + 1}</span><h3>{t}</h3><p>{d}</p></Reveal>)}</div>
    </section>

    <section id="developers" className="dark sec"><div className="wrap grid two">
      <div><h2>A transfer is one request</h2><p>Integer kobo and idempotency keys, so retries are safe. Public API access is coming soon.</p></div>
      <pre><code><i>await</i> <u>fetch</u>(<s>'/api/transfers'</s>, {'{'}{'\n'}  method: <s>'POST'</s>,{'\n'}  headers: {'{'}{'\n'}    Authorization: <s>`Bearer ${'{token}'}`</s>,{'\n'}    <s>'Content-Type'</s>: <s>'application/json'</s>,{'\n'}    <s>'Idempotency-Key'</s>: key{'\n'}  {'}'},{'\n'}  body: JSON.<u>stringify</u>({'{'}{'\n'}    recipientEmail: <s>'ada@example.com'</s>,{'\n'}    amountKobo: <em>100000</em>, <q>// ₦1,000</q>{'\n'}    narration: <s>'Lunch'</s>{'\n'}  {'}'}){'\n'}{'}'})</code></pre>
    </div></section>

    <section className="wrap sec"><h2>What business owners say</h2>
      <div className="grid three">{quotes.map(([n, r, q, img]) => <Reveal key={n} className="card lift"><p>“{q}”</p><div className="row"><img className="avatar" src={`https://i.pravatar.cc/100?img=${img}`} alt="" /><span><b>{n}</b><br /><small>{r}</small></span></div></Reveal>)}</div>
      <p className="muted">Demo testimonials with placeholder photos.</p>
    </section>

    <section id="pricing" className="wrap sec"><h2>Simple pricing</h2>
      <div className="grid three">{plans.map(([n, p, list], i) => <Reveal key={n} className={`card lift ${i === 1 ? 'featured' : ''}`}><h3>{n}</h3><strong className="big">{p}</strong><ul>{list.map(x => <li key={x}>{x}</li>)}</ul><Link className="btn" to="/register">Get started</Link></Reveal>)}</div>
    </section>

    <section className="wrap sec faq"><h2>Questions</h2>{faqs.map(([q, a], i) => <div key={q}>
      <button aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>{q}<ChevronDown /></button>
      <AnimatePresence initial={false}>{open === i && <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>{a}</motion.p>}</AnimatePresence>
    </div>)}</section>

    <section className="wrap"><Reveal className="mesh cta"><h2>Your money, moving</h2><Link className="btn" to="/register">Open a wallet</Link></Reveal></section>
    <footer className="wrap grid four"><div><Logo /><p>A portfolio demo.</p></div>
      <div><b>Products</b><a href="#products">Wallets</a><a href="#products">Transfers</a></div>
      <div><b>Developers</b><a href="#developers">API example</a><a href="#pricing">Pricing</a></div>
      <div><b>Account</b><Link to="/login">Log in</Link><Link to="/register">Register</Link></div>
    </footer>
  </>)
}
