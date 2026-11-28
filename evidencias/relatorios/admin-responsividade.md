# Auditoria das telas administrativas — 17/11/2026

## Resultado
A estrutura se adapta às larguras verificadas, mas não deve ser considerada plenamente aprovada: há perda visual de números no teste de estresse, sobreposição de identidade e compressão excessiva das tabelas. Revisão realizada com Frontend Design Premium e frontend-design. Nenhum arquivo da aplicação foi alterado; foram adicionados teste reproduzível e evidências.

## Cobertura e método
- Edge/Chromium headless local, API real e SQLite em memória. Nenhuma conta ou banco de produção foi usado.
- Dez seções: Dashboard, Usuários, Verificações, Administradores, Auditoria, Atividades, Rotina, Vínculos, Chat e Relatórios; login e erro de consulta.
- 16 viewports (pixels CSS): 320×568, 360×800, 390×844, 568×320, 667×375, 760×900, 761×900, 768×1024, 820×1180, 1000×768, 1001×768, 1024×768, 1280×720, 1440×900, 1920×1080 e 2560×1080.
- 160 combinações de rota/tamanho; 60 combinações com dados extensos/menu expandido ou recolhido; um diálogo em paisagem; um erro; quatro logins: **226 registros**.
- Teste de estresse usa respostas interceptadas com as colunas da API, nomes sem espaços, e-mails extensos, números 123.456.789 e paginação de 99 páginas. Não representa volume real do produto. Listas sem registros no banco local são vazias na matriz principal; Atividades, Vínculos e Chat recebem linhas sintéticas na matriz de estresse.
- Inspeção geométrica distingue a rolagem interna intencional das tabelas do transbordamento externo. Capturas selecionadas foram inspecionadas visualmente. Zero erros JavaScript e zero transbordamentos externos detectados **não significam ausência de conteúdo cortado internamente**.

## Achados priorizados

### P2 — Cards cortam valores grandes
Em Dashboard e Relatórios, números extensos não cabem nas células. Na captura long-dashboard-320.png, 123.456.789 aparece cortado, sem alternativa para consultar o total. A grade tem duas colunas no celular e overflow:hidden, e o dd não possui regra de ajuste/quebra. Fonte: frontend/src/features/admin/styles/admin.css:21–23,28.
Recomendação: permitir que a grade/número se adapte à largura disponível, preservando o valor completo. Validar limites realistas do catálogo e relatórios, além do estresse de nove dígitos.

### P2 — Tabelas comprimidas na transição para desktop
Em 761px, a barra lateral ocupa 15rem enquanto a tabela perde o min-width aplicado somente até 760px. Em Usuários, até o cabeçalho Status quebra em “Stat/us”; valores e colunas ficam difíceis de comparar. O mesmo mecanismo afeta as demais listas. A rolagem interna existe, mas não protege uma largura legível das colunas. Fonte: admin.css:2,24,28.
Recomendação: manter largura mínima por tipo de tabela também em tablets e decidir o breakpoint da navegação pela largura útil do conteúdo. Preservar rolagem horizontal local e seus controles de teclado.

### P2 — Nome longo fica sob o botão do menu
Em 320px com nome extenso, o botão absoluto de recolher menu cobre parte do nome. O texto quebra, mas não reserva a área do botão. Evidência: long-usuarios-320.png e long-dashboard-320.png. Fonte: admin.css:6,9,28.
Recomendação: reservar espaço para o controle ou posicioná-lo em coluna própria; verificar também o menu recolhido.

### P3 — Menu aberto ocupa a primeira tela em celulares
O título Dashboard começa em y=542 em 320×568 e em y=490 em 568×320. O usuário precisa rolar antes de alcançar os dados. São dez links mais identidade, logo e saída; não é corte de conteúdo, mas custo de navegação repetido. Fonte: Admin.jsx:167,215–222; admin.css:28.
Recomendação: adotar apresentação inicial compacta em telas estreitas, com indicação clara da seção e acesso explícito ao menu; preservar escolha do usuário ao navegar.

### P3 — Título da aba não identifica a seção
Todas as seções mantêm o título genérico em vez de identificar Usuários, Auditoria etc. Isso dificulta alternar entre abas administrativas. Admin.jsx não atualiza document.title, enquanto Perfil e Comunidade já o fazem.
Recomendação: aplicar o título da seção e definir foco de entrada após navegação, aproveitando o h1 existente.

### P3 — Controle do menu pequeno para toque confortável
O botão de menu mede aproximadamente 25px, acima de 24px, mas abaixo da recomendação de conforto de 44px. Não é, isoladamente, uma reprovação WCAG. A proximidade com o nome agrava o uso em celular. Recomenda-se ampliar a área acionável sem ampliar necessariamente o ícone.

## O que funcionou
- Rolagem horizontal das tabelas fica no próprio painel, sem alargar a página.
- Grades de métricas e gráficos mudam de composição; desktop largo mantém limite de leitura.
- Menu recolhível e paginação permanecem disponíveis nos testes de estresse.
- Login cabe nas larguras verificadas e usa rolagem vertical natural nas telas baixas.
- Diálogo de concessão de acesso cabe em 568×320; Cancelar recebe foco e Escape fecha.
- Script funcional existente passou: login inválido/válido, revisão, bloqueio/desbloqueio, banimento com cancelamento e falha recuperável, restauração de foco, chat, menu móvel e logout.
- Erro 503 exibe mensagem e Tentar novamente. A navegação administrativa desaparece nesse estado (Admin.jsx:196), ponto de melhoria de continuidade.

## Verificações
- Auditor Premium strict: zero achados estáticos. JSON em ../auditorias/admin-responsive-premium.json.
- npm --prefix frontend run lint: passou.
- npm --prefix frontend run build: passou.
- node tests/e2e/admin-responsive.mjs: 226 cenários concluídos, zero erros JavaScript, zero overflow externo detectado.
- node tests/e2e/admin-browser.mjs: passou.
- Suíte geral inicial: 68 testes passaram, 7 falharam em 5 arquivos; inclui timeout de Biblioteca e falhas fora da área administrativa. Reexecução serial registrada em ../resultados/admin-review-unit.log; **resultado serial: 74 passaram e 1 falhou**, em Perfil.test.jsx, na expectativa de foco do campo de nickname (linha 30). A suíte geral portanto não está verde; esse fluxo não foi alterado nesta auditoria.

## Limites
Não houve validação em aparelhos físicos, Safari/WebKit ou Firefox, teclado virtual real, leitor de tela, zoom real de navegador a 200%, contraste automatizado, modo forced-colors, offline ou matriz dedicada de carregamento lento. Reduzir o viewport não equivale a validar zoom real. Google OAuth não foi executado; estava indisponível no ambiente local. Dados extensos são sintéticos. Os achados são recomendações de revisão, não correções aplicadas.

## Reprodução e evidências
Use PLAYWRIGHT_MODULE conforme tests/e2e/README.md e execute da raiz: node tests/e2e/admin-responsive.mjs. O script inicia e encerra servidores e banco temporários. O Windows exigiu execução fora do isolamento para acesso localhost.
Resultados: ../resultados/admin-responsive.json. Capturas: ../capturas/admin-responsive/. O JSON registra geometria, rolagem das tabelas, título, controles pequenos e posição do título em cada cenário. As capturas são de página inteira, não somente da área visível inicial.
