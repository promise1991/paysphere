require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();
app.use(express.json());
const PORT = process.env.AUTH_PORT || 3001;

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });
}
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'No token' } });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } }); }
}

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'auth-service' }));

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || password.length < 8)
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'name, email, password (min 8 chars) required' } });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hash = await bcrypt.hash(password, 10);
    const u = await client.query(
      'INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email,role',
      [name, email.toLowerCase(), hash]);
    const user = u.rows[0];
    const w = await client.query(
      'INSERT INTO wallets (user_id) VALUES ($1) RETURNING id,balance_kobo,status',
      [user.id]);
    await client.query('COMMIT');
    const wallet = { id: w.rows[0].id, balanceKobo: Number(w.rows[0].balance_kobo), status: w.rows[0].status };
    res.status(201).json({ user, wallet, token: signToken(user) });
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.code === '23505') return res.status(409).json({ error: { code: 'EMAIL_EXISTS', message: 'Email already registered' } });
    console.error(e); res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong' } });
  } finally { client.release(); }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: { code: 'VALIDATION', message: 'email and password required' } });
  const r = await pool.query('SELECT id,name,email,role,password_hash FROM users WHERE email=$1', [email.toLowerCase()]);
  const user = r.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
  delete user.password_hash;
  res.json({ user, token: signToken(user) });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const r = await pool.query(
    `SELECT u.id,u.name,u.email,u.role,w.id AS wallet_id,w.balance_kobo,w.status
     FROM users u JOIN wallets w ON w.user_id=u.id WHERE u.id=$1`, [req.user.sub]);
  if (!r.rows[0]) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
  const row = r.rows[0];
  res.json({ user: { id: row.id, name: row.name, email: row.email, role: row.role },
             wallet: { id: row.wallet_id, balanceKobo: Number(row.balance_kobo), status: row.status } });
});

app.listen(PORT, () => console.log(`auth-service listening on ${PORT}`));
