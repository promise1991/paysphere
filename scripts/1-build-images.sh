#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for svc in auth-service wallet-service transaction-service notification-service api-gateway; do
  echo "==> building paysphere/$svc:dev"
  DOCKER_BUILDKIT=0 docker build -q -t "paysphere/$svc:dev" "services/$svc"
done
echo "==> building paysphere/frontend:dev"
DOCKER_BUILDKIT=0 docker build -q -t paysphere/frontend:dev frontend
docker images paysphere --format "{{.Repository}}:{{.Tag}} {{.Size}}"
