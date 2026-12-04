const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const { openCatalog, upsertGames } = await import('../../backend/src/catalog/catalog.js');
  const { createApp } = await import('../../backend/src/server.js');
  const { testMailbox } = await import('../../backend/test-support/accountEmail.js');
  const { createServer } = await import('../../frontend/node_modules/vite/dist/node/index.js');
  const db = openCatalog(':memory:');
  const mailbox = testMailbox();
  const names = ['Celeste', 'Hades', 'Portal', 'Hollow Knight', 'Journey', 'O jogo de aventura cujo nome é propositalmente bastante longo'];
  upsertGames(db, names.map((name, index) => ({
    id: index + 1, name, cover: { image_id: 'test-cover' }, genres: [{ name: 'Adventure' }],
    first_release_date: 1546300800,
  })));
  const api = createApp(db, false, mailbox.deliver);
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  const server = await createServer({ root: 'frontend', server: { host: '127.0.0.1', port: 0, proxy: { '/api': `http://127.0.0.1:${api.address().port}` } } });
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('buscagames:cookie-choice', 'rejected'));
    const credentials = { name: 'Jogador Top', email: 'top@example.com', password: 'nuvem-lunar-unica', passwordConfirmation: 'nuvem-lunar-unica' };
    const post = (path, data) => page.request.post(origin + path, { data, headers: { 'X-BuscaGames-Request': '1' } });
    const login = () => post('/api/auth/login', credentials);
    assert.equal((await post('/api/auth/register', credentials)).status(), 201);
    assert.equal((await login()).status(), 202);
    assert.equal((await post('/api/auth/verify-email', { token: mailbox.token(credentials.email) })).status(), 200);
    assert.equal((await login()).status(), 200);

    const welcome = page.getByRole('heading', { name: 'Todo gamer tem seus favoritos. Quais são os seus?' });
    const confirm = page.getByRole('button', { name: 'Confirmar meu Top 5' });
    const search = page.getByRole('searchbox', { name: 'Buscar jogos pelo nome' });
    const pick = name => page.getByRole('button', { name: `Selecionar ${name}`, exact: true });
    const slots = page.locator('.top-five-ranking li');
    await page.goto(origin + '/biblioteca', { waitUntil: 'domcontentloaded' });
    await welcome.waitFor();
    await pick('Celeste').click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await welcome.waitFor();
    assert.equal(await confirm.isDisabled(), true);

    await page.route('**/api/games?*', route => route.abort(), { times: 1 });
    await search.fill('portal');
    await page.getByText('Não foi possível buscar jogos agora.').waitFor();
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await pick('Portal').waitFor();
    await search.fill('sem jogo assim');
    await page.getByText('Buscando jogos…').waitFor({ state: 'attached' });
    await page.getByText('Nenhum jogo encontrado. Tente outro nome.').waitFor();
    await search.fill('');
    for (const name of names.slice(0, 5)) await pick(name).click();
    assert.equal(await pick(names[5]).isDisabled(), true);
    assert.equal(await pick('Celeste').getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Subir Hades' }).focus();
    await page.keyboard.press('Enter');
    assert.match(await slots.first().innerText(), /Hades/);
    await slots.nth(2).locator('[draggable]').dragTo(slots.first());
    assert.match(await slots.first().innerText(), /Portal/);

    const widths = [360, 390, 768, 1024, 1440, 1920];
    async function checkViewport(width) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.locator('.top-five-workspace, .top-five-workspace :is(button, input, li, h1, h2), .top-five-game').evaluateAll(elements =>
        elements.filter(element => {
          const bounds = element.getBoundingClientRect();
          return bounds.width && (bounds.right > document.documentElement.clientWidth + 1 || bounds.left < -1 || element.scrollWidth > element.clientWidth + 2);
        }).map(element => element.textContent.trim().slice(0, 70)));
      assert.deepEqual(overflow, [], `Overflow em ${width}px`);
    }
    for (const width of widths) {
      await checkViewport(width);
      if (process.env.TOP_FIVE_CAPTURES) await page.screenshot({ path: join(process.env.TOP_FIVE_CAPTURES, `selection-${width}.png`), fullPage: true });
    }
    await page.route('**/api/auth/top-5', route => route.fulfill({ status: 503, json: { error: 'Falha temporária ao salvar.' } }), { times: 1 });
    await confirm.click();
    await page.getByText('Falha temporária ao salvar.').waitFor();
    assert.equal(await pick('Celeste').getAttribute('aria-pressed'), 'true');
    await confirm.click();
    await page.getByRole('heading', { name: 'Seus favoritos merecem uma avaliação!' }).waitFor();
    await page.getByRole('link', { name: 'Avaliar depois' }).click();
    await page.getByRole('link', { name: 'Avaliar meu Top 5' }).click();
    await page.getByRole('button', { name: 'Avaliar agora' }).click();
    const radios = page.getByRole('radio', { name: '2 estrelas' });
    for (let index = 0; index < 5; index++) {
      await radios.nth(index).click();
      await page.getByRole('radio', { name: '2 estrelas', checked: true }).nth(index).waitFor();
    }
    await page.getByText('Top 5 completamente avaliado!').waitFor();
    await page.getByText('Curador Gamer', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Ir para meu perfil' }).click();
    await page.getByRole('link', { name: 'Editar meu Top 5' }).click();
    await page.getByRole('button', { name: 'Remover Celeste' }).click();
    await page.getByRole('button', { name: 'Salvar meu Top 5' }).click();
    await page.getByRole('link', { name: 'Editar meu Top 5' }).waitFor();

    await page.context().clearCookies();
    await page.goto(origin + '/perfil/1', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Meu Top 5' }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Editar meu Top 5' }).count(), 0);
    assert.equal(await page.locator('.top-five-game').count(), 4);
    assert.match(await page.locator('.top-five-game').first().innerText(), /Portal/);
    assert.equal(await page.getByText('Nota do perfil · 2/5').count(), 4);
    for (const width of widths) await checkViewport(width);
    if (process.env.TOP_FIVE_CAPTURES) await page.screenshot({ path: join(process.env.TOP_FIVE_CAPTURES, 'public-profile.png'), fullPage: true });
    assert.equal((await login()).status(), 200);
    await page.goto(origin + '/perfil', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'Editar meu Top 5' }).waitFor();
    assert.equal(await welcome.count(), 0);
    assert.deepEqual(errors, []);
    console.log('Top 5 em 360, 390, 768, 1024, 1440 e 1920px. Seleção, falhas, retomada, reordenação, avaliação, edição e perfil público validados.');
  } finally {
    await browser?.close();
    await server.close();
    await new Promise(resolve => api.close(resolve));
    db.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
