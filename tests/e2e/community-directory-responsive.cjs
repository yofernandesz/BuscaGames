const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const { createServer } = await import('../../frontend/node_modules/vite/dist/node/index.js');
  const server = await createServer({ root: 'frontend', server: { host: '127.0.0.1', port: 0 } });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge' });
    const page = await browser.newPage();
    await page.addInitScript(() => localStorage.setItem('buscagames:cookie-choice', 'rejected'));
    const users = ['Bruno', 'Ana', 'Z'.repeat(95)].map((name, id) => ({
      id: id + 1, name, favoriteCount: 12, ratingCount: 3, followerCount: 0,
    }));
    await page.route('**/api/**', route => {
      const url = new URL(route.request().url());
      const matches = users.filter(player => player.name.includes(url.searchParams.get('q') || ''));
      return route.fulfill({ json: url.pathname === '/api/users'
        ? { users: matches, total: matches.length, pages: 1, page: 1 } : { user: null } });
    });
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/comunidade', { waitUntil: 'domcontentloaded' });
    for (const width of [320, 375, 401, 768, 801, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.getByRole('heading', { name: 'Bruno' }).waitFor();
      await page.getByRole('searchbox').fill('Bruno');
      const overflowing = await page.locator('main :is(button, article, h1, h2, h3, dt, dd)').evaluateAll(nodes =>
        nodes.filter(node => {
          const bounds = node.getBoundingClientRect();
          return node.offsetWidth && (bounds.right > innerWidth + .5 || bounds.left < 0 || node.scrollWidth > node.clientWidth + 2);
        }).map(node => node.tagName + '.' + node.className));
      assert.deepEqual(overflowing, [], 'Conteúdo fora dos limites em ' + width + 'px');
      await page.getByRole('button', { name: 'Buscar', exact: true }).click();
      await page.getByText('1 perfil', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Limpar busca de jogadores' }).click();
      await page.getByText('3 perfis', { exact: true }).waitFor();
      console.log(width + 'px OK');
    }
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
