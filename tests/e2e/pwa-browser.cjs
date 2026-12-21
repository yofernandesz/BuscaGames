const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash, scryptSync } = require('node:crypto');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const { openCatalog, upsertGames } = await import('../../backend/src/catalog/catalog.js');
  const { createApp } = await import('../../backend/src/server.js');
  const { preview } = await import('../../frontend/node_modules/vite/dist/node/index.js');
  const db = openCatalog(':memory:');
  const password = 'nuvem-lunar-unica';
  const salt = 'test-fixture-salt';
  const hash = 'scrypt-v2$' + scryptSync(password, salt, 64, { N: 16384, r: 8, p: 5 }).toString('hex');
  for (const id of [1, 2]) {
    db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(id, `Pessoa ${id}`, `pwa${id}@example.com`, hash, salt);
  }
  upsertGames(db, [{ id: 7, name: 'Jogo de verificação' }]);
  const api = createApp(db);
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  const sw = readFileSync('frontend/dist/sw.js', 'utf8');
  const offline = readFileSync('frontend/dist/offline.html', 'utf8');
  let version = 1;
  const web = await preview({
    root: 'frontend',
    plugins: [{
      name: 'pwa-test-release',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/sw.js') {
            res.setHeader('Content-Type', 'text/javascript');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(version === 1 ? sw : sw.replace(/(url:"offline\.html",revision:)"[^"]+"/, '$1"browser-test-v2"'));
          } else if (version === 2 && req.url.startsWith('/offline.html')) {
            res.setHeader('Content-Type', 'text/html');
            res.end(offline.replace('Você está sem conexão', 'Você está sem conexão (v2)'));
          } else next();
        });
      },
    }],
    preview: { host: '127.0.0.1', port: 0, proxy: { '/api': `http://127.0.0.1:${api.address().port}` } },
  });
  const origin = `http://127.0.0.1:${web.httpServer.address().port}`;
  const options = process.env.BUSCAGAMES_BROWSER ? { executablePath: process.env.BUSCAGAMES_BROWSER, args: ['--no-sandbox'] } : { channel: 'msedge' };
  let browser;
  let regular;
  try {
    browser = await chromium.launch({ ...options, headless: true });
    const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const mobile = await browser.newContext({
      viewport: { width: 390, height: 720 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    });
    async function login(context, account = 1) {
      const response = await context.request.post(origin + '/api/auth/login', {
        data: { email: `pwa${account}@example.com`, password },
        headers: { 'X-BuscaGames-Request': '1' },
      });
      assert.equal(response.status(), 200);
    }
    await Promise.all([login(desktop), login(mobile)]);
    const manifestResponse = await desktop.request.get(origin + '/manifest.webmanifest');
    assert.match(manifestResponse.headers()['content-type'], /manifest\+json|application\/json/);
    const manifest = await manifestResponse.json();
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.start_url, '/');
    for (const icon of manifest.icons) {
      const body = await desktop.request.get(new URL(icon.src, origin).href).then(r => r.body());
      const [width, height] = icon.sizes.split('x').map(Number);
      assert.equal(body.readUInt32BE(16), width);
      assert.equal(body.readUInt32BE(20), height);
    }

    const primary = await mobile.newPage();
    await primary.goto(origin);
    const dialog = primary.locator('dialog.pwa-tutorial');
    await dialog.waitFor();
    const title = dialog.getByRole('heading', { name: 'Leve o BuscaGames com você.' });
    assert.equal(await title.evaluate(el => document.activeElement === el), true);
    await primary.keyboard.press('Tab');
    assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true);
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    if (process.env.PWA_SCREENSHOTS) await primary.screenshot({ path: `${process.env.PWA_SCREENSHOTS}/onboarding-ios.png` });
    await dialog.getByRole('button', { name: 'Ver como instalar' }).click();
    await dialog.getByText('Abra o menu Compartilhar').waitFor();
    await dialog.getByRole('button', { name: 'Continuar' }).click();

    let blocked = true;
    await primary.route('**/api/auth/pwa-install-tutorial', route => blocked ? route.abort('failed') : route.continue());
    await primary.keyboard.press('Escape');
    await dialog.getByRole('alert').waitFor();
    assert.equal(db.prepare('SELECT seen_at FROM pwa_install_tutorial WHERE user_id=1').get().seen_at, null);
    const other = await desktop.newPage();
    await other.goto(origin);
    assert.equal((await desktop.request.get(origin + '/api/auth/me').then(r => r.json())).user.pwaInstallTutorialAvailable, false);
    blocked = false;
    await dialog.getByRole('button', { name: 'Concluir' }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(db.prepare('SELECT seen_at FROM pwa_install_tutorial WHERE user_id=1').get().seen_at);
    assert.equal(await other.locator('dialog.pwa-tutorial[open]').count(), 0);

    await other.goto(origin + '/perfil');
    const settings = other.getByRole('button', { name: 'Como instalar o BuscaGames' });
    await settings.click();
    const manual = other.locator('dialog.pwa-tutorial');
    await manual.waitFor();
    if (process.env.PWA_SCREENSHOTS) await other.screenshot({ path: `${process.env.PWA_SCREENSHOTS}/onboarding-desktop.png` });
    if (process.env.AXE_MODULE) {
      await other.addScriptTag({ path: process.env.AXE_MODULE });
      const violations = await other.evaluate(async () => (await window.axe.run('dialog.pwa-tutorial', {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'],
      })).violations.map(({ id, nodes }) => ({ id, elements: nodes.map(node => node.target) })));
      assert.deepEqual(violations, []);
    }
    await manual.getByRole('button', { name: 'Agora não' }).click();
    assert.equal(await settings.evaluate(el => document.activeElement === el), true);
    await other.getByRole('button', { name: 'Sair da conta' }).click();
    await other.getByText('Sem sessão iniciada', { exact: true }).waitFor();
    await login(desktop);
    await other.goto(origin);
    assert.equal((await desktop.request.get(origin + '/api/auth/me').then(r => r.json())).user.pwaInstallTutorialAvailable, false);
    assert.equal(await other.locator('dialog.pwa-tutorial[open]').count(), 0);

    const installed = await browser.newContext();
    await installed.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await login(installed, 2);
    const app = await installed.newPage();
    await app.goto(origin);
    await app.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await app.waitForTimeout(2700);
    assert.equal(await app.locator('dialog.pwa-tutorial[open]').count(), 0);
    assert.equal(db.prepare('SELECT 1 FROM pwa_install_tutorial WHERE user_id=2').get(), undefined);

    await other.goto(origin + '/jogo/igdb-7');
    await other.getByRole('heading', { name: 'Jogo de verificação' }).waitFor();
    await other.reload();
    await other.getByRole('heading', { name: 'Jogo de verificação' }).waitFor();
    await other.waitForFunction(() => navigator.serviceWorker.controller !== null);
    regular = await chromium.launchPersistentContext('', { ...options, headless: true });
    const installPage = regular.pages()[0];
    await installPage.goto(origin);
    await installPage.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const devtools = await regular.newCDPSession(installPage);
    const installability = await devtools.send('Page.getInstallabilityErrors');
    assert.deepEqual(installability.installabilityErrors, []);
    await regular.close();
    regular = undefined;
    await desktop.setOffline(true);
    assert.equal(await other.evaluate(() => fetch('/api/auth/me').then(() => true, () => false)), false);
    await other.reload();
    await other.getByRole('heading', { name: 'Você está sem conexão' }).waitFor();
    await desktop.setOffline(false);
    await other.getByRole('button', { name: 'Tentar novamente' }).click();
    await other.getByRole('heading', { name: 'Jogo de verificação' }).waitFor();
    const cacheEntries = () => other.evaluate(async () => {
      const entries = await Promise.all((await caches.keys()).map(async key => (await (await caches.open(key)).keys()).map(r => new URL(r.url).pathname + new URL(r.url).search)));
      return entries.flat();
    });
    const beforeUpdate = await cacheEntries();
    assert.ok(beforeUpdate.some(path => /^\/offline\.html\?/.test(path)));
    assert.ok(beforeUpdate.every(path => /^\/(assets\/|pwa\/|manifest\.webmanifest\?|offline\.html\?)/.test(path)), beforeUpdate.join('\n'));
    version = 2;
    await other.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update().then(() => {}));
    await other.getByRole('button', { name: 'Atualizar agora' }).waitFor();
    await other.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting));
    await Promise.all([
      other.waitForEvent('framenavigated', frame => frame === other.mainFrame()),
      other.getByRole('button', { name: 'Atualizar agora' }).click(),
    ]);
    await other.getByRole('heading', { name: 'Jogo de verificação' }).waitFor();
    await other.waitForFunction(async () => (await caches.match('/offline.html?__WB_REVISION__=browser-test-v2')) !== undefined);
    assert.deepEqual((await cacheEntries()).filter(path => path.startsWith('/offline.html')), ['/offline.html?__WB_REVISION__=browser-test-v2']);
    await desktop.setOffline(true);
    await other.reload();
    await other.getByRole('heading', { name: 'Você está sem conexão (v2)' }).waitFor();
    console.log('PWA: manifest, instalação Chromium, cache atualizado, offline, rotas, sessão, onboarding iOS, reabertura e confirmação entre contextos aprovados.');
  } finally {
    await regular?.close();
    await browser?.close();
    await web.close();
    await new Promise(resolve => api.close(resolve));
    db.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
