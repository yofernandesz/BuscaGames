# Auditoria e evolução do BuscaGames

20 de dezembro de 2026 · Linha de base `04c7faf` · Escopo local e sondagens públicas de disponibilidade

## Resumo executivo

O BuscaGames já reunia catálogo sincronizado, preços da Steam, avaliações, favoritos, perfis, Top 5, comentários, seguidores, curtidas, notificações e rankings. A arquitetura combina React/Vite, API Node.js com SQLite em WAL e tarefas de sincronização separadas do tráfego de leitura. A entrega concentra-se no ciclo de descoberta: abrir o catálogo, achar um título, registrar uma opinião e receber uma próxima sugestão.

A versão local inclui recomendações privadas e jogos semelhantes, validação uniforme de imagens de perfil, revalidação de autorização administrativa, proteção contra enquadramento na configuração de entrega e correções na cadeia de dependências. A migração acrescenta um índice de respostas em uma transação existente. As verificações usam bancos isolados. As consultas aos endereços publicados foram somente de leitura.

## Achados e critérios de aceitação

Criticidade considera exposição, impacto e controles já presentes. Esforço baixo indica uma alteração localizada. Esforço médio envolve mais de uma camada ou verificação de integração. Esforço alto envolve estratégia de implantação, dados ou operação contínua.

