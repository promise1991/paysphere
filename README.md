# PaySphere - Fintech Wallet Platform

> A wallet where money cannot disappear: every transfer is idempotent,
> double-entry, and atomic, running on EKS with full DevSecOps pipelines.

Wallet balance, money transfer, transaction history, and a staff dashboard.
Built to prove money-safe engineering on production-grade infrastructure:
Terraform, EKS, Karpenter, Helm, and OIDC-based CI/CD with no static keys.

## Money rules
- **Idempotency**: same transfer request twice = one debit only
- **Double-entry ledger**: every debit has a matching credit
- **Atomic transfers**: debit, credit, and ledger entries succeed together or not at all
- **Integer kobo only**, never float
- **No negative balance**, even under concurrent transfers
- **Staff dashboard**: monitor and freeze wallets, no direct balance edit

## Architecture

```mermaid
flowchart TB
  User -->|HTTPS| NLB[Load Balancer]
  NLB --> Ingress[ingress-nginx + cert-manager TLS]
  Ingress --> FE[frontend]
  FE --> GW[api-gateway]
  GW --> Auth[auth-service]
  GW --> Wallet[wallet-service]
  GW --> Tx[transaction-service]
  Auth --> PG[(PostgreSQL on gp3)]
  Wallet --> PG
  Tx --> PG
  Wallet --> Redis[(Redis idempotency)]
  Tx --> MQ[RabbitMQ events]
  MQ --> Notify[notification-service]
  ESO[External Secrets] -->|IRSA| SM[Secrets Manager]
  Velero -->|IRSA| S3[S3 backups]
  Prom[Prometheus + Grafana + Loki] -.-> GW
  Karpenter -.->|spot and on-demand nodes| GW
```

Six services: frontend, api-gateway, auth, wallet, transaction, notification.
PostgreSQL stores money data, Redis supports idempotency, RabbitMQ carries events.
Domain: paysphere.promiseopah.name.ng

## Platform
| Area | Implementation |
|---|---|
| Infra as code | Terraform, S3 remote state + DynamoDB lock, separate infra repo |
| Compute | EKS 1.33, private nodes + NAT, Karpenter spot and on-demand |
| Scaling | HPA on all 6 services, CPU 70%, 1 to 3 replicas |
| Storage | PostgreSQL PVC on gp3 via EBS CSI addon with IRSA |
| Secrets | Secrets Manager + External Secrets Operator with IRSA |
| TLS | cert-manager + Lets Encrypt |
| Backup | Velero daily schedule to S3 with SSE-KMS, 30 day expiry |
| Observability | Prometheus, Grafana, Loki + Promtail, CPU and crashloop alerts |
| Security | NetworkPolicies, non-root pods, Trivy + Gitleaks, least-privilege IAM |

## Pipelines
- **App CI**: Gitleaks, Trivy filesystem and image scans, 6-image build matrix
- **App CD**: OIDC, push images to ECR, Helm deploy to payspherens
- **Infra**: fmt, validate, Trivy IaC and plan on PR; guarded apply on main
- **IAM roles**: plan is read-only, apply is scoped, deploy is ECR + EKS only
- **Deploy guards**: DEPLOY_ENABLED and INFRA_APPLY_ENABLED prevent accidental runs while cluster is down

## Cost control
The cluster is spun up for proof, then destroyed the same day.
Everything is code, so the platform recreates from Terraform plus
scripts/install-platform.sh.

## Proof gallery
Screenshots and video go in docs/screenshots/, captured using
docs/PROOF-CHECKLIST.md before teardown.
