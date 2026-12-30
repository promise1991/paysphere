# PaySphere API Contract v1
Base: /api  Auth: Authorization: Bearer <JWT>  Money: integer kobo (NGN 1,000 = 100000)
Error format: { "error": { "code": "INSUFFICIENT_FUNDS", "message": "..." } }

## Auth
POST /api/auth/register  { name, email, password }
  -> 201 { user: { id, name, email, role }, wallet: { id, balanceKobo: 0, status: "active" }, token }
POST /api/auth/login     { email, password }
  -> 200 { user, token }
GET  /api/auth/me        -> 200 { user, wallet }

## Wallet (user)
GET  /api/wallet                 -> { wallet: { id, balanceKobo, status, currency: "NGN" } }
GET  /api/wallet/transactions?page=1&limit=20
  -> { transactions: [ { id, type: "fund|transfer_in|transfer_out", amountKobo,
       counterpartyName, reference, status, createdAt } ], total, page }

## Transfer (user)
POST /api/transfers
  Headers: Idempotency-Key: <uuid per NEW transfer; reuse SAME key when retrying same transfer unchanged>
  Body: { recipientEmail, amountKobo, narration }
  -> 201 { transaction: { id, reference, amountKobo, status: "completed", createdAt },
           wallet: { balanceKobo } }
  Errors: 400 INSUFFICIENT_FUNDS | 404 RECIPIENT_NOT_FOUND | 403 WALLET_FROZEN
          422 SELF_TRANSFER | 409 IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_BODY
  Same Idempotency-Key + same body again -> 200 original transaction, no second debit.

## Funding - Paystack TEST mode
POST /api/funding/initialize { amountKobo }
  -> 200 { reference, authorizationUrl, accessCode }   (frontend opens Paystack checkout)
POST /api/funding/webhook   (Paystack server only, x-paystack-signature verified,
                             charge.success credits wallet once per reference)
GET  /api/funding/verify/:reference -> { status: "success|pending|failed", amountKobo, credit: "credited|duplicate" }
  After checkout Paystack redirects browser to FRONTEND_URL/dashboard?reference=<reference>&trxref=<reference>
  Dashboard must detect ?reference= on load, call verify, then clear the query param.

## Admin / Staff (role=admin only, else 403)
GET  /api/admin/overview
  -> { totalUsers, totalWallets, totalBalanceKobo, transactionsToday, failedToday }
GET  /api/admin/users?search=&page=1
  -> { users: [ { id, name, email, role, walletId, walletStatus, balanceKobo, createdAt } ], total }
GET  /api/admin/transactions?status=&type=&page=1
  -> { transactions: [ ... ], total }
GET  /api/admin/ledger/audit
  -> { totalDebitsKobo, totalCreditsKobo, totalFundedKobo, balanced: true }
POST /api/admin/wallets/:walletId/freeze    { reason } -> { wallet }
POST /api/admin/wallets/:walletId/unfreeze  { reason } -> { wallet }
  No admin balance-edit endpoint exists. By design.

## Health (every service)
GET /health -> { status: "ok", service: "<name>" }
