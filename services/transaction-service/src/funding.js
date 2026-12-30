const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('./db');
const { publish } = require('./notify');
const router = express.Router();
const err = (res, s, c, m) => res.status(s).json({ error: { code: c, message: m } });

function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return err(res, 401, 'UNAUTHORIZED', 'No token');
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { return err(res, 401, 'UNAUTHORIZED', 'Invalid or expired token'); }
}

async function creditOnce(reference) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tx = await client.query(
      "SELECT id,receiver_wallet_id,amount_kobo,status FROM transactions WHERE reference=$1 AND type='fund' FOR UPDATE",
      [reference]);
    if (!tx.rows[0]) { await client.query('ROLLBACK'); return 'not_found'; }
    if (tx.rows[0].status === 'completed') { await client.query('ROLLBACK'); return 'duplicate'; }
    await client.query('UPDATE wallets SET balance_kobo=balance_kobo+$1 WHERE id=$2',
      [tx.rows[0].amount_kobo, tx.rows[0].receiver_wallet_id]);
    await client.query(
      "INSERT INTO ledger_entries (transaction_id,wallet_id,direction,amount_kobo) VALUES ($1,$2,'credit',$3)",
      [tx.rows[0].id, tx.rows[0].receiver_wallet_id, tx.rows[0].amount_kobo]);
    await client.query("UPDATE transactions SET status='completed' WHERE id=$1", [tx.rows[0].id]);
    await client.query('COMMIT');
    publish('funding.completed', `Funding ${reference} of ${tx.rows[0].amount_kobo} kobo credited`);
    return 'credited';
  } catch (e) { try { await client.query('ROLLBACK'); } catch {} throw e; }
  finally { client.release(); }
}

// Webhook FIRST with raw body, signature check needs exact bytes Paystack sent
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const secret = process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY;
  const signature = req.headers['x-paystack-signature'];
  const expected = crypto.createHmac('sha512', secret).update(req.body).digest('hex');
  if (signature !== expected) return err(res, 401, 'INVALID_SIGNATURE', 'Invalid webhook signature');
  const event = JSON.parse(req.body.toString());
  if (event.event === 'charge.success') await creditOnce(event.data.reference);
  res.json({ received: true });
});

router.use(express.json());

router.post('/initialize', requireAuth, async (req, res) => {
  const { amountKobo } = req.body || {};
  if (!Number.isInteger(amountKobo) || amountKobo <= 0)
    return err(res, 400, 'VALIDATION', 'positive integer amountKobo required');
  const u = await pool.query(
    'SELECT u.email,w.id AS wallet_id,w.status FROM users u JOIN wallets w ON w.user_id=u.id WHERE u.id=$1',
    [req.user.sub]);
  if (u.rows[0].status === 'frozen') return err(res, 403, 'WALLET_FROZEN', 'Wallet is frozen');
  const reference = 'PS-FUND-' + crypto.randomUUID();
  await pool.query(
    "INSERT INTO transactions (reference,type,receiver_wallet_id,amount_kobo,status) VALUES ($1,'fund',$2,$3,'pending')",
    [reference, u.rows[0].wallet_id, amountKobo]);
  const r = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: u.rows[0].email, amount: amountKobo, reference,
      callback_url: (process.env.FRONTEND_URL || 'http://localhost:5173') + '/dashboard' }) });
  const data = await r.json();
  if (!data.status) {
    await pool.query("UPDATE transactions SET status='failed' WHERE reference=$1", [reference]);
    return err(res, 502, 'PAYSTACK_ERROR', data.message || 'Paystack initialize failed');
  }
  res.json({ reference, authorizationUrl: data.data.authorization_url, accessCode: data.data.access_code });
});

router.get('/verify/:reference', requireAuth, async (req, res) => {
  const r = await fetch(`https://api.paystack.co/transaction/verify/${req.params.reference}`,
    { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } });
  const data = await r.json();
  if (!data.status) return err(res, 502, 'PAYSTACK_ERROR', data.message || 'Verify failed');
  if (data.data.status === 'success') {
    const result = await creditOnce(req.params.reference);
    return res.json({ status: 'success', amountKobo: data.data.amount, credit: result });
  }
  res.json({ status: data.data.status, amountKobo: data.data.amount });
});

module.exports = router;