| ID | Criticidade e esforço | Evidência, causa e impacto | Correção ou evolução e critério de validação |
|---|---|---|---|
| 01 | Alta na cadeia de build e baixa para atualizar | `frontend/package-lock.json` registrava React Router com avisos para recursos de SSR, deserialização e metadados. O aplicativo usa roteamento no cliente e a exposição concreta desses caminhos ficou indeterminada. O audit completo, após atualizar o Router, ainda apontou `cross-spawn` crítico no Windows e quatro achados moderados na árvore de desenvolvimento. OWASP A03. | **Corrigido.** Atualizar versões compatíveis e travar no lockfile. Aceite com zero achados no `npm audit` completo e sucesso no build, lint e testes. |
| 02 | Média · baixo | `nginx.conf` e `vercel.json` serviam o shell sem regra de enquadramento declarada no repositório. O app contém ações de conta e administração, e uma página incorporada pode confundir a origem da interação. OWASP A02. | **Corrigido na configuração.** Declarar `frame-ancestors 'none'`, `base-uri 'self'`, `object-src 'none'`, `nosniff` e política de referência. Aceite em homologação com cabeçalhos no HTML inicial e em links profundos, Google OAuth, fontes e player funcionando. |
| 03 | Média · baixo | `backend/src/community/community.js`, handler de avatar. A validação examinava assinatura, dimensões e marcador final. O fluxo da capa já validava CRC, descompressão, limites e filtros. A diferença permitia gravar imagens inválidas, com impacto sobre a apresentação e o armazenamento. OWASP A06. | **Corrigido.** Compartilhar o validador, usando os limites e formatos de cada editor. Aceite com avatar RGB/RGBA e PNG legado em escala de cinza válidos, rejeição de imagem inválida e preservação da imagem anterior em caso de erro. |
| 04 | Defesa em profundidade · baixo | `backend/src/community/community.js`, ações administrativas. A verificação após ler o corpo avaliava a sessão e a expiração. Regras adicionais dependiam de cascatas e triggers de `backend/src/admin/admin.js`. As cascatas cobriam a revogação ordinária. Manter duas verificações distintas aumenta o risco de divergência com novas regras. OWASP A01/A07. | **Reforçado.** Executar o mesmo controle de sessão ativa, papel, bloqueio e e-mail antes e depois da leitura. Aceite com revogação, bloqueio e expiração, além do fluxo Google administrativo simulado. |
| 05 | Baixa · baixo | `readJsonBody` em `backend/src/community/community.js` usava correspondência por prefixo para o tipo de conteúdo. O contrato do cliente é JSON. A verificação de cabeçalho próprio e o descarte de JSON inválido já existiam. OWASP A06. | **Corrigido.** Aceitar o tipo exato `application/json` com parâmetros opcionais. Aceite com JSON comum, JSON com charset e regressões de proteção de sessão e de mutações. |
| 06 | Média · baixo | `backend/src/server.js` usava a query string bruta como chave de cache. Reordenar os mesmos filtros, declarar os valores padrão ou adicionar um parâmetro sem efeito repetia consultas e ocupava posições do cache. | **Corrigido.** Normalizar a chave a partir dos parâmetros validados e manter o tratamento de prévia nas filas. Aceite com ETag compatível, requisições equivalentes que reutilizam a consulta e parâmetros inválidos rejeitados. |
| 07 | Média · baixo | Em `backend/src/community/community.js`, a leitura de respostas pagina por `comment_id, id`. O índice `comment_id, user_id` atende ao limite por autor, mas deixa uma etapa de ordenação para a paginação. Threads maiores pagam esse custo a cada página. | **Corrigido.** Criar `replies_parent_cursor(comment_id, id)` sem reescrever registros. Aceite com `EXPLAIN QUERY PLAN`, compilação repetida da migração e manutenção da ordem e dos vínculos das respostas. |
| 08 | Média · baixo | `backend/src/server.js`, `/api/health`, consultava `SELECT 1`. A resposta podia indicar que o processo aceitou uma conexão sem confirmar acesso ao catálogo. | **Corrigido.** Fazer uma leitura mínima de `games`. O catálogo vazio continua saudável no primeiro boot. Aceite com SQL real no caminho da sonda e resposta pública de saúde observada na versão publicada. |
| 09 | Média · médio | `frontend/src/app/App.jsx` importava o painel e as telas de e-mail no bundle inicial. Usuários do catálogo carregavam código e CSS de fluxos que ainda não tinham aberto. | **Corrigido.** Separar esses módulos com `lazy` e `Suspense`, reutilizar skeletons e oferecer recuperação em caso de falha de carregamento. Comparar JS/CSS inicial, aceitar navegação direta e testar os fluxos existentes. |
| 10 | Média · baixo | `frontend/src/features/games/pages/Detalhes.jsx` mostrava erro da ficha com uma saída para o catálogo. O catálogo tinha ação de nova tentativa. Uma falha transitória criava um desvio no caminho até o jogo. | **Corrigido.** Distinguir jogo ausente de indisponibilidade e dar nova tentativa na ficha. Aceite no navegador com falha HTTP seguida de retorno normal e sem perder a URL. |
| 11 | Média · baixo | `frontend/src/app/App.jsx` redirecionava URLs desconhecidas para a home. `index.html` é o documento comum e a ficha não atualizava o título. Links quebrados ficavam ambíguos e fichas tinham identificação genérica no navegador e na renderização para busca. | **Corrigido no cliente.** Página de erro explícita com `noindex`, títulos de busca/ficha e `noindex` em telas privadas. Aceite com navegação direta, voltar, título da ficha e metatag em erro. Status HTTP real e prévias por jogo permanecem na fila de arquitetura SEO. |
| 12 | Média · baixo | As páginas repetiam a navegação de cabeçalho sem atalho global. Cards agrupados no catálogo usavam o mesmo nível de título da seção. O Lighthouse também apontou divergência entre rótulo acessível e texto visível nos links de categoria e na marca. | **Corrigido.** Primeiro alvo de teclado salta para o `main` da rota, cards em seção usam nível três e os links anunciam seu texto visível. Aceite com Tab e Enter, hierarquia de cabeçalhos, auditoria dos nomes acessíveis e movimento reduzido. |
| 13 | Baixa · baixo | `Catalogo.jsx`, paginação manual. A busca principal cancelava fetch nas transições, mas “Ver mais” podia terminar depois de trocar a busca e alimentar o store compartilhado. A observação das prateleiras também assumia `ResizeObserver`. | **Corrigido.** Cancelar a requisição ao sair e ignorar resposta cancelada. Usar evento de redimensionamento como fallback. Aceite com troca de rota ou filtro durante a espera, resultado atual intacto e navegação lateral responsiva. |
| 14 | Baixa · baixo | `FavoriteButton.jsx` iniciava a animação antes da confirmação. Em caso de falha, o estado permanecia correto, mas o efeito visual comunicava sucesso cedo. | **Corrigido.** Animar após sucesso informado pelo provider. Aceite com sucesso persistido e falha que preserva a seleção sem comemoração. |
| 15 | Média de produto · baixo | `FeaturedGame.jsx` dava maior peso visual a “Jogo do Ano” acima da identidade do título, acompanhado de animação em loop. O bloco contém curadoria fixa e a interface não fornecia prêmio ou método associado. | **Corrigido.** Identificar como destaque editorial, priorizar o título e manter fatos e player com consentimento. Aceite com hierarquia móvel, ausência de loop no título e controle de mídia funcional. |
| 16 | Alta de produto · médio | `Catalogo.jsx`, `Detalhes.jsx` e `community/topFive.js` ofereciam sinais de preferência, mas o catálogo e as fichas não os transformavam em próximas descobertas. A ficha já tinha relações de DLC, que atendem a outro propósito. | **Implementado.** Mostrar até três sugestões privadas no catálogo e até três por gêneros semelhantes nas fichas. Aceite com dados de duas contas isoladas, lista vazia para conta nova, exclusão de jogos conhecidos, ordenação estável e navegação até a ficha. |
| 17 | Média de produto · médio | `TopFive.jsx` e `community/topFive.js` exigem cinco escolhas completas no onboarding existente. Com um catálogo vazio ou indisponível, a própria etapa perde sua entrada principal. Mesmo com catálogo saudável, o esforço anterior à primeira descoberta pode afetar ativação. | **Oportunidade.** Preservar o requisito atual nesta entrega. Planejar uma etapa adiável com estados persistidos, mantendo a edição posterior e verificando registros antigos, sessão e retorno após Google OAuth. Medir conclusão antes de mudar a regra. |
| 18 | Média operacional · médio | `compose.vm.yaml`, `docs/DEPLOY.md` e `backend/health-watchdog.sh` documentam uma API com estado em volume SQLite e um watchdog local. Cada resposta 200 representa uma amostra pontual. Supervisão externa, falha simultânea e restauração em host alternativo precisam de evidência operacional. | **Oportunidade.** Medir disponibilidade na Vercel e na origem, alertar sobre defasagem das fontes separadamente e exercitar restauração em homologação. Aceite com SLO documentado, tempos de restauração medidos e integridade verificada. |
| 19 | Média de escala · médio | `catalog/catalog.js` usa ranking e parâmetro SQL, mas busca substring percorre candidatos. `/api/auth/me` devolve o conjunto de favoritos e avaliações. Os custos podem crescer com o catálogo e a biblioteca individual. | **Oportunidade.** Medir p95 e resposta de contas grandes. Avaliar FTS ou paginação de estado pessoal com compatibilidade para legado, mantendo busca em português, ordem e edição de notas. |
| 20 | Média de usabilidade · baixo | `Catalogo.jsx` e `styles/layout.css` repetiam no cabeçalho o total de jogos já exibido abaixo. Na captura desktop de 1440 px, essa coluna estreitava o campo a ponto de cortar “Buscar jogos”. | **Corrigido.** Manter a contagem junto ao acesso ao catálogo completo e liberar espaço para a caixa de busca. Aceite com placeholder legível e navegação sem rolagem horizontal. |

