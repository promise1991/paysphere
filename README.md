# PaySphere - Fintech Wallet Platform

> Status: In development. Plan first, proof as we build. See [PLAN.md](PLAN.md).

Wallet balance, money transfer, transaction history, and a staff dashboard -
built to prove money-safe engineering: idempotency, double-entry ledger,
and no lost money when things fail.

## What it will prove
- Same transfer request twice = one debit only (idempotency)
- Every debit has a matching credit (double-entry ledger, auditable)
- No negative balance, even under concurrent transfers
- Paystack test-mode funding with webhook verification
- Staff dashboard: monitor users/transactions, freeze wallet, no direct balance edit

## Architecture
6 services: frontend, api-gateway, auth, wallet, transaction, notification.
PostgreSQL (money), Redis (idempotency), RabbitMQ (events).
Domain: paysphere.promiseopah.name.ng

## Money rules
Integer kobo only, never float. Ledger is source of truth.
Transfer is one DB transaction: debit + credit + ledger entries, or none.

## Proof gallery
Screenshots added to docs/screenshots/ as each milestone is proven.
