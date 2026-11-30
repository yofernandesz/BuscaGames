#!/usr/bin/env bash
set -euo pipefail

output=.deploy/evidencias
mkdir -p "$output"
export GRAFANA_ADMIN_PASSWORD
GRAFANA_ADMIN_PASSWORD="$(openssl rand -hex 24)"
export GRAFANA_ALERT_WEBHOOK_URL=http://webhook:8080
compose=(docker compose -p buscagames -f compose.yaml -f compose.monitoring.yaml)
kind_name=buscagames
context="kind-$kind_name"
kube=(kubectl --context "$context")
ns=("${kube[@]}" -n buscagames)
cluster_created=false
compose_started=false
tunnels=()

cleanup() {
  local status=$?
  if (( status != 0 )); then
    if [[ $compose_started == true ]]; then
      "${compose[@]}" ps -a > "$output/compose-falha.txt" 2>&1 || true
      "${compose[@]}" logs --no-color grafana prometheus cadvisor >> "$output/compose-falha.txt" 2>&1 || true
    fi
    if [[ $cluster_created == true ]]; then
      "${ns[@]}" get pods,pvc,events -o wide > "$output/kubernetes-falha.txt" 2>&1 || true
      for deployment in api app grafana prometheus; do
        "${ns[@]}" logs "deployment/$deployment" --tail=80 >> "$output/kubernetes-falha.txt" 2>&1 || true
      done
    fi
  fi
  if (( ${#tunnels[@]} )); then
    kill "${tunnels[@]}" 2>/dev/null || true
  fi
  if [[ $compose_started == true ]]; then
    "${compose[@]}" down --volumes --remove-orphans || true
  fi
  if [[ $cluster_created == true ]]; then
    kind delete cluster --name "$kind_name" || true
  fi
}
trap cleanup EXIT

retry() {
  local attempts=$1
  shift
  for ((attempt=1; attempt<=attempts; attempt++)); do
    if "$@"; then return 0; fi
    sleep 3
  done
  return 1
}

if [[ -n $(docker ps -aq --filter label=com.docker.compose.project=buscagames) ]] ||
   [[ -n $(docker volume ls -q --filter label=com.docker.compose.project=buscagames) ]]; then
  echo "A execução de evidências exige um projeto Compose buscagames descartável." >&2
  exit 1
fi
if kind get clusters | grep -Fxq "$kind_name"; then
  echo "Já existe um cluster kind chamado $kind_name." >&2
  exit 1
fi

"${compose[@]}" config --quiet
"${compose[@]}" run --rm --no-deps --entrypoint /bin/promtool prometheus check config /etc/prometheus/prometheus.yml
docker run --rm --entrypoint /bin/promtool -v "$PWD/deploy/prometheus/kubernetes.yml:/etc/prometheus/prometheus.yml:ro" prom/prometheus:v3.15.1 check config --syntax-only /etc/prometheus/prometheus.yml
compose_started=true
"${compose[@]}" up -d --build --wait --wait-timeout 180
"${compose[@]}" ps > "$output/compose.txt"
compose_metrics() {
  "${compose[@]}" exec -T prometheus wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=container_memory_working_set_bytes%7Bworkload%3D%22api%22%7D' |
    jq -e '.data.result | length > 0' > /dev/null
}
retry 30 compose_metrics
curl -fsS http://127.0.0.1:8080/api/health | jq -e '.ok'
test "$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/metrics)" = 404
"${compose[@]}" down --volumes --remove-orphans
compose_started=false

kind create cluster --name "$kind_name" --config deploy/kind.yml --wait 120s
cluster_created=true
kind load docker-image --name "$kind_name" buscagames:1.0 buscagames-api:1.0
"${kube[@]}" create namespace buscagames
"${ns[@]}" create secret generic grafana \
  --from-literal=admin-password="$GRAFANA_ADMIN_PASSWORD" \
  --from-literal=webhook-url="$GRAFANA_ALERT_WEBHOOK_URL"
"${ns[@]}" run webhook --image=node:24-alpine --port=8080 --expose --command -- node -e '
  const { createServer } = require("node:http");
  createServer(async (req, res) => {
    try {
      const parts = [];
      for await (const part of req) parts.push(part);
      const { status, alerts } = JSON.parse(Buffer.concat(parts));
      console.log(JSON.stringify({ status, alerts: alerts.map(({ labels }) => labels.alertname) }));
      res.writeHead(204).end();
    } catch {
      res.writeHead(400).end();
    }
  }).listen(8080);
'
"${kube[@]}" apply --dry-run=server -k deploy > "$output/validacao-manifestos.txt"
"${kube[@]}" apply -k deploy
for deployment in app api prometheus grafana; do
  "${ns[@]}" rollout status "deployment/$deployment" --timeout=240s
done

"${ns[@]}" port-forward service/app 8080:8080 > "$output/tunel-app.log" 2>&1 &
tunnels+=("$!")
"${ns[@]}" port-forward service/grafana 3000:3000 > "$output/tunel-grafana.log" 2>&1 &
tunnels+=("$!")
"${ns[@]}" port-forward service/prometheus 9090:9090 > "$output/tunel-prometheus.log" 2>&1 &
tunnels+=("$!")
retry 30 curl -fsS http://127.0.0.1:8080/api/health
retry 30 curl -fsS http://127.0.0.1:3000/api/health
retry 30 curl -fsS http://127.0.0.1:9090/-/ready

{
  "${kube[@]}" cluster-info
  "${kube[@]}" get nodes -o wide
} | tee "$output/cluster.txt"
{
  "${ns[@]}" get deployments,pods,services,pvc
  "${ns[@]}" get deployments -o custom-columns='DEPLOYMENT:.metadata.name,IMAGENS:.spec.template.spec.containers[*].image'
} | tee "$output/deployment.txt"

for ((second=0; second<35; second++)); do
  for limit in 1 6 12; do
    curl -fsS "http://127.0.0.1:8080/api/games?limit=$limit" > /dev/null
  done
  sleep 1
done

metric() {
  curl -fsSG --data-urlencode "query=$1" http://127.0.0.1:9090/api/v1/query |
    jq -e '.data.result | any((.value[1] | tonumber) > 0)'
}
retry 20 metric 'min(up{job="buscagames-api"})'
retry 20 metric 'sum(rate(container_cpu_usage_seconds_total{job="containers",workload="api"}[2m]))'
retry 20 metric 'sum(container_memory_working_set_bytes{job="containers",workload="api"})'
retry 20 metric 'sum(buscagames_http_requests_total{status_class="2xx"})'
node deploy/evidence/screenshots.cjs "$output" dashboard
node deploy/evidence/screenshots.cjs "$output" kubernetes

# Interrompe apenas a API do cluster descartável para provar a entrega do alerta.
"${ns[@]}" scale deployment/api --replicas=0
alert_received() {
  "${ns[@]}" logs pod/webhook |
    jq -es 'any(.[]; .status == "firing" and (.alerts | index("API indisponível")) != null)'
}
retry 60 alert_received
"${ns[@]}" logs pod/webhook | tee "$output/webhook.txt"
node deploy/evidence/screenshots.cjs "$output" alert
"${ns[@]}" scale deployment/api --replicas=1
"${ns[@]}" rollout status deployment/api --timeout=180s