Referências para classificação e validação. [OWASP Top 10:2025](https://owasp.org/projects/top-ten/) · [Gerenciamento de sessão](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) · [Acessibilidade WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Google Search Central sobre JavaScript e indexação](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) · [Aviso do React Router](https://github.com/advisories/GHSA-qhgm-jj2j-75wj) · [Aviso do cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).

## Plano executado e prioridades de produto

| Ordem | Achados | Impacto e esforço |
|---|---|---|
| 1 · Segurança e funcionamento | 01–05, 08 | Cadeia de entrega, autorização, mídia e saúde da API. Correções de baixo esforço com atenção à homologação. |
| 2 · Custo e recuperação | 06–07, 09–14, 20 | Menos repetição no SQLite, navegação mais leve, teclado e saídas previsíveis em erro. Esforço baixo a médio. |
| 3 · Descoberta | 15–16 | Apresentação editorial clara e continuidade da descoberta em catálogo e ficha. Esforço médio para a integração completa. |
| 4 · Operação e escala | 17–19 | Ativação, disponibilidade medida e desempenho com dados representativos. Exigem evidência de uso ou acesso à homologação. |

1. Medir a base, mapear controles e seguir as rotas de autenticação, catálogo, comunidade e administração.
2. Atualizar dependências, uniformizar validação de uploads e endurecer sessão administrativa e configuração do documento.
3. Reduzir repetição de consultas, indexar respostas e fracionar o carregamento do frontend.
4. Refinar catálogo, perfil e ficha. Reutilizar a tipografia, os tokens ciano e violeta, o tema noturno, as capas e os controles existentes.
5. Conectar Top 5, favoritos e notas altas à descoberta. Validar teclado, navegação, estados assíncronos e regressões em SQLite isolado.

**Para você.** A seção do catálogo usa gêneros do Top 5, favoritos e notas de 4 ou 5 estrelas. O Top 5 recebe o maior peso. A seleção prioriza diferentes gêneros e exclui jogos já favoritados, avaliados ou incluídos no Top 5. A produção das sugestões ocorre só em sessão autenticada, com resposta `no-store`. O estado inicial explica como alimentar a seleção. Nenhuma preferência é duplicada em uma nova tabela.

**Jogos semelhantes.** A ficha oferece até três títulos acessíveis por capa, nome, gênero e ano, quando conhecido. A relação é por gênero, com distribuição entre categorias e ordem por volume de avaliações na fonte. O painel vem após as contribuições da comunidade e oferece reconsulta em caso de falha.

| Momento | Experiência local e sinal a medir |
|---|---|
| Primeiros 30 segundos | Busca, exploração por categorias e roleta aparecem como caminhos distintos. Medir tempo até a primeira ficha e taxa de busca sem resultados. |
| Primeiro acesso após cadastro | O Top 5 passa a alimentar as recomendações assim que a etapa existente termina. Medir abandono nessa etapa e visitas à primeira ficha. |
| Descoberta de um jogo | A ficha mantém preço, plataformas, descrição, avaliação, comentários e sugestões. Medir passagem de ficha para ficha e salvamentos originados nas sugestões. |
| Publicação de avaliação ou comentário | Estrelas e feedback de publicação continuam no contexto. Favoritos celebram depois da gravação. Medir sucesso do primeiro envio e falhas recuperadas. |
| Completar perfil | O perfil distingue biblioteca, apresentação pública e recomendações, com CTA explícito de exploração. Medir edição de Top 5 e retorno ao catálogo. |
| Voltar no dia seguinte | A seleção pode mudar conforme a conta registra interesses e conforme o catálogo se atualiza. Os rankings existentes seguem suas coletas. Medir retorno orgânico e abertura das sugestões. |

Favoritos, histórico de avaliações, estatísticas, Top 5, compartilhamento de perfis, interações sociais e rankings já tinham implementação. Listas independentes, feed, destaques de avaliações e novas conquistas ficam para quando dados de uso indicarem uma necessidade concreta. As duas novas seções funcionam a partir dos dados que a pessoa já escolhe registrar.

## Verificação visual por área

| Área | Pontos revisados |
|---|---|
| Catálogo e busca | CTA de exploração, filtros, cards, capas reais no cenário local, hierarquia de títulos, destaque editorial, busca com URL, recuperação, recomendações e largura das prateleiras. |
| Ficha | Entrada direta, capa, gêneros, galeria, comentários, favoritos, notas, estados de carregamento e erro, idade quando aplicável e sugestões por gênero. |
| Biblioteca e roleta | Direcionamento, filtros existentes, estado dos registros legados, entrada de teclado e layout estreito. |
| Comunidade, perfil público e notificações | Diretório, hierarquia de informações, estados vazios, identificação do perfil e navegação. |
| Perfil pessoal e Top 5 | Organização dos dados, edição existente, biblioteca, compartilhamento e acesso ao perfil público. |
| Conta e privacidade | Cadastro, recuperação, verificação, consentimento e continuidade dos fluxos existentes. |
| Administração | Login, acesso direto a subrota, skeleton e separação de recursos do bundle do catálogo. |

## Resultados e comparativo

| Checagem | Resultado |
|---|---|
| `npm --prefix backend test` | 72 na linha de base e 75 após as alterações, todos aprovados. Inclui OAuth do Google com provedor simulado, sessão, moderação, comentários, favoritos, notas, Top 5, cache e validação de mídia. |
| `npm --prefix frontend test -- --maxWorkers=2` | 96 testes em 18 arquivos, todos aprovados. A linha de base também passou nos 96. |
| `npm --prefix frontend run lint`, `npm --prefix frontend run build`, `git diff --check` | Aprovados. O build separado de GitHub Pages com base `/BuscaGames/` também foi gerado. |
| `npm --prefix frontend audit --json` | Zero avisos na árvore completa após as atualizações compatíveis. |
| Playwright com Chromium | 54 visitas a rotas do build local (18 × 3 larguras), sem overflow horizontal no documento ou erros JavaScript sem tratamento. O roteiro adicional passou por teclado, aviso etário, sugestões, favorito, nota, publicação, biblioteca, erro, estado vazio e nova tentativa. |
| Auditoria estática frontend-design-premium | Zero ocorrências no modo estrito. |
| Sondas públicas | Frontend Vercel, GitHub Pages, API direta e API via Vercel retornaram HTTP 200 na janela da auditoria. A página do GitHub Pages continua com o contrato de demonstração estática. |

| Medida | Antes | Depois |
|---|---:|---:|
| JavaScript inicial comprimido | 131,49 kB | 127,23 kB |
| CSS inicial comprimido | 27,92 kB | 26,46 kB |
| JS + CSS inicial comprimido | 159,41 kB | 153,69 kB |
| Execuções da listagem, 30 requisições equivalentes | 30 | 1 |
| Latência mediana no ensaio HTTP local com 20 mil jogos | 15,59 ms | 15,71 ms |
| Paginação de respostas no SQLite | Índice por comentário e autor, com B-tree temporária para ordenar | Índice por comentário e cursor, sem ordenação temporária |
| Lighthouse móvel, desempenho / acessibilidade / SEO | 96 / 100 / 100 | 97 / 100 / 100 |
| FCP e LCP do catálogo | 1,69 s | 2,03 s |
| Tempo total de bloqueio | 146 ms | 111 ms |
| Deslocamento acumulado de layout (CLS) | 0 | 0 |

O ganho no cache aparece no trabalho do SQLite. A latência de ponta a ponta nesse ensaio ficou estável. No Lighthouse 13.9.1, o tempo de bloqueio caiu e o LCP mediano aumentou. O intervalo de LCP se sobrepõe entre as versões, de 1,68 a 2,05 s na base e de 1,68 a 2,06 s no build alterado. As pontuações e tempos da tabela são medianas de três execuções por versão. A primeira versão recebeu a observação `label-content-name-mismatch` apesar dos 100 pontos em acessibilidade. A observação deixou de aparecer nas três execuções finais.

A análise usou o build de produção servido localmente, com capas públicas da IGDB como amostra visual, datas de cenário e base sintética. O Lighthouse usou a emulação móvel padrão com origens externas bloqueadas para manter os recursos estáveis. Core Web Vitals em produção ainda precisam de medição de campo.

As capturas antes e depois, o roteiro de navegação, os JSONs do Lighthouse e o plano SQLite foram produzidos no diretório de evidências do trabalho. As larguras exercitadas foram 320, 390 e 1440 px. A verificação responsiva atesta essas larguras no Chromium e inclui inspeção das capturas, sem auditoria manual em Safari, Firefox ou dispositivos físicos.

A versão publicada foi consultada apenas por HTTP de leitura. A configuração de entrega foi examinada no código e o JSON da Vercel foi validado localmente. Docker e Nginx não estavam disponíveis neste workspace para teste de contêiner. O fluxo real do Google e a confirmação dos novos cabeçalhos na borda dependem de homologação.

## Arquivos modificados

| Área | Arquivos |
|---|---|
| Catálogo e API | `backend/src/server.js`, `backend/src/catalog/discovery.js` |
| Sessões, mídia e SQLite | `backend/src/community/community.js`, `backend/src/account/profileBackground.js` |
| Entrega e dependências | `nginx.conf`, `vercel.json`, `frontend/package.json`, `frontend/package-lock.json` |
| Navegação e catálogo | `frontend/src/app/App.jsx`, `frontend/src/app/ScrollToTop.jsx`, `frontend/src/components/layout/Logo.jsx`, `frontend/src/features/games/pages/{Catalogo,Detalhes,Biblioteca,RoletaGamer}.jsx`, `frontend/public/robots.txt` |
| Componentes, estado e CSS | `frontend/src/features/games/components/{GameDiscovery,GameCard,FeaturedGame,FavoriteButton}.jsx`, `frontend/src/features/games/context/GamesProvider.jsx`, `frontend/src/hooks/useCommunityQuery.js`, `frontend/src/features/games/styles/games.css`, `frontend/src/styles/{layout,responsive}.css` |
| Perfil, comunidade e demais destinos de teclado | `frontend/src/features/account/pages/{Perfil,AccountEmail}.jsx`, `frontend/src/features/account/pages/Perfil.test.jsx`, `frontend/src/features/account/components/LoginDialog.test.jsx`, `frontend/src/features/community/pages/{Comunidade,Notificacoes}.jsx`, `frontend/src/features/topFive/pages/TopFive.jsx`, `frontend/src/pages/Privacidade.jsx` |
| Administração | `frontend/src/features/admin/pages/Admin.jsx` |
| Testes e documentação | `backend/test/discovery.test.js`, `backend/test/profile-background.test.js`, `frontend/src/app/App.test.jsx`, `tests/e2e/product-audit.mjs`, `tests/e2e/README.md`, `backend/README.md`, `DESIGN.md`, este relatório |

## Avaliação de maturidade

As notas são julgamento técnico de 0 a 10 para a revisão do código e da experiência local. Métricas simuladas e verificações automáticas são evidência parcial.

| Dimensão | Antes → depois | Evidência |
|---|---:|---|
| Segurança | 7,0 → 8,2 | Proteções de sessão já existiam. A revisão fechou avisos da árvore npm, validou melhor a mídia e acrescentou controles ao documento e à autorização administrativa. Headers no ambiente real e Google ao vivo aguardam homologação. |
| Desempenho | 7,2 → 7,7 | Carga inicial menor, cache reaproveitado e ausência de ordenação temporária em respostas. A latência local do cenário de cache ficou estável e ainda faltam distribuições de produção. |
| Design | 7,3 → 8,2 | A identidade noturna e as capas continuam no centro. Busca mais legível no desktop, destaque editorial com hierarquia clara e novos cards responsivos. |
| Usabilidade | 7,0 → 8,1 | Recuperação na ficha, páginas de erro explícitas, orientação por estado e uso das preferências existentes. A conclusão obrigatória do Top 5 ainda pesa na primeira sessão. |
| Acessibilidade | 7,0 → 8,0 | Atalho funcional, títulos hierárquicos, nomes visíveis expostos a tecnologias assistivas e redução de movimento respeitada. Auditoria manual com leitor de tela continua pendente. |
| Qualidade do código | 7,4 → 8,1 | Validador PNG compartilhado, uso de componentes existentes e testes de isolamento e cache. `community.js` ainda concentra responsabilidades de muitas rotas. |
| Engajamento | 6,9 → 8,0 | Top 5, notas e favoritos alimentam descoberta. A ficha tem uma saída contextual para mais jogos. O efeito sobre retorno depende de uso real. |
| Maturidade do produto | 7,0 → 7,8 | Jornada de descoberta mais completa, build e rotas verificados. Observabilidade contínua, SEO de fichas e ensaio de restauração seguem pendentes. |

## Pendências e próximas versões

1. **Homologação e continuidade operacional.** Ensaiar backup e restauração do SQLite, medir o tempo de criação do índice em uma cópia representativa e validar os cabeçalhos reais do proxy e da Vercel. Executar login Google de ponta a ponta com uma conta de teste em homologação.
2. **SEO público.** Considerar pré-renderização das fichas públicas, sitemap limitado a URLs válidas, status HTTP real para ausentes e metadados sociais por ficha. Medir indexação em Search Console.
3. **Capacidade e disponibilidade.** Acompanhar p95, bibliotecas grandes, defasagem de IGDB/Steam e a série de disponibilidade da API. Para a CSP, testar uma política de carregamento em modo de relatório antes de restringir scripts, fontes, imagens e frames.
4. **Ativação.** Testar uma etapa de Top 5 adiável e medir taxas de primeira ficha, primeira avaliação e retorno. Validar recomendações com jogadores de gostos diferentes antes de adicionar sinais ou notificações.
