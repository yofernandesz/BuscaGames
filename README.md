<p align="center">
  <img src="docs/images/buscagames-banner.webp" width="900" alt="Uma figura diante de um portal violeta entre montanhas" />
</p>

<h1 align="center">BuscaGames</h1>

<p align="center">Descubra seu próximo jogo, organize sua biblioteca e compartilhe suas descobertas com outros jogadores.</p>

<p align="center">
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-20192D?labelColor=4A3270" alt="React 19" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-24%20LTS-20192D?labelColor=4A3270" alt="Node.js 24 LTS" /></a>
  <a href="https://sqlite.org/"><img src="https://img.shields.io/badge/Banco-SQLite-20192D?labelColor=4A3270" alt="Banco de dados SQLite" /></a>
  <a href="https://github.com/yofernandesz/BuscaGames/actions/workflows/ci.yml"><img src="https://github.com/yofernandesz/BuscaGames/actions/workflows/ci.yml/badge.svg?branch=main" alt="Status da CI na main" /></a>
</p>

<p align="center">
  <a href="https://yofernandesz.github.io/BuscaGames/"><strong>Ver no GitHub Pages</strong></a>
  · <a href="#demonstração-visual">Demonstração visual</a>
  · <a href="#executar-o-frontend">Executar localmente</a>
</p>

## Sobre o projeto

O **BuscaGames** reúne um catálogo sincronizado diariamente com a IGDB, uma biblioteca pessoal e uma comunidade de jogadores. Você pode navegar pelo catálogo sem conta e entrar com e-mail ou Google para guardar favoritos, dar notas e comentar.

| Recurso | O que você pode fazer |
| --- | --- |
| **Catálogo** | Buscar por título, gênero ou modo de jogo e explorar jogos em alta, clássicos, retrô e lançamentos. |
| **Roleta Gamer** | Sortear um jogo quando estiver em dúvida sobre o que jogar. |
| **Radar Gamer** | Descobrir o jogo escondido em uma capa pixelada, escolhendo quais pistas abrir. |
| **Biblioteca e perfil** | Guardar favoritos, separar jogos para mais tarde, avaliar jogos e personalizar seu perfil público. |
| **Comunidade** | Descobrir outros jogadores, acompanhar perfis e conversar nos comentários. |

