# PaySphere - Fintech Wallet Platform (Plan)

Wallet balance, money transfer, transaction history, staff dashboard.
Prove money-safe engineering: idempotency, double-entry ledger, no lost money on failure.
Domain: paysphere.promiseopah.name.ng (domain expires May 2027, use for every project)

## 1. Scope (MVP = smallest working version that proves the idea)
Inside: register/login JWT, wallet auto-create balance 0, fund via Paystack TEST mode
+ webhook verification, wallet-to-wallet transfer, transaction history, idempotency,
double-entry ledger, no negative balance, user dashboard, staff dashboard
(admin role: overview, users, wallets, transactions, ledger audit, freeze/unfreeze wallet).
Outside: live real money (Phase 2 optional: 100 naira live funding to own wallet only),
bank payout (needs Paystack business verification/compliance), KYC/BVN, card, loans,
savings, bills, multi-currency (NGN only), admin balance edit (never direct;
adjustment only as ledger entry with reason).

## 2. Architecture (6 services)
frontend (user + /admin), api-gateway (JWT + role check, rate limit),
auth-service (register/login, role user|admin), wallet-service (wallet, balance, ledger),
transaction-service (transfer, idempotency, Paystack funding/webhook),
notification-service (RabbitMQ events).
Data: PostgreSQL (money, ACID), Redis (idempotency/lock), RabbitMQ (notifications).

## 3. Money rules
Integer kobo only (NGN 1,000 = 100000), never float. Ledger is source of truth.
Transfer = one DB transaction: debit + credit + 2 ledger entries, or none.
Idempotency key per transfer/funding; duplicate returns original result, no second debit.

## 4. Failure cases to prove
Double-click transfer, same idempotency key twice, insufficient balance,
kill transaction-service mid-transfer, duplicate Paystack webhook,
concurrent transfers from same wallet (no negative balance).

## 5. Data model
users (role), wallets (status active|frozen), transactions, ledger_entries, idempotency_keys.

## 6. Frontend
API contract agreed BEFORE frontend generation (Claude generates UI from contract).
frontend/ in app repo, VITE_API_URL=/api, Paystack public test key only in frontend,
secret key backend only, never commit keys.

## 7. DevOps from day 1
Repos: paysphere (app) + paysphere-infra (Terraform). CI Gitleaks + Trivy from first PR.
No AWS account ID anywhere: vars.AWS_ACCOUNT_ID. CD guard DEPLOY_ENABLED.
Branch flow feature -> staging -> production. Minikube first, EKS final proof only, destroy after.

## 8. Domain / TLS
paysphere.promiseopah.name.ng, frontend /, API /api, cert-manager + Lets Encrypt.
DNS only while EKS live, remove after destroy. Local: paysphere.local.

## 9. Proof checklist (capture as we build, docs/screenshots/ numbered, blur check)
Idempotent double transfer one debit, ledger debit=credit, insufficient funds reject,
Paystack test funding + webhook, concurrent transfer no negative balance, admin freeze wallet,
pods running, CI/CD green, Grafana/Loki, destroy + cost cleanup.

## 10. Milestones
M1 plan+repo+CI skeleton, M2 auth+wallet, M3 transfer+ledger+idempotency,
M4 Paystack test funding, M5 frontend (user+admin), M6 Minikube Helm+observability,
M7 EKS proof+domain+TLS then destroy.
