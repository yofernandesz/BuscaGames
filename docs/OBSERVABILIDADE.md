# Deploy e observabilidade do BuscaGames

Os Dockerfiles da raiz e de `backend/` constroem o frontend Nginx e a API Node.js 24. O SQLite é embutido na API e usa o volume `catalog-data`. O cache de respostas também opera dentro da API. Prometheus, Grafana e cAdvisor usam imagens oficiais.

## Docker Compose

Use Docker Engine Linux com Compose v2. Preencha as duas variáveis abaixo no ambiente ou no `.env` da raiz.

- `GRAFANA_ADMIN_PASSWORD` define a senha inicial do usuário `admin`.
- `GRAFANA_ALERT_WEBHOOK_URL` recebe o JSON do Grafana via HTTP POST. A URL deve estar acessível ao container Grafana. Para um destino externo real, use HTTPS e mantenha o endereço fora do Git.

```bash
docker compose -p buscagames -f compose.yaml -f compose.monitoring.yaml up -d --build --wait
docker compose -p buscagames -f compose.yaml -f compose.monitoring.yaml ps
```

O aplicativo está em [localhost:8080](http://localhost:8080) e o dashboard em [localhost:3000](http://localhost:3000/d/buscagames/buscagames-operacao). O cAdvisor usa acesso privilegiado ao host Docker para coletar CPU e memória. O Prometheus retém as séries dos containers do projeto Compose `buscagames`.

## Kubernetes

Para um cluster local, execute a partir da raiz do projeto. O exemplo usa kind com um control plane, um worker e a StorageClass padrão do kind.

```bash
docker compose build
kind create cluster --name buscagames --config deploy/kind.yml
kind load docker-image buscagames:1.0 buscagames-api:1.0 --name buscagames
kubectl --context kind-buscagames create namespace buscagames --dry-run=client -o yaml |
  kubectl --context kind-buscagames apply -f -
kubectl --context kind-buscagames -n buscagames create secret generic grafana \
  --from-literal=admin-password="${GRAFANA_ADMIN_PASSWORD:?}" \
  --from-literal=webhook-url="${GRAFANA_ALERT_WEBHOOK_URL:?}" \
  --dry-run=client -o yaml | kubectl --context kind-buscagames apply -f -
kubectl --context kind-buscagames apply -k deploy
kubectl --context kind-buscagames -n buscagames get deployment,pod,service,pvc
```

Abra os túneis em terminais separados.

```bash
kubectl --context kind-buscagames -n buscagames port-forward service/app 8080:8080
kubectl --context kind-buscagames -n buscagames port-forward service/grafana 3000:3000
```

O Prometheus descobre os nós e coleta o cAdvisor do kubelet via servidor da API. A conta de serviço do Prometheus recebe permissão de leitura em `nodes/proxy`, que dá acesso a endpoints do kubelet. As séries armazenadas são filtradas pelo namespace `buscagames`.

Para um cluster remoto, publique as duas imagens em um registro acessível ao cluster, use referências por digest no Kustomize e configure os `imagePullSecrets` do registro, se exigidos. O cluster precisa de uma StorageClass padrão com suporte a `ReadWriteOnce`. O frontend assume o domínio DNS `cluster.local`. Se o cluster usa outro domínio, ajuste `BUSCAGAMES_API_HOST` em `deploy/app.yml`.

Antes de expor o aplicativo, configure o Ingress HTTPS do ambiente, credenciais do catálogo e integrações em um Secret `buscagames-api` e backup do PVC da API. Defina `SESSION_COOKIE_SECURE=true` e as URLs públicas e de callback no Secret. A API roda com uma réplica para preservar o SQLite e os trabalhadores de sincronização. O frontend roda com duas réplicas. Atualizações da API podem interromper o serviço brevemente durante a substituição do pod. Preserve os volumes ao atualizar e teste a restauração do banco antes de receber usuários.

## Dashboard e alertas

O Prometheus coleta o endpoint interno `/metrics` da API a cada 10 segundos. O Grafana exibe disponibilidade da coleta, volume e classes HTTP, latência p95, taxa de 5xx, CPU e memória por serviço. O Grafana envia ao webhook alertas de indisponibilidade por um minuto e de taxa 5xx acima de 5% por cinco minutos com pelo menos 20 respostas na janela de cálculo. O endpoint de métricas fica atrás do serviço interno da API. Os health checks também estão disponíveis em `/api/health`.

## Evidências

O workflow [Infraestrutura e observabilidade](../.github/workflows/observabilidade.yml) monta o Compose, verifica as métricas do cAdvisor e sobe um cluster kind descartável. Ele gera tráfego, registra o dashboard com dados reais, salva os estados do cluster e dos deployments e interrompe a API do cluster de teste para confirmar que o webhook recebeu o alerta. O artefato `evidencias-observabilidade` reúne os PNGs, as saídas de `kubectl` e o log do webhook.

O artefato `buscagames-imagens-docker` contém as duas imagens verificadas. Extraia o ZIP do GitHub Actions e carregue `buscagames-imagens.tar.gz` com `docker load -i buscagames-imagens.tar.gz`.

Para repetir em um ambiente descartável com Docker Engine Linux, kind, kubectl, jq e Playwright já instalados, execute `bash deploy/evidence/run.sh` na raiz. O script usa as portas locais 3000, 8080 e 9090 e remove os recursos de teste ao terminar.