A versão no [GitHub Pages](https://yofernandesz.github.io/BuscaGames/) é uma apresentação estática da interface. Para usar o catálogo e as contas, execute o frontend com a API. [Guia de publicação e acesso](docs/GITHUB-PAGES.md)

## Demonstração visual

O perfil reúne personalização, estatísticas e atalhos para a biblioteca e a comunidade. As capturas foram feitas com uma conta de teste.

<p align="center">
  <img src="evidencias/capturas/profile-background-card.png" width="900" alt="Cartão de jogador no desktop com capa personalizada, estatísticas sociais e atalhos para a biblioteca, o perfil público e a comunidade" />
</p>

<details>
<summary>Ver o perfil público no celular</summary>

<p align="center">
  <img src="evidencias/capturas/profile-cover-visible-390.png" width="340" alt="Perfil público no celular, com capa personalizada, botão Seguir e informações da biblioteca" />
</p>

</details>

## Tecnologias e arquitetura

A interface usa **React** e **Vite**. A API em **Node.js** sincroniza o catálogo com a IGDB e usa **SQLite** para persistir o catálogo, as contas e as interações. O **Docker Compose** executa os serviços juntos, e o **GitHub Actions** valida o projeto.

| Caminho | Responsabilidade |
| --- | --- |
| [`frontend/`](frontend/) | Interface responsiva, rotas e recursos de jogos, conta e comunidade |
| [`backend/`](backend/) | API, persistência em SQLite e sincronização do catálogo |
| [`shared/`](shared/) | Regras compartilhadas entre frontend e backend |
| [`tests/e2e/`](tests/e2e/) | Testes de interface no navegador |
| [`docs/`](docs/) | Guias de configuração, execução e publicação |

<details>
<summary>Ver a estrutura de pastas</summary>

```text
BuscaGames/
├── frontend/                # Aplicação React; comandos npm executados nesta pasta
│   ├── src/app/             # Composição, rotas e testes da aplicação
│   ├── src/features/        # Jogos, conta, comunidade, Radar, Top 5, PWA e administração
│   ├── src/components/      # Layout e interface compartilhados
│   ├── src/hooks/           # Hooks usados por mais de uma área
│   ├── src/lib/             # Cliente HTTP compartilhado e seus testes
│   ├── src/pages/           # Páginas institucionais, como privacidade
│   ├── src/styles/          # Estilos globais e ordem da cascata
│   ├── src/test/            # Configuração do Vitest
│   └── public/              # Marca e ícones públicos
├── backend/                 # API Node.js e SQLite; sem dependências externas
│   ├── src/catalog/         # Catálogo, IGDB, sincronização, tradução e preços
│   ├── src/account/         # E-mail, OAuth, nomes, fundo do perfil e bloqueios
│   ├── src/community/       # Sessões, comentários, notificações e relações sociais
│   ├── src/radar/           # Minigame Radar Gamer
│   ├── src/admin/           # Consultas e operações administrativas
│   ├── src/server.js        # Entrada da API e dos workers
│   ├── src/admin-access.js  # CLI de concessão/revogação de acesso
│   └── test/               # Testes da API, segurança e persistência
├── api/                     # Função da Vercel para prévias de compartilhamento
├── shared/                  # Regras usadas pelo frontend e pelo backend
├── tests/e2e/               # Scripts de verificação no navegador
├── evidencias/              # Capturas, auditorias, resultados e relatórios
├── docs/                    # Guias, implantação e auditorias
├── .github/workflows/ci.yml # Lint, testes e validação HTTP em containers
├── Dockerfile               # Build e hospedagem do frontend
├── compose.yaml             # Aplicação, API e volume SQLite
├── compose.ci.yaml          # Complemento para os testes no CI
├── nginx.conf               # SPA e proxy da API
├── DESIGN.md                # Contratos visuais e de interação
└── README.md
```

Detalhes e convenções: [frontend](frontend/README.md), [backend](backend/README.md),
[testes de navegador](tests/e2e/README.md) e [evidências](evidencias/README.md).

</details>

Dados antigos de visitante continuam disponíveis para leitura no navegador, sem migração automática para uma conta.

Para ativar os dados reais, configure as credenciais Twitch/IGDB conforme o [guia do backend](backend/README.md). O servidor deve permanecer ativo para executar a rotina diária, independentemente de visitas ao site.

## Executar o frontend

Use Node.js 24 e npm. Na raiz do repositório:

```sh
cd frontend
npm ci
npm run dev
```

Abra o endereço exibido pelo Vite. Se já havia um servidor de desenvolvimento aberto antes da reorganização, reinicie-o a partir de `frontend/`.

Em outro terminal, entre em `backend/`, copie `.env.example` para `.env`, preencha as credenciais e execute `npm run dev` durante o desenvolvimento. Esse comando reinicia a API quando o código muda; `npm start` é destinado à execução sem recarga automática. Use Node.js 24; o backend não precisa instalar dependências. O Vite encaminha `/api` para `http://127.0.0.1:3001`.

## Validar e gerar o build

Execute dentro de `frontend/`:

```sh
npm run lint
npm test
npm run build
npm run preview
```

Também é possível executar os scripts a partir da raiz usando `npm --prefix frontend run dev`, `npm --prefix frontend test` e `npm --prefix frontend run build`.

O build é gerado em `frontend/dist/`. A hospedagem deve servir `index.html` nas rotas da aplicação e encaminhar `/api` ao backend. A integração contínua executa build, lint, testes frontend/backend e verificação HTTP em containers com Docker Compose. Para testar o backend localmente: `npm --prefix backend test`.

Veja os detalhes em [Frontend](frontend/README.md) e [Backend](backend/README.md).

## Docker

Para a preparação da publicação na Vercel e a avaliação do backend gratuito,
consulte o [guia de implantação](docs/DEPLOY.md).

O [Dockerfile](Dockerfile) compila o frontend com Node.js e serve o resultado
com Nginx em uma imagem Alpine, sem executar como root.

```sh
# Copie .env.example para .env e preencha IGDB_CLIENT_ID e IGDB_CLIENT_SECRET.
docker compose up -d --build --wait
```

Acesse `http://localhost:8080`. Consulte [a entrega Docker](docs/DOCKER.md) para
executar no GitHub Codespaces, verificar o container, capturar a evidência
e entender as escolhas de otimização.

## Docker Compose

O Compose executa Nginx e a API Node, com volume persistente `catalog-data` para o SQLite. A rotina diária ocorre às 06:00 UTC (03:00 São Paulo), configurável por `SYNC_HOUR_UTC`.
O serviço fica disponível na porta 8080. Para encerrar, use `docker compose down`.

O [guia da atividade Compose](docs/COMPOSE.md) explica a rede, a política de reinício,
o volume persistente e a execução no Codespaces. O arquivo
[compose.ci.yaml](compose.ci.yaml) complementa [compose.yaml](compose.yaml)
para executar lint, testes do React e verificações HTTP no CI.

## Acesso administrativo

Cadastre uma conta com Google ou com e-mail e senha, confirme que ela pertence à pessoa autorizada e conceda o acesso no servidor:

```sh
docker compose exec api node src/admin-access.js grant EMAIL_DA_CONTA
```

Contas Google autorizadas entram pelo botão “Entrar com Google” no login administrativo. Abra `/admin` ou use “Acesso administrativo” no rodapé. A sessão administrativa expira em oito horas. Para revogar o acesso e invalidar as sessões administrativas dessa conta, use `revoke` no lugar de `grant`. Em execução local, rode `node backend/src/admin-access.js grant EMAIL_DA_CONTA` com o mesmo DATABASE_PATH da API. Verificações registram revisão manual do cadastro. O histórico começa na instalação desta versão.

## Autor

[Arthur Fernandes (@yofernandesz)](https://github.com/yofernandesz) · [Portfólio](https://github.com/yofernandesz/Arthur-Fernandes-Portifolio)
