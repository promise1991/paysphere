require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('./db');
const app = express();
app.use(express.json());
const PORT = process.env.WALLET_PORT || 3002;

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'No token' } });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } }); }
}

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'wallet-service' }));

app.get('/api/wallet', requireAuth, async (req, res) => {
  const r = await pool.query('SELECT id,balance_kobo,status,currency FROM wallets WHERE user_id=$1', [req.user.sub]);
  if (!r.rows[0]) return res.status(404).json({ error: { code: 'WALLET_NOT_FOUND', message: 'Wallet not found' } });
  const w = r.rows[0];
  res.json({ wallet: { id: w.id, balanceKobo: Number(w.balance_kobo), status: w.status, currency: w.currency } });
});

app.get('/api/wallet/transactions', requireAuth, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const me = await pool.query('SELECT id FROM wallets WHERE user_id=$1', [req.user.sub]);
  if (!me.rows[0]) return res.status(404).json({ error: { code: 'WALLET_NOT_FOUND', message: 'Wallet not found' } });
  const myWallet = me.rows[0].id;
  const total = await pool.query(
    'SELECT COUNT(*)::int AS c FROM transactions WHERE sender_wallet_id=$1 OR receiver_wallet_id=$1', [myWallet]);
  const r = await pool.query(
    `SELECT t.id,t.reference,t.type,t.amount_kobo,t.status,t.created_at,t.sender_wallet_id,
            CASE WHEN t.type='fund' THEN 'Paystack funding'
                 WHEN t.sender_wallet_id=$1 THEN ru.name ELSE su.name END AS counterparty_name
     FROM transactions t
     LEFT JOIN wallets sw ON sw.id=t.sender_wallet_id LEFT JOIN users su ON su.id=sw.user_id
     LEFT JOIN wallets rw ON rw.id=t.receiver_wallet_id LEFT JOIN users ru ON ru.id=rw.user_id
     WHERE t.sender_wallet_id=$1 OR t.receiver_wallet_id=$1
     ORDER BY t.created_at DESC LIMIT $2 OFFSET $3`,
    [myWallet, limit, (page - 1) * limit]);
  const transactions = r.rows.map(t => ({
    id: t.id, reference: t.reference,
    type: t.type === 'fund' ? 'fund' : (t.sender_wallet_id === myWallet ? 'transfer_out' : 'transfer_in'),
    amountKobo: Number(t.amount_kobo), counterpartyName: t.counterparty_name,
    status: t.status, createdAt: t.created_at }));
  res.json({ transactions, total: total.rows[0].c, page });
});

app.listen(PORT, () => console.log(`wallet-service listening on ${PORT}`));
