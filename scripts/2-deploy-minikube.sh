#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
NS=payspherens

echo "==> minikube"
minikube status >/dev/null 2>&1 || minikube start --cpus=4 --memory=6144
minikube addons enable ingress >/dev/null

echo "==> loading images into minikube"
for svc in auth-service wallet-service transaction-service notification-service api-gateway frontend; do
  minikube image load "paysphere/$svc:dev"
done

echo "==> namespace + secret (from .env, values never printed)"
kubectl create namespace "$NS" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
set -a; source .env; set +a
kubectl create secret generic paysphere-secrets -n "$NS" \
  --from-literal=POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  --from-literal=DATABASE_URL="postgres://paysphere:${POSTGRES_PASSWORD}@postgres:5432/paysphere" \
  --from-literal=JWT_SECRET="$JWT_SECRET" \
  --from-literal=PAYSTACK_PUBLIC_KEY="$PAYSTACK_PUBLIC_KEY" \
  --from-literal=PAYSTACK_SECRET_KEY="$PAYSTACK_SECRET_KEY" \
  --from-literal=PAYSTACK_WEBHOOK_SECRET="$PAYSTACK_WEBHOOK_SECRET" \
  --from-literal=REDIS_URL="redis://redis:6379" \
  --from-literal=RABBITMQ_URL="amqp://rabbitmq:5672" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null

echo "==> helm install/upgrade"
helm upgrade --install paysphere helm/paysphere -n "$NS"

echo "==> waiting for pods"
kubectl rollout status deployment/postgres -n "$NS" --timeout=120s
for svc in auth-service wallet-service transaction-service notification-service api-gateway frontend; do
  kubectl rollout status "deployment/$svc" -n "$NS" --timeout=180s || true
done

kubectl get pods -n "$NS"
echo
echo "Add to Windows hosts file if not there:  $(minikube ip)  paysphere.local"
echo "Then open: http://paysphere.local"
