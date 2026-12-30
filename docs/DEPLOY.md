# Publicação: Vercel e AWS

## Estado

Frontend publicado em https://busca-games.vercel.app/ e integrado ao repositório
GitHub `yofernandesz/BuscaGames`. A API está publicada em
`https://api-buscagames.duckdns.org`, com proxy `/api` configurado na Vercel.
`https://busca-games.vercel.app/api/health` retorna `{"ok":true}`.
O backend atual usa SQLite local e
workers dentro do processo Node. A hospedagem deve preservar o arquivo do banco
e permitir que o processo execute os trabalhos agendados.

O Render gratuito não serve para a instalação atual com dados duráveis:
o filesystem é efêmero, não há disco persistente e o processo suspende por
inatividade. Não publicar contas reais nessa configuração.

## 1. Frontend na Vercel

1. Entre na Vercel e importe `yofernandesz/BuscaGames`.
2. Use a raiz do repositório (`.`) como Root Directory. O frontend importa
   regras de `shared/`, por isso essa pasta também precisa estar no build.
3. Selecione Node.js 24.x nas configurações do projeto.
4. O `vercel.json` define instalação, build, saída e fallback das rotas React.
5. Não configure `VITE_GITHUB_PAGES=true`; essa opção desliga a API.
6. Não envie `.env`, SQLite ou credenciais IGDB/Google para o frontend.

As configurações locais precisam estar no commit importado pela Vercel.
O frontend pode ser publicado primeiro, mas catálogo e contas só funcionarão
após a integração com o backend. Até lá, `/api` retorna 404, sem receber o HTML
da SPA. Não tratar essa etapa como implantação completa.

## 2. Backend em uma VM AWS

Escolha confirmada pelo usuário: avaliar AWS, mantendo SQLite e Docker.
A AWS Free Plan para contas novas elegíveis dura até seis meses ou até esgotar
os créditos, o que ocorrer primeiro. Não é hospedagem gratuita permanente.
Antes de criar recursos, verificar o plano, validade e saldo da conta, incluindo
consumo de EC2, volume EBS e rede. Não migrar para plano pago nem criar recursos
sem cobertura dentro da exigência de custo zero.

O arquivo `compose.vm.yaml` executa somente a API, com volume persistente,
cookies seguros, reinício automático e rotação de logs. A porta fica restrita
ao loopback da VM. Após instalar Docker e o plugin Compose na VM, enviar o
código e criar um `.env` privado com as credenciais IGDB. Executar na raiz:

```sh
docker compose -f compose.vm.yaml config --quiet
docker compose -f compose.vm.yaml up -d --build --wait
curl --fail http://127.0.0.1:3001/api/health
```

O endereço HTTPS atual da API é `api-buscagames.duckdns.org`.
Não expor a porta 3001 diretamente. Configurar SSH restrito ao IP
administrativo e liberar somente as portas públicas necessárias para HTTPS.
O domínio/certificado e o tratamento do IP de origem serão definidos quando
houver uma VM acessível. Os cookies Secure exigem HTTPS para uso no navegador.

O volume Docker preserva dados entre atualizações, mas não substitui backup
fora da VM. Nunca usar `down --volumes` na instalação com dados reais.
Para uma cópia consistente, parar a API durante a cópia do volume completo ou
usar a API de backup do SQLite; não copiar apenas o arquivo principal em uso.

### Alternativas avaliadas

- **VM Oracle Always Free:** candidata para preservar SQLite e os workers,
  reutilizando Docker. Depende de cadastro, capacidade na região, configuração
  de HTTPS, backups e administração da VM; instâncias ociosas podem ser
  recuperadas pelo provedor. Usar apenas recursos elegíveis Always Free.
- **Render gratuito + PostgreSQL externo gratuito:** mantém o provedor pedido,
  mas exige migração do código e dos dados, revisão de quotas e outra estratégia
  de agendamento. Não basta trocar DATABASE_PATH por uma URL PostgreSQL.

Nenhuma migração de banco ou contratação paga foi iniciada.

## 3. Conectar a API após escolher o backend

Adicionar como primeira regra de `rewrites` no `vercel.json`, substituindo o
domínio de exemplo pela URL HTTPS real e verificada:

```json
{ "source": "/api/:path*", "destination": "https://API-REAL.example/api/:path*" }
```

