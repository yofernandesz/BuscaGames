# Evidências de observabilidade

As capturas foram geradas pelo BuscaGames em um cluster kind descartável no GitHub Actions. As imagens Docker estão disponíveis nos artefatos da mesma execução. [GitHub Actions](https://github.com/yofernandesz/BuscaGames/actions/runs/46503140377)

- [Dashboard do Grafana](grafana-dashboard.png) com tráfego HTTP, latência, CPU e memória coletados pelo Prometheus.
- [Cluster Kubernetes](cluster.png) com o control plane e o worker em estado `Ready`.
- [Deployments do BuscaGames](deployment.png) com as réplicas disponíveis e os volumes vinculados.
- [Alerta recebido pelo webhook](webhook.png) após a interrupção controlada da API. [Registro do recebimento](webhook.txt)

O [guia de deploy e observabilidade](../../docs/OBSERVABILIDADE.md) descreve como reproduzir a execução.
