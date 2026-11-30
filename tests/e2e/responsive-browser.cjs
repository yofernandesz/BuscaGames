const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const { createServer } = await import('../../frontend/node_modules/vite/dist/node/index.js');
  const server = await createServer({ root: 'frontend', server: { host: '127.0.0.1', port: 5179, strictPort: true } });
  await server.listen();
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const page = await browser.newPage({ viewport: { width: 320, height: 800 }, hasTouch: true, reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('buscagames:cookie-choice', 'rejected'));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let signedIn = true;
    const game = { id: 'igdb-1', title: 'Uma aventura extraordinária: a edição definitiva de uma longa jornada', modes: ['Um jogador', 'Multijogador'], genres: ['Aventura', 'RPG'], platforms: ['PC', 'PlayStation 5'], summary: 'Uma descrição de jogo para verificar a quebra de linhas e o acesso aos controles em todas as telas.', priceStatus: 'no_source', cover: '', releaseDate: '2026-01-01' };
    const cover = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#31215b"/><circle cx="100" cy="150" r="64" fill="#34f0e0"/></svg>')}`;
    const games = [{ ...game, cover }, { ...game, id: 'igdb-2', title: 'Outro jogo', cover: 'https://images.igdb.com/cover-unavailable.png' }, { ...game, id: 'igdb-3', title: 'Jogo sem capa' }];
    const playStation = { games: games.map((entry, index) => ({ ...entry, rank: index + 1 })), selection: 'chart', collectedAt: '2026-11-28T12:00:00Z', sourceUrl: 'https://ps-timetracker.com/statistic/last-7-days' };
    const user = { id: 1, name: 'JogadorComUmNomeExtensoParaValidarQuebrasDeLinha', email: 'jogador.com.endereco.extenso.para.validar.layout@example.com', favorites: ['igdb-1', 'igdb-2', 'igdb-3'], ratings: { 'igdb-1': 5, 'igdb-2': 2 }, commentCount: 1 };
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      let data;
      if (path === '/api/auth/me') data = { user: signedIn ? user : null };
      else if (path.endsWith('/comments')) data = { comments: [{ id: 1, userId: 2, author: 'Outro jogador', body: 'Comentário para validar o conteúdo. '.repeat(10), createdAt: '2026-11-03T12:00:00Z', rating: 4 }], own: null, nextCursor: null };
      else if (/\/games\/igdb-/.test(path)) data = games.find(g => path.endsWith(g.id)) || { ...game, id: 'igdb-52189' };
      else data = { games, total: 2, hasMore: false, status: {}, sections: ['weekly', 'trending', 'retro', 'classics', 'new', 'upcoming'].map((id, index) => ({ id, title: ['Interesse da semana', 'Em alta', 'Retrô', 'Clássicos', 'Novidades', 'Próximos lançamentos'][index], games, total: 2, hasMore: false })), catalog: { games, total: 2, hasMore: false } };
      return route.fulfill({ json: path === '/api/home' ? { ...data, playStation } : data });
    });
    await page.route('https://images.igdb.com/**', route => route.abort());
    async function inspect(label, screenshot = false) {
      await page.evaluate(() => document.fonts.ready);
      const findings = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        const outside = [...document.querySelectorAll('body *')].filter(el => {
          if (!(el instanceof HTMLElement) || el.matches('option, script, style') || !el.getClientRects().length) return false;
          let parent = el.parentElement;
          while (parent && parent !== document.body) {
            const css = getComputedStyle(parent);
            if (['auto', 'scroll'].includes(css.overflowX) && parent.scrollWidth > parent.clientWidth + 2) return false;
            parent = parent.parentElement;
          }
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && (rect.left < -1 || rect.right > width + 1);
        }).map(el => ({ element: `${el.tagName.toLowerCase()}.${el.className}`, text: el.textContent.trim().slice(0, 70), right: Math.round(el.getBoundingClientRect().right) })).slice(0, 12);
        const wrappedStars = [...document.querySelectorAll('.star-rating-group')].filter(el => new Set([...el.children].map(child => Math.round(child.getBoundingClientRect().top))).size > 1).length;
        return { overflow: document.documentElement.scrollWidth > width + 1, outside, wrappedStars };
      });
      results.push({ label, viewport: page.viewportSize(), ...findings });
      fs.writeFileSync('evidencias/resultados/responsive-results.json', JSON.stringify({ errors, results }, null, 2));
      if (screenshot) await page.screenshot({ path: `evidencias/capturas/responsive-${label}.png`, fullPage: true });
    }
    async function open(path) {
      await page.goto(`http://127.0.0.1:5179${path}`);
      if (path === '/' || path.startsWith('/?')) await page.locator('.card').first().waitFor();
      if (path === '/biblioteca') await page.locator('.library-card').first().waitFor();
      if (path.startsWith('/jogo')) await page.locator('.details-title').waitFor();
    }
    const routes = [['catalogo', '/'], ['busca', '/?q=aventura'], ['biblioteca', '/biblioteca'], ['detalhes', '/jogo/igdb-1'], ['perfil', '/perfil'], ['privacidade', '/privacidade']];
    for (const width of [320, 375, 390, 768, 812, 1024, 1440]) {
      await page.setViewportSize({ width, height: width === 812 ? 375 : 900 });
      for (const [label, path] of routes) {
        await open(path);
        await inspect(`${label}-${width}`, width === 320 && ['biblioteca', 'perfil'].includes(label));
        if (label === 'catalogo') {
          const ranking = page.getByRole('list', { name: 'Mais jogados no PlayStation' });
          assert.deepEqual(await ranking.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href'))),
            games.map(entry => `/jogo/${entry.id}`));
        }
        if (label === 'catalogo' || label === 'busca') {
          const card = page.locator('.card').first();
          assert.equal(await card.getByRole('link', { name: 'Ver detalhes', exact: true }).count(), 0);
          assert.ok(await card.locator('.game-offer').evaluate(offer =>
            Math.abs(offer.getBoundingClientRect().width - offer.parentElement.querySelector('.card-title').getBoundingClientRect().width) < 1));
        }
        if (label === 'biblioteca') {
          assert.equal(await page.locator('.library-card').getByRole('link', { name: 'Ver detalhes', exact: true }).count(), 0);
        }
        if (label === 'biblioteca' && [320, 768, 1440].includes(width)) {
          if (width !== 1440) {
            await page.getByRole('button', { name: 'Visualizar estatísticas' }).click();
            await inspect(`estatisticas-${width}`);
          }
          const card = page.locator('.library-card').filter({ has: page.getByRole('heading', { name: game.title, exact: true }) });
          const coverImage = card.getByRole('img', { name: `Capa de ${game.title}` });
          await coverImage.scrollIntoViewIfNeeded();
          await coverImage.evaluate(img => img.decode());
          const missingImage = page.locator('.library-cover .game-image-empty');
          await missingImage.waitFor();
          assert.ok(await missingImage.evaluate(panel => panel.scrollHeight <= panel.clientHeight + 1));
          const covers = page.locator('.library-cover');
          const measureCovers = () => covers.evaluateAll(links => links.map(link => {
            const { width, height } = link.getBoundingClientRect();
            return { width, height };
          }));
          const closed = await measureCovers();
          const toggle = card.getByRole('button', { name: 'Ver comentários' });
          await toggle.focus();
          await page.keyboard.press('Enter');
          const comment = card.getByText('Comentário para validar o conteúdo.', { exact: false });
          await comment.waitFor();
          assert.deepEqual(await measureCovers(), closed, `Capas mudaram de tamanho ao abrir comentários em ${width}px`);
          const coverBox = await coverImage.boundingBox();
          const commentsBox = await card.locator('.comments').boundingBox();
          assert.ok(Math.abs(coverBox.height - coverBox.width * 4 / 3) < 1, `Área da capa deve manter 3:4 em ${width}px`);
          assert.equal(await coverImage.evaluate(img => getComputedStyle(img).objectFit), 'contain');
          assert.ok(commentsBox.y >= coverBox.y + coverBox.height - 1);
          assert.ok(await card.locator('.comments').evaluate(panel => panel.clientWidth > panel.parentElement.clientWidth * .9));
          await inspect(`comentarios-${width}`, width !== 768);
          await card.getByRole('button', { name: 'Ocultar comentários' }).click();
          await comment.waitFor({ state: 'hidden' });
          assert.deepEqual(await measureCovers(), closed);
        }
        if (label === 'catalogo' && width === 320) {
          await page.locator('.filter-trigger').click();
          await inspect('filtros-320');
          await page.locator('#categoryFilter').focus();
          await page.keyboard.press('ArrowDown');
          await page.keyboard.press('Escape');
        }
      }
    }
    await page.setViewportSize({ width: 320, height: 800 });
    await open('/');
    await page.getByRole('link', { name: `Abrir ficha de ${game.title}`, exact: true }).first().tap();
    await page.waitForURL('**/jogo/igdb-1');
    await open('/biblioteca');
    await page.getByRole('link', { name: game.title, exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/jogo/igdb-1');
    signedIn = false;
    for (const size of [{ width: 320, height: 640 }, { width: 768, height: 1024 }, { width: 812, height: 375 }]) {
      await page.setViewportSize(size);
      await open('/perfil');
      await inspect(`visitante-${size.width}`);
      await page.locator('.header-login').click();
      await page.getByRole('dialog').waitFor();
      await inspect(`login-${size.width}`);
      await page.getByRole('dialog').getByRole('button', { name: 'Criar uma conta', exact: true }).click();
      await page.getByRole('dialog').getByLabel('Confirmar senha').scrollIntoViewIfNeeded();
      await inspect(`cadastro-${size.width}`, size.width === 320);
      const dialog = page.getByRole('dialog');
      assert(await dialog.evaluate(el => el.clientHeight <= innerHeight && el.scrollWidth <= el.clientWidth + 1));
      await page.keyboard.press('Escape');
      assert.equal(await dialog.count(), 0);
    }
    // 640 CSS px corresponds to the reflow area of a 1280px window at 200% zoom.
    signedIn = true;
    await page.setViewportSize({ width: 640, height: 450 });
    await open('/biblioteca'); await inspect('reflow-640');
    await page.getByRole('button', { name: 'Visualizar estatísticas' }).click(); await inspect('reflow-estatisticas-640');
    fs.writeFileSync('evidencias/resultados/responsive-results.json', JSON.stringify({ errors, results }, null, 2));
    const findings = results.filter(r => r.overflow || r.outside.length || r.wrappedStars);
    console.log(JSON.stringify({ errors, scenarios: results.length, findings }, null, 2));
    assert.equal(errors.length, 0, 'Erros de execução no navegador');
    assert.equal(findings.length, 0, 'Falhas de responsividade; consulte responsive-results.json');
  } finally { await browser?.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
