#!/usr/bin/env bash
set -euo pipefail
# Required env: CLUSTER_NAME KARPENTER_IRSA_ARN KARPENTER_QUEUE EXTERNAL_SECRETS_ROLE_ARN VELERO_ROLE_ARN VELERO_BUCKET AWS_REGION
: "${CLUSTER_NAME:?}" "${KARPENTER_IRSA_ARN:?}" "${KARPENTER_QUEUE:?}"
: "${EXTERNAL_SECRETS_ROLE_ARN:?}" "${VELERO_ROLE_ARN:?}" "${VELERO_BUCKET:?}" "${AWS_REGION:=eu-north-1}"

helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo add metrics-server https://kubernetes-sigs.github.io/metrics-server
helm repo add external-secrets https://charts.external-secrets.io
helm repo add vmware-tanzu https://vmware-tanzu.github.io/helm-charts
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add grafana https://grafana.github.io/helm-charts
helm repo add jetstack https://charts.jetstack.io
helm repo add kyverno https://kyverno.github.io/kyverno/
helm repo update

helm upgrade --install ingress-nginx ingress-nginx/ingress-nginx -n ingress-nginx --create-namespace \
  --set controller.service.type=LoadBalancer \
  --set-string controller.service.annotations."service\.beta\.kubernetes\.io/aws-load-balancer-type"=nlb \
  --wait --timeout 5m

helm upgrade --install cert-manager jetstack/cert-manager -n cert-manager --create-namespace \
  --set crds.enabled=true --wait --timeout 5m
kubectl apply -f k8s/platform/cluster-issuer.yaml

helm upgrade --install metrics-server metrics-server/metrics-server -n kube-system --wait

helm upgrade --install external-secrets external-secrets/external-secrets -n external-secrets --create-namespace \
  --set installCRDs=true \
  --set serviceAccount.annotations."eks\.amazonaws\.com/role-arn"="$EXTERNAL_SECRETS_ROLE_ARN" \
  --wait --timeout 5m

kubectl apply -f - <<YAML
apiVersion: external-secrets.io/v1
kind: ClusterSecretStore
metadata:
  name: aws-secrets-manager
spec:
  provider:
    aws:
      service: SecretsManager
      region: $AWS_REGION
      auth:
        jwt:
          serviceAccountRef:
            name: external-secrets
            namespace: external-secrets
YAML

helm upgrade --install karpenter oci://public.ecr.aws/karpenter/karpenter -n kube-system \
  --set settings.clusterName="$CLUSTER_NAME" \
  --set settings.interruptionQueue="$KARPENTER_QUEUE" \
  --set serviceAccount.annotations."eks\.amazonaws\.com/role-arn"="$KARPENTER_IRSA_ARN" \
  --wait --timeout 5m
kubectl apply -f k8s/platform/karpenter-nodepool.yaml
helm upgrade --install velero vmware-tanzu/velero -n velero --create-namespace \
  --set-file credentials.secretContents.cloud=/dev/null \
  --set credentials.useSecret=false \
  --set serviceAccount.server.annotations."eks\.amazonaws\.com/role-arn"="$VELERO_ROLE_ARN" \
  --set configuration.backupStorageLocation[0].provider=aws \
  --set configuration.backupStorageLocation[0].bucket="$VELERO_BUCKET" \
  --set configuration.backupStorageLocation[0].config.region="$AWS_REGION" \
  --set configuration.volumeSnapshotLocation[0].provider=aws \
  --set configuration.volumeSnapshotLocation[0].config.region="$AWS_REGION" \
  --set initContainers[0].name=velero-plugin-for-aws \
  --set initContainers[0].image=velero/velero-plugin-for-aws:v1.11.0 \
  --set initContainers[0].volumeMounts[0].mountPath=/target \
  --set initContainers[0].volumeMounts[0].name=plugins \
  --set schedules.daily.schedule="0 2 * * *" \
  --set schedules.daily.template.ttl=168h \
  --set schedules.daily.template.includedNamespaces[0]=payspherens \
  --wait --timeout 5m

helm upgrade --install kube-prometheus-stack prometheus-community/kube-prometheus-stack -n monitoring --create-namespace \
  -f k8s/platform/kube-prometheus-values.yaml --wait --timeout 10m

helm upgrade --install loki grafana/loki -n monitoring \
  -f k8s/platform/loki-values.yaml --wait --timeout 5m
helm upgrade --install promtail grafana/promtail -n monitoring \
  --set config.clients[0].url=http://loki:3100/loki/api/v1/push --wait --timeout 5m

helm upgrade --install kyverno kyverno/kyverno -n kyverno --create-namespace --wait --timeout 5m
kubectl apply -f k8s/platform/kyverno-policies.yaml

helm upgrade --install blackbox-exporter prometheus-community/prometheus-blackbox-exporter -n monitoring -f k8s/platform/blackbox-values.yaml --wait --timeout 5m

echo "platform done"