O navegador continuará acessando `/api` no domínio do frontend. Isso preserva
o transporte `credentials: 'same-origin'` e os cookies `SameSite=Lax` existentes,
incluindo imagens, administração e callback Google.

No backend, usar Node.js 24, `NODE_ENV=production`,
`SESSION_COOKIE_SECURE=true` e `DATABASE_PATH` em armazenamento persistente
se SQLite for mantido. Configurar IGDB somente no backend. Para Google,
configurar as credenciais e `GOOGLE_REDIRECT_URI` como
`https://DOMINIO-VERCEL/api/auth/google/callback`, registrando a mesma URI no
console Google. Não ativar `TRUST_PROXY=true` em uma API pública: o código
atual só confia em um cabeçalho próprio sobrescrito pelo proxy privado do Compose.
A limitação de login por IP também deve ser verificada na topologia escolhida.

## 4. Aceitação da publicação completa

- Build e lint do frontend passam.
- `/perfil` e `/jogo/ID` abrem diretamente e após recarregar.
- `/api/health` retorna JSON com `ok: true` pelo domínio da Vercel.
- Cadastro, confirmação por e-mail, recuperação de senha, login, logout,
  favoritos e cookies seguros funcionam em HTTPS.
- Google retorna ao domínio público correto, se configurado.
- Dados persistem após reiniciar e republicar o backend.
- Sincronização funciona sem uma aba do site aberta.

## Atualizações de código e notificações

O push em `main` publica o frontend pela integração da Vercel. Os workflows
do GitHub validam o código e publicam uma versão separada no GitHub Pages;
eles não atualizam automaticamente a VM da API. Alterações em `backend/`
precisam ser publicadas também na VM, preservando o banco e o ambiente.

Publique a API antes do frontend quando uma ação administrativa exigir suporte
novo do servidor. Em `GET /api/admin/usuarios`, uma sessão administrativa deve
receber `canBanUsers: true` para habilitar o banimento. O healthcheck confirma
que o processo responde, mas também retorna sucesso em versões sem banimento.

O recurso de notificações cria suas tabelas e triggers ao abrir o banco na
nova versão da API. A rota `/api/notifications/count` deve retornar 401 JSON
sem sessão, e contagem apenas para o usuário conectado. Um 404 indica que o
backend ainda não recebeu a atualização.

