# Testes no navegador

Execute a partir da **raiz do repositório**, com Node.js 24, dependências do
frontend instaladas, Microsoft Edge e Playwright disponível. Esses scripts
ficavam em `evidencias/`; agora ficam separados dos arquivos que produzem.

Se Playwright não estiver na resolução normal de módulos, defina
`PLAYWRIGHT_MODULE` com o caminho para a instalação existente. Ele é usado
somente na verificação e não é dependência da aplicação.

| Comando | Cobertura |
| --- | --- |
| `node tests/e2e/account-email-browser.mjs` | Cadastro, verificação, recuperação, sessão, falhas e 320px |
| `node tests/e2e/notifications-browser.cjs` | Contador, leitura, email, erros, teclado, visitante e 320px |
| `node tests/e2e/skeleton-browser.cjs` | Skeletons em nove rotas, desktop/mobile, falhas e movimento reduzido |
| `node tests/e2e/admin-browser.mjs` | Login e operações administrativas |
| `node tests/e2e/admin-responsive.mjs` | Dez seções, 16 viewports, dados extensos, menu, login, diálogo e erro; coleta evidências sem reprovar automaticamente cortes internos |
| `node tests/e2e/top-five-browser.cjs` | Cadastro verificado, Top 5, avaliação, edição, falhas e seis larguras |
| `node tests/e2e/playing-browser.cjs` | Jogando agora: seleção, validação, falha, horímetro, perfil público e seis larguras |
| `node tests/e2e/pwa-browser.cjs` | Após o build, valida instalação Chromium, cache, rotas, sessão e tutorial PWA |
| `node tests/e2e/community-browser.cjs` | Perfis públicos, seguidores e curtidas |
| `node tests/e2e/replies-browser.cjs` | Respostas, limites, falha de envio, teclado e mobile |
| `node tests/e2e/cookies-session-browser.cjs` | Cookies e estado da sessão |
| `node tests/e2e/favorite-browser.cjs` | Favoritos e movimento |
| `node tests/e2e/profile-background-browser.cjs` | Envio, persistência e remoção de capa |
| `node tests/e2e/profile-social-browser.cjs` | Conexões e conteúdo dos perfis |
| `node tests/e2e/rating-browser.cjs` | Notas, teclado e animações |
| `node tests/e2e/responsive-browser.cjs` | Layout e controles em telas estreitas |
| `node tests/e2e/product-audit.mjs` | Build de produção, 18 rotas em 320/390/1440px, teclado, sugestões, aviso etário, contribuições, biblioteca e recuperação da ficha |

Os scripts iniciam servidores locais temporários e usam respostas simuladas ou
SQLite em memória. Execute um por vez: alguns usam portas fixas. Capturas ficam
em `evidencias/capturas/`; resultados JSON ficam em `evidencias/resultados/`.

Os testes de componente continuam junto do código em `frontend/src/`; os testes
da API continuam em `backend/test/`. São executados pelos comandos npm existentes
e pela integração contínua. Os scripts desta pasta são verificações adicionais.

Para a auditoria de produto, gere primeiro `npm --prefix frontend run build`.
O teste abre um servidor HTTP local e SQLite em memória. Verifique os
resultados em `BUSCAGAMES_ARTIFACTS`, ou no diretório padrão
`evidencias/resultados/product-audit/`. As capas podem ser fornecidas no
subdiretório `covers/` com os nomes do próprio cenário. Na ausência de uma
capa o teste usa a marca local. `BUSCAGAMES_BROWSER` pode indicar um
executável Chromium ou Edge local. `BUSCAGAMES_BASELINE` pode apontar para
um build anterior para gerar capturas comparáveis. Para medir Lighthouse,
informe `LIGHTHOUSE_MODULE` com o caminho do pacote instalado fora do
projeto e use `BUSCAGAMES_AUDIT_MODE=metrics` para medir sem repetir a
navegação funcional.
