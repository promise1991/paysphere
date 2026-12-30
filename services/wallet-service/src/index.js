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


function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin')
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Admin only' } });
  next();
}

app.get('/api/admin/overview', requireAuth, requireAdmin, async (req, res) => {
  const r = await pool.query(`
    SELECT (SELECT COUNT(*)::int FROM users) AS total_users,
           (SELECT COUNT(*)::int FROM wallets) AS total_wallets,
           (SELECT COALESCE(SUM(balance_kobo),0)::bigint FROM wallets) AS total_balance,
           (SELECT COUNT(*)::int FROM transactions WHERE created_at::date=CURRENT_DATE) AS tx_today,
           (SELECT COUNT(*)::int FROM transactions WHERE created_at::date=CURRENT_DATE AND status='failed') AS failed_today`);
  const o = r.rows[0];
  res.json({ totalUsers: o.total_users, totalWallets: o.total_wallets,
    totalBalanceKobo: Number(o.total_balance), transactionsToday: o.tx_today, failedToday: o.failed_today });
});

app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
  const search = req.query.search || '';
  const r = await pool.query(
    `SELECT u.id,u.name,u.email,u.role,u.created_at,w.id AS wallet_id,w.status,w.balance_kobo
     FROM users u JOIN wallets w ON w.user_id=u.id
     WHERE u.email ILIKE $1 OR u.name ILIKE $1 ORDER BY u.created_at DESC LIMIT 50`,
    ['%' + search + '%']);
  res.json({ users: r.rows.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role,
    walletId: u.wallet_id, walletStatus: u.status, balanceKobo: Number(u.balance_kobo), createdAt: u.created_at })),
    total: r.rows.length });
});

app.get('/api/admin/transactions', requireAuth, requireAdmin, async (req, res) => {
  const r = await pool.query(
    `SELECT id,reference,type,amount_kobo,status,created_at FROM transactions
     ORDER BY created_at DESC LIMIT 50`);
  res.json({ transactions: r.rows.map(t => ({ id: t.id, reference: t.reference, type: t.type,
    amountKobo: Number(t.amount_kobo), status: t.status, createdAt: t.created_at })), total: r.rows.length });
});

app.get('/api/admin/ledger/audit', requireAuth, requireAdmin, async (req, res) => {
  const r = await pool.query(
    `SELECT direction, COALESCE(SUM(amount_kobo),0)::bigint AS total
     FROM ledger_entries GROUP BY direction`);
  const debit = Number((r.rows.find(x => x.direction === 'debit') || {}).total || 0);
  const credit = Number((r.rows.find(x => x.direction === 'credit') || {}).total || 0);
  // Funding credits are external money in, so credit = debit + total funded
  const funded = await pool.query(
    "SELECT COALESCE(SUM(amount_kobo),0)::bigint AS total FROM transactions WHERE type='fund' AND status='completed'");
  const totalFunded = Number(funded.rows[0].total);
  res.json({ totalDebitsKobo: debit, totalCreditsKobo: credit, totalFundedKobo: totalFunded,
    balanced: credit === debit + totalFunded });
});

async function setWalletStatus(req, res, status) {
  if (!req.body || !req.body.reason)
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'reason required' } });
  const r = await pool.query(
    'UPDATE wallets SET status=$1 WHERE id=$2 RETURNING id,status,balance_kobo', [status, req.params.walletId]);
  if (!r.rows[0]) return res.status(404).json({ error: { code: 'WALLET_NOT_FOUND', message: 'Wallet not found' } });
  console.log(`admin ${req.user.sub} ${status} wallet ${req.params.walletId}: ${req.body.reason}`);
  res.json({ wallet: { id: r.rows[0].id, status: r.rows[0].status, balanceKobo: Number(r.rows[0].balance_kobo) } });
}
app.post('/api/admin/wallets/:walletId/freeze', requireAuth, requireAdmin, (req, res) => setWalletStatus(req, res, 'frozen'));
app.post('/api/admin/wallets/:walletId/unfreeze', requireAuth, requireAdmin, (req, res) => setWalletStatus(req, res, 'active'));

app.listen(PORT, () => console.log(`wallet-service listening on ${PORT}`));