Email é opcional e depende de `RESEND_API_KEY`, `NOTIFICATIONS_EMAIL_FROM`
e `PUBLIC_SITE_URL=https://busca-games.vercel.app` no backend. A ausência
dessas variáveis não impede notificações no site. Consulte
[a configuração de email](../backend/README.md#email-opcional).

Para cadastro por senha e recuperação, configure `AUTH_EMAIL_FROM` com um
remetente verificado. Para Brevo, use `AUTH_EMAIL_PROVIDER=brevo` e
`BREVO_API_KEY` com permissão de envio transacional. Para Resend, use
`AUTH_EMAIL_PROVIDER=resend` e `RESEND_API_KEY`. Publique o frontend e a API
com a mesma versão do fluxo. A API cria as tabelas ao abrir o volume existente.
Confirme a entrega dos dois e-mails pelo domínio público, a abertura dos
links em um celular e a revogação de sessões após a troca da senha.
Planeje a reversão antes de aceitar novos cadastros. Uma versão anterior
da API ignora o estado pendente dessas contas.
[Configuração da autenticação por e-mail](../backend/README.md#confirmação-de-e-mail-e-recuperação-de-senha).

### Instalação atual na EC2 (27/12/2026)

A API em produção é o processo PM2 `buscagames-api-release`, em
`/home/ubuntu/BuscaGames-release`, com banco e `.env` em `backend/`. A pasta
`/home/ubuntu/BuscaGames` é a instalação anterior, fora do PM2: não a inicie,
pois usa a mesma porta e um banco antigo. As menções a `buscagames-api` e
`/home/ubuntu/BuscaGames` em registros anteriores se referem a ela.

Para atualizar, faça e valide o backup do SQLite e execute:

```sh
cd /home/ubuntu/BuscaGames-release
git fetch origin main
git checkout --detach origin/main
pm2 restart buscagames-api-release
curl --fail http://127.0.0.1:3001/api/health
```

O serviço `pm2-ubuntu` inicia a API no boot. O ajuste em
`/etc/systemd/system/pm2-ubuntu.service.d/override.conf` corrige o `PM2_HOME`
para `/home/ubuntu/.pm2`. Após mudar os processos do PM2, execute `pm2 save`.

### Ativação do Brevo em 16/11/2026

Naquela data, a instalação executava a API pelo PM2, processo `buscagames-api`, em
`/home/ubuntu/BuscaGames`. As variáveis privadas ficam em `backend/.env`.
O provedor de autenticação foi configurado como Brevo, a API foi reiniciada
e o estado do PM2 foi salvo. O envio transacional retornou 201 e o responsável
confirmou o recebimento da mensagem de teste na caixa de entrada.

Os 65 testes do backend passaram na VM com bancos isolados. A API pública
retornou saúde 200, Google habilitado e rejeição 400 para tokens inválidos de
confirmação e recuperação. O teste de entrega confirma o transporte de e-mail.
A abertura de ambos os links recebidos em produção e a conclusão dos fluxos
por um usuário real ainda precisam ser verificadas.

### Saúde da API na EC2

O watchdog está ativo no cron do usuário `ubuntu`, a partir de uma cópia de
`backend/health-watchdog.sh`. Para instalar ou atualizar a cópia:

```sh
cd /home/ubuntu/BuscaGames-release
install -D -m 700 backend/health-watchdog.sh /home/ubuntu/bin/buscagames-watchdog.sh
crontab -l 2>/dev/null | grep -q buscagames-watchdog || (crontab -l 2>/dev/null | grep -v 'BuscaGames/backend/health-watchdog.sh'; echo 'PATH=/usr/local/bin:/usr/bin:/bin'; echo '* * * * * /home/ubuntu/bin/buscagames-watchdog.sh >/dev/null 2>&1') | crontab -
```

Na primeira instalação, o comando também retira do cron a entrada da instalação
anterior, evitando dois watchdogs. O processo reiniciado é
`buscagames-api-release`; defina `BUSCAGAMES_PM2_PROCESS` se o nome mudar.

Execute como o mesmo usuário que possui o processo PM2. O script consulta a API
local a cada minuto e reinicia o processo após três falhas seguidas. Confira
`journalctl -t buscagames-watchdog` e `/api/health` em caso de alerta. Uma
falha de disco persistente pode impedir a recuperação automática e requer
investigação da instância e do volume EBS.

## Referências

- [Vite na Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Rewrites da Vercel](https://vercel.com/docs/routing/rewrites)
- [Limitações do Render gratuito](https://render.com/docs/free)
- [Discos persistentes do Render](https://render.com/docs/disks)
- [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- [AWS: condições do plano gratuito](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)

## Publicação do Meu Top 5

A Vercel publica o frontend a partir de `main`. A API que atende ao rewrite de
`/api` é um deploy separado na VM. Após o push, atualize a API para o mesmo
commit. Em uma instalação com `compose.vm.yaml`, use o procedimento da seção 2
e mantenha o volume Docker atual. Se a VM usar outro checkout ou unidade de
serviço, aplique o commit no checkout de produção e reinicie a API existente.

Antes de subir a versão nova, registre o commit e a imagem da API em execução.
Faça um backup consistente do SQLite pela API de backup do SQLite ou pare a API
e copie integralmente o volume para um destino separado e protegido. Verifique
se a cópia abre e retorna `ok` em `PRAGMA integrity_check`.

Ao iniciar a API, a migração cria `user_top_five` e
`top_five_onboarding` em uma transação idempotente. A migração preserva os
registros existentes. Somente contas criadas pela versão nova ganham onboarding.

Depois do deploy, valide `GET /api/health` e, pelo domínio da Vercel, confira
`GET /api/auth/top-5` sem sessão. A rota deve responder `401` com JSON. Em
`GET /api/users/:id`, verifique a presença de `profile.topFive` e confira o
perfil público de uma conta de teste. O frontend exibe a edição para o dono
quando a API informa suporte ao recurso.

Se precisar reverter, republice o frontend e a imagem anterior da API,
mantendo o volume e as duas tabelas novas. O código anterior ignora essas
tabelas. Isso preserva seleções feitas depois do deploy para uma retomada futura.
Reserve a restauração do backup para corrupção confirmada, após fazer uma nova
cópia do volume atual e avaliar as gravações posteriores ao backup.

## PWA e reserva do tutorial de instalação

O Service Worker da Vercel mantém somente assets públicos da build e a tela
sem conexão. Navegações são obtidas da rede, e as requisições de API não passam
pelo cache do Service Worker. O aviso de atualização aguarda ação explícita.

O backend cria a tabela `pwa_install_tutorial` ao abrir o SQLite. Cada conta
pode reservar uma apresentação automática e confirmar o fechamento pelo
`PUT /api/auth/pwa-install-tutorial`. As mutações usam a sessão atual e
rejeitam uma troca de conta durante o fluxo. Acesso manual em **Perfil →
Aplicativo BuscaGames** funciona independentemente da reserva. Uma aba fechada
abruptamente pode deixar uma reserva sem `seen_at`, o que mantém a garantia
de apresentação automática única e deixa o guia manual disponível.

A atualização do frontend é compatível com a API anterior. A apresentação
automática aguarda a disponibilidade informada pela API atualizada. Na EC2,
valide um backup antes de iniciar qualquer imagem nova:

1. Gere uma cópia consistente do banco em execução com `backup()` de
   `node:sqlite`, a partir de uma conexão de leitura. Use o caminho
   `DATABASE_PATH` verificado e um destino novo, com acesso restrito.
2. Valide `PRAGMA integrity_check` e `PRAGMA foreign_key_check` na cópia.
   Guarde-a fora do volume que será atualizado. Em uma segunda cópia e ambiente
   isolado, inicie a nova imagem, confira a nova tabela e valide uma sessão e o
   tutorial.
3. Com acesso e autorização à VM, registre a imagem atual, atualize a API e
   confira `/api/health` e o fluxo com uma conta de teste autenticada.
4. Em caso de falha da aplicação, volte à imagem anterior primeiro. A tabela é
   aditiva e a imagem anterior pode continuar usando o banco. Se houver
   corrupção comprovada, preserve o volume afetado, pare os escritores e
   restaure a cópia validada em um volume separado. Considere as gravações
   realizadas depois do backup antes de trocar o volume em produção.

## Publicação do Radar Gamer

O push na `main` publica só o frontend. O minigame depende da API na EC2:

1. Faça o backup do SQLite, atualize o código e reinicie a API,
   como em "Instalação atual na EC2". A tabela `radar_rounds` é
   nova e não altera as demais. Nenhuma variável de ambiente é necessária.
2. Confirme que `GET /api/radar` responde 200 com `{"round":null,"stats":null}`
   e que `GET /api/auth/me` traz `"radarEnabled":true`.
3. Jogue uma rodada em `/radar-gamer` como visitante e outra com login.

A ordem é segura nos dois sentidos: enquanto a API é antiga, o link fica fora do
menu e a página informa que o minigame está sendo preparado. A EC2 precisa
acessar `images.igdb.com` para montar as capas.

## Publicação das melhorias de desempenho

O push na `main` publica só o frontend e o `vercel.json`. A API precisa ser
atualizada na EC2 como em "Instalação atual na EC2", com backup do SQLite e
espaço livre para o índice de busca (cerca de 65 MB para 187 mil jogos).

A montagem do índice começa sozinha após o reinício e segue em segundo plano.
Reiniciar no meio é seguro: ela continua de onde parou. Está pronta quando
`SELECT value FROM state WHERE key='searchIndexReady'` retorna `true`.
A versão anterior da API continua funcionando com o banco atualizado.

Depois, confira em `https://busca-games.vercel.app/api/home` se
`X-Vercel-Cache` passa a `HIT` na segunda consulta. Se continuar `MISS`,
ative o cache de rewrites externos nas configurações do projeto na Vercel.

## Publicação dos relatórios administrativos

O push na `main` publica só o frontend. Os relatórios detalhados dependem da API na
EC2: siga "Instalação atual na EC2". Não há tabela nem variável nova. Enquanto a API é
antiga, Relatórios mostra cadastros, revisões, perfis, notas e totais, com um aviso.
Depois, em `/admin/relatorios`, confira se o período de 90 dias e “Jogos com mais
participação” aparecem.

## Publicação do Jogando agora

O push na `main` publica só o frontend. A seção depende da API na EC2: siga
"Instalação atual na EC2", com backup do SQLite. A tabela `user_playing` é nova e
não altera as demais. Enquanto a API é antiga, a seção fica oculta no perfil.
Depois, confira que `GET /api/users/:id` traz `profile.playing`.
