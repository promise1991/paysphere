# PaySphere Proof Checklist

## Now (cluster down, free)
- [ ] Merged PRs list, both repos
- [ ] Green CI run (Gitleaks + Trivy + build matrix)
- [ ] Green infra plan check on a PR

## Spin-up day (in order, before destroy)
- [ ] 1. Infra apply green in GitHub Actions / terminal apply complete
- [ ] 2. kubectl get nodes Ready + Karpenter node joins under load
- [ ] 3. kubectl get pods -A all Running (app, Postgres, ingress, cert-manager, External Secrets, Velero, monitoring)
- [ ] 4. CD pipeline green + ECR images pushed
- [ ] 5. VIDEO: https://paysphere.promiseopah.name.ng padlock, register, fund wallet, transfer, transaction history
- [ ] 6. Grafana dashboard + Loki logs + HPA scaling (kubectl get hpa -w)
- [ ] 7. Velero backup Completed (velero backup get)
- [ ] 8. Postgres PVC Bound on gp3 (kubectl get pvc -n payspherens)

## After destroy
- [ ] terraform destroy complete + empty EKS list (cost control proof)

Save screenshots to docs/screenshots/ with numbered names.
