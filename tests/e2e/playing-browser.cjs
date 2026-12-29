const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const { openCatalog, upsertGames } = await import('../../backend/src/catalog/catalog.js');
  const { createApp } = await import('../../backend/src/server.js');
  const { testMailbox } = await import('../../backend/test/support/accountEmail.js');
  const { createServer } = await import('../../frontend/node_modules/vite/dist/node/index.js');
  const db = openCatalog(':memory:');
  const mailbox = testMailbox();
  const covers = (process.env.PLAYING_COVERS || 'test-cover').split(',');
  const names = ['Celeste', 'Hades', 'Portal', 'Hollow Knight', 'O jogo de aventura cujo nome é propositalmente bastante longo', 'Journey'];
  const platforms = [['PC (Microsoft Windows)'], ['PlayStation 5', 'Xbox Series X|S'], ['Nintendo Switch'], ['Xbox Series X|S', 'PC (Microsoft Windows)'], ['Android', 'iOS'], []];
  upsertGames(db, names.map((name, index) => ({
    id: index + 1, name, cover: { image_id: covers[index % covers.length] }, platforms: platforms[index].map(platform => ({ name: platform })),
  })));
  const api = createApp(db, false, mailbox.deliver);
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  const server = await createServer({ root: 'frontend', server: { host: '127.0.0.1', port: 0, proxy: { '/api': `http://127.0.0.1:${api.address().port}` } } });
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const capture = (page, name) => process.env.PLAYING_CAPTURES && page.screenshot({ path: join(process.env.PLAYING_CAPTURES, `${name}.png`), fullPage: true });
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('buscagames:cookie-choice', 'rejected'));
    const credentials = { name: 'Jogador Ativo', email: 'ativo@example.com', password: 'nuvem-lunar-unica', passwordConfirmation: 'nuvem-lunar-unica' };
    const post = (path, data) => page.request.post(origin + path, { data, headers: { 'X-BuscaGames-Request': '1' } });
    assert.equal((await post('/api/auth/register', credentials)).status(), 201);
    assert.equal((await post('/api/auth/login', credentials)).status(), 202);
    assert.equal((await post('/api/auth/verify-email', { token: mailbox.token(credentials.email) })).status(), 200);
    assert.equal((await post('/api/auth/login', credentials)).status(), 200);
    assert.equal((await page.request.put(`${origin}/api/auth/top-5`, { data: { gameIds: [1, 2, 3, 4, 5].map(id => `igdb-${id}`) }, headers: { 'X-BuscaGames-Request': '1' } })).status(), 200);

    const cards = page.locator('.playing-card');
    const save = page.getByRole('button', { name: 'Salvar jogos' });
    const platform = name => page.getByRole('combobox', { name: `Plataforma de ${name}` });
    const hours = name => page.getByRole('textbox', { name: `Horas de jogo em ${name}` });
    const pick = name => page.getByRole('button', { name: `Selecionar ${name}`, exact: true });
    async function checkOverflow(width) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.locator('.playing-card, .playing-info > *, .playing-editor, .playing-editor :is(li, button, input, select, strong)').evaluateAll(elements =>
        elements.filter(element => {
          const bounds = element.getBoundingClientRect();
          const parent = element.closest('li, section, form').getBoundingClientRect();
          return bounds.width && (bounds.right > document.documentElement.clientWidth + 1 || bounds.left < -1 || bounds.right > parent.right + 1);
        }).map(element => `${element.className || element.tagName}: ${element.textContent.trim().slice(0, 50)}`));
      assert.deepEqual(overflow, [], `Overflow em ${width}px`);
    }
    const widths = [320, 390, 768, 1024, 1440, 1920];

    await page.goto(origin + '/perfil', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'Adicionar jogos' }).waitFor();
    const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
    assert.equal(headings.indexOf('Jogando agora'), headings.indexOf('Meu Top 5') + 1);
    await page.getByRole('link', { name: 'Adicionar jogos' }).click();
    for (const name of names.slice(0, 5)) await pick(name).click();
    assert.equal(await pick(names[5]).isDisabled(), true);
    assert.equal(await platform('Celeste').inputValue(), 'PC (Windows)');
    await save.click();
    await page.getByText('Informe as horas de Celeste').waitFor();
    assert.equal(await hours('Celeste').evaluate(element => element === document.activeElement), true);
    await hours('Celeste').fill('12a4');
    assert.equal(await hours('Celeste').inputValue(), '124');
    await hours('Hades').fill('38');
    await save.click();
    await page.getByText('Escolha a plataforma de Hades.').waitFor();
    await platform('Hades').selectOption('PlayStation 5');
    await hours('Portal').fill('0');
    await page.getByRole('button', { name: 'Somar 1 hora em Portal' }).click();
    await platform('Hollow Knight').selectOption('Xbox Series X|S');
    await hours('Hollow Knight').fill('1250');
    await platform(names[4]).selectOption('Android');
    await page.getByRole('button', { name: `Somar 10 horas em ${names[4]}` }).click();
    for (const width of widths) { await checkOverflow(width); if (width === 390) await capture(page, 'editor-390'); }
    await page.setViewportSize({ width: 1440, height: 900 });
    await capture(page, 'editor-1440');
    await page.route('**/api/auth/playing', route => route.fulfill({ status: 503, json: { error: 'Falha temporária ao salvar.' } }), { times: 1 });
    await save.click();
    await page.getByText('Falha temporária ao salvar.').waitFor();
    assert.equal(await hours('Celeste').inputValue(), '124');
    await save.click();

    await cards.first().waitFor();
    assert.equal(await cards.count(), 5);
    await page.getByText('1.423 horas em 5 jogos em andamento.').waitFor();
    // O horímetro só gira quando a seção aparece e termina no valor salvo.
    const section = page.locator('.playing-section');
    assert.equal(await section.getAttribute('data-live'), 'false');
    await section.scrollIntoViewIfNeeded();
    await page.locator('.playing-section[data-live="true"]').waitFor();
    await page.waitForTimeout(2300);
    const meter = card => card.locator('.playing-digits').evaluate(element => [...element.children].map(digit => {
      if (!digit.matches('.playing-digit')) return digit.textContent;
      const top = digit.getBoundingClientRect().top;
      return [...digit.querySelectorAll('i')].find(item => Math.abs(item.getBoundingClientRect().top - top) < 2)?.textContent;
    }).join(''));
    assert.deepEqual([await meter(cards.nth(0)), await meter(cards.nth(3))], ['124', '1.250']);
    // Redimensionar muda a fonte, mas não pode girar os dígitos outra vez.
    for (const width of widths) { await checkOverflow(width); assert.equal(await meter(cards.nth(3)), '1.250'); if ([390, 768, 1440].includes(width)) await capture(page, `perfil-${width}`); }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('link', { name: 'Atualizar jogos e horas' }).click();
    assert.equal(await hours('Hollow Knight').inputValue(), '1250');
    await page.getByRole('button', { name: `Remover ${names[4]}` }).click();
    await page.getByRole('button', { name: 'Remover Portal' }).click();
    await save.click();
    await page.getByText('1.412 horas em 3 jogos em andamento.').waitFor();

    await page.context().clearCookies();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(origin + '/perfil/1', { waitUntil: 'domcontentloaded' });
    await cards.first().waitFor();
    assert.equal(await cards.count(), 3);
    assert.equal(await meter(cards.nth(2)), '1.250');
    assert.equal(await page.getByRole('link', { name: 'Atualizar jogos e horas' }).count(), 0);
    assert.match(await cards.nth(1).innerText(), /PlayStation 5[\s\S]*Hades/);
    await capture(page, 'publico-1440');
    await page.goto(origin + '/jogando-agora', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Entrar para continuar' }).waitFor();
    assert.deepEqual(errors, []);
    console.log('Jogando agora em 320, 390, 768, 1024, 1440 e 1920px. Seleção, validação, falha, horímetro, edição, perfil público e movimento reduzido validados.');
  } finally {
    await browser?.close();
    await server.close();
    await new Promise(resolve => api.close(resolve));
    db.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
