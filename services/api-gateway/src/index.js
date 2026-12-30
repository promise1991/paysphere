require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { createProxyMiddleware } = require('http-proxy-middleware');
const app = express();
const PORT = process.env.GATEWAY_PORT || 3000;

app.use(cors());
app.use(rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'api-gateway' }));

const proxy = (target) => createProxyMiddleware({ target, changeOrigin: true, pathRewrite: (path, req) => req.originalUrl });
app.use('/api/auth', proxy(process.env.AUTH_URL || 'http://localhost:3001'));
app.use('/api/wallet', proxy(process.env.WALLET_URL || 'http://localhost:3002'));
app.use('/api/admin', proxy(process.env.WALLET_URL || 'http://localhost:3002'));
app.use('/api/transfers', proxy(process.env.TRANSACTION_URL || 'http://localhost:3003'));
app.use('/api/funding', proxy(process.env.TRANSACTION_URL || 'http://localhost:3003'));

app.listen(PORT, () => console.log(`api-gateway listening on ${PORT}`));
