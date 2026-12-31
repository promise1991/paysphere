require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('./db');
const { publish } = require('./notify');
const app = express();
app.use('/api/funding', require('./funding'));
app.use(express.json());
const PORT = process.env.TRANSACTION_PORT || 3003;

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'No token' } });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } }); }
}
const err = (res, status, code, message) => res.status(status).json({ error: { code, message } });

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'transaction-service' }));

app.post('/api/transfers', requireAuth, async (req, res) => {
  const idemKey = req.headers['idempotency-key'];
  if (!idemKey) return err(res, 400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header required');
  const { recipientEmail, amountKobo, narration } = req.body || {};
  if (!recipientEmail || !Number.isInteger(amountKobo) || amountKobo <= 0)
    return err(res, 400, 'VALIDATION', 'recipientEmail and positive integer amountKobo required');
  const requestHash = crypto.createHash('sha256')
    .update(JSON.stringify({ recipientEmail: recipientEmail.toLowerCase(), amountKobo, narration: narration || '' })).digest('hex');

  const client = await pool.connect();
  try {
    // Idempotency: same key before?
    const seen = await client.query(
      `SELECT ik.request_hash, t.id,t.reference,t.amount_kobo,t.status,t.created_at
       FROM idempotency_keys ik LEFT JOIN transactions t ON t.id=ik.transaction_id
       WHERE ik.user_id=$1 AND ik.key=$2`, [req.user.sub, idemKey]);
    if (seen.rows[0]) {
      if (seen.rows[0].request_hash !== requestHash)
        return err(res, 409, 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_BODY', 'Key already used with different request');
      const t = seen.rows[0];
      return res.status(200).json({ transaction: { id: t.id, reference: t.reference,
        amountKobo: Number(t.amount_kobo), status: t.status, createdAt: t.created_at }, duplicate: true });
    }

    const senderQ = await client.query('SELECT id FROM wallets WHERE user_id=$1', [req.user.sub]);
    const receiverQ = await client.query(
      'SELECT w.id, u.id AS user_id FROM wallets w JOIN users u ON u.id=w.user_id WHERE u.email=$1',
      [recipientEmail.toLowerCase()]);
    if (!receiverQ.rows[0]) return err(res, 404, 'RECIPIENT_NOT_FOUND', 'Recipient not found');
    if (receiverQ.rows[0].user_id === req.user.sub) return err(res, 422, 'SELF_TRANSFER', 'Cannot transfer to yourself');
    const senderId = senderQ.rows[0].id, receiverId = receiverQ.rows[0].id;

    await client.query('BEGIN');
    // Lock both rows in id order: queue, no double-spend, no deadlock
    const locked = await client.query(
      'SELECT id,balance_kobo,status FROM wallets WHERE id IN ($1,$2) ORDER BY id FOR UPDATE',
      [senderId, receiverId]);
    const sender = locked.rows.find(w => w.id === senderId);
    if (sender.status === 'frozen') { await client.query('ROLLBACK'); return err(res, 403, 'WALLET_FROZEN', 'Wallet is frozen'); }
    if (Number(sender.balance_kobo) < amountKobo) { await client.query('ROLLBACK'); return err(res, 400, 'INSUFFICIENT_FUNDS', 'Insufficient funds'); }

    const reference = 'PS-' + crypto.randomUUID();
    await client.query('UPDATE wallets SET balance_kobo=balance_kobo-$1 WHERE id=$2', [amountKobo, senderId]);
    await client.query('UPDATE wallets SET balance_kobo=balance_kobo+$1 WHERE id=$2', [amountKobo, receiverId]);
    const tx = await client.query(
      `INSERT INTO transactions (reference,type,sender_wallet_id,receiver_wallet_id,amount_kobo,narration,status)
       VALUES ($1,'transfer',$2,$3,$4,$5,'completed') RETURNING id,created_at`,
      [reference, senderId, receiverId, amountKobo, narration || null]);
    await client.query(
      `INSERT INTO ledger_entries (transaction_id,wallet_id,direction,amount_kobo)
       VALUES ($1,$2,'debit',$4),($1,$3,'credit',$4)`,
      [tx.rows[0].id, senderId, receiverId, amountKobo]);
    await client.query(
      'INSERT INTO idempotency_keys (key,user_id,request_hash,transaction_id) VALUES ($1,$2,$3,$4)',
      [idemKey, req.user.sub, requestHash, tx.rows[0].id]);
    const bal = await client.query('SELECT balance_kobo FROM wallets WHERE id=$1', [senderId]);
    await client.query('COMMIT');
    publish('transfer.completed', `Transfer ${reference} of ${amountKobo} kobo completed`);
    res.status(201).json({
      transaction: { id: tx.rows[0].id, reference, amountKobo, status: 'completed', createdAt: tx.rows[0].created_at },
      wallet: { balanceKobo: Number(bal.rows[0].balance_kobo) } });
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error(e); err(res, 500, 'SERVER_ERROR', 'Something went wrong');
  } finally { client.release(); }
});

app.listen(PORT, () => console.log(`transaction-service listening on ${PORT}`));
