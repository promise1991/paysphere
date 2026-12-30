{{- define "paysphere.labels" -}}
app.kubernetes.io/part-of: paysphere
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}
{{- define "paysphere.securityContext" -}}
runAsNonRoot: true
runAsUser: 1000
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
capabilities:
  drop: ["ALL"]
{{- end }}
