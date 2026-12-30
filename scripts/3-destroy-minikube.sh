#!/usr/bin/env bash
set -euo pipefail
helm uninstall paysphere -n payspherens || true
kubectl delete namespace payspherens --ignore-not-found
echo "PaySphere removed from Minikube. Cluster still running: minikube stop to save RAM."
