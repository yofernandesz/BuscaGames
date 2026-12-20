import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { openCatalog, upsertGames, setState } from '../../backend/src/catalog/catalog.js';
import { createApp } from '../../backend/src/server.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = resolve(process.env.BUSCAGAMES_ARTIFACTS || 'evidencias/resultados/product-audit');
const baseline = process.env.BUSCAGAMES_BASELINE;
const executablePath = process.env.BUSCAGAMES_BROWSER;
const contentTypes = { '.html': 'text/html', '.txt': 'text/plain', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const day = 86400;
const now = Math.floor(Date.now() / 1000);
const fixtures = [
  [381684, 'Hollow Knight: Silksong – Sea of Sorrow', 'codxhx', 'Adventure', -9],
  [52189, 'Grand Theft Auto VI', 'cocv1v', 'Adventure', 45],
  [242408, 'Counter-Strike 2', 'coaczd', 'Shooter', -500],
  [2963, 'Dota 2', 'codwvp', 'Strategy', -4800],
  [27789, 'PUBG: Battlegrounds', 'coaam4', 'Shooter', -3200],
  [732, 'Grand Theft Auto: San Andreas', 'co2lb9', 'Adventure', -8100],
  [233, 'Half-Life 2', 'co1nmw', 'Shooter', -8050],
  [733, 'Grand Theft Auto: Vice City', 'co2lbb', 'Adventure', -8700],
  [22439, 'The Witcher 3: Wild Hunt', 'co1wz4', 'Adventure', -3750],
  [110125, 'Mike Goes on Hike', 'coderh', 'Adventure', 12],
  [346129, 'Fishing Up', 'co9w8j', 'Adventure', 18],
  [431475, 'Hold the Line', 'codgtt', 'Strategy', -2],
];

await mkdir(output, { recursive: true });
const db = openCatalog(':memory:');
upsertGames(db, fixtures.map(([id, name, image_id, genre, released], index) => ({
  id, name, cover: { image_id }, first_release_date: now + released * day,
  genres: [{ name: genre }], game_modes: [{ name: 'Single player' }], platforms: [{ name: 'PC (Microsoft Windows)' }],
  total_rating: 90, total_rating_count: 2000 - index * 100, game_type: { type: 'Main Game' },
})));
for (const [id, , image] of fixtures) {
  const url = `/fixture/${image}.jpg`;
  db.prepare("UPDATE games SET data=json_set(data,'$.cover',?,'$.images',json_array(?)) WHERE id=?").run(url, url, id);
}
setState(db, 'lastSuccess', new Date().toISOString());
setState(db, 'importComplete', true);
db.prepare('INSERT INTO popularity VALUES (?,?,?,?)').run(fixtures[0][0], new Date().toISOString().slice(0, 10), 500, now);
for (const id of [242408, 2963, 27789]) db.prepare('INSERT INTO steam_popularity VALUES (?,?,?)').run(id, 1000 - id / 100, now);
db.exec(`
  INSERT INTO users VALUES (1,'Marina Pixel','marina@example.org','','');
  INSERT INTO users VALUES (2,'Rafael Arcade','rafael@example.org','','');
  INSERT INTO user_top_five VALUES (1,381684,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
  INSERT INTO user_favorites VALUES (1,732);
  INSERT INTO user_ratings VALUES (1,22439,5);
  INSERT INTO user_follows VALUES (1,2);
  INSERT INTO comments(user_id,game_id,body,created_at) VALUES (2,381684,'Explorar o mapa foi a melhor parte.',CURRENT_TIMESTAMP);
`);
const token = randomBytes(32).toString('hex');
db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(createHash('sha256').update(token).digest('hex'), 1, Date.now() + 600000);
const api = createApp(db, true);

async function serve(root) {
  const dist = resolve(root);
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname.startsWith('/api/')) {
      api.emit('request', request, response);
      return;
    }
    const target = resolve(dist, `.${pathname}`);
    if (!target.startsWith(dist + sep) && target !== dist) { response.writeHead(400).end(); return; }
    try {
      const cover = /^\/fixture\/([a-z0-9]+\.jpg)$/.exec(pathname)?.[1];
      const type = contentTypes[extname(pathname)] || 'text/html';
      let body = cover ? await readFile(join(output, 'covers', cover)).catch(() => null) : null;
      const fallbackImage = cover && !body;
      body ||= await readFile(fallbackImage ? join(dist, 'buscagames-mark.webp') : (type === 'text/html' ? join(dist, 'index.html') : target));
      const gzip = /gzip/.test(request.headers['accept-encoding'] || '') && !cover && /text\//.test(type);
      const headers = { 'Content-Type': fallbackImage ? 'image/webp' : type };
      if (gzip) { body = gzipSync(body); headers['Content-Encoding'] = 'gzip'; }
      response.writeHead(200, headers).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(done => server.close(done)) };
}

const report = {};
const current = await serve('frontend/dist');
const previous = baseline ? await serve(baseline) : null;
const browser = await chromium.launch({ headless: true, executablePath });
const allRoutes = ['/', '/?q=Half-Life', '/jogo/igdb-381684', '/biblioteca', '/roleta-gamer', '/comunidade',
  '/perfil', '/perfil/2', '/notificacoes', '/meu-top-5', '/meu-top-5/avaliar', '/confirmacao-pendente',
  '/verificar-email', '/recuperar-senha', '/redefinir-senha', '/privacidade', '/admin', '/admin/usuarios'];

async function visit(target, stage) {
  const errors = [];
  const checked = [];
  const widths = stage === 'antes' ? [390, 1440] : [320, 390, 1440];
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('buscagames:cookie-choice', 'rejected'));
    await context.route('https://**/*', route => route.abort());
    await context.addCookies([{ name: 'bg_session', value: token, url: target.url }]);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const routes = stage === 'antes' ? ['/', '/jogo/igdb-381684', '/perfil'] : allRoutes;
    for (const path of routes) {
      await page.goto(target.url + path, { waitUntil: 'networkidle' });
      await page.locator('main h1').first().waitFor();
      const state = await page.evaluate(() => ({
        width: innerWidth, contentWidth: document.documentElement.scrollWidth,
        title: document.title,
        h1: document.querySelector('main h1')?.textContent,
      }));
      assert.ok(state.contentWidth <= state.width, `Overflow in ${path} at ${width}px: ${state.contentWidth}`);
      checked.push({ path, ...state });
      if (width !== 320 && ['/', '/jogo/igdb-381684', '/perfil'].includes(path)) {
        const file = path === '/' ? 'catalogo' : path.startsWith('/jogo') ? 'ficha' : 'perfil';
        await page.screenshot({ path: join(output, `${stage}-${file}-${width}.png`) });
        if (stage === 'depois' && path === '/') {
          await page.getByRole('region', { name: 'Para você' }).screenshot({ path: join(output, `depois-para-voce-${width}.png`) });
        }
        if (stage === 'depois' && file === 'ficha') {
          await page.getByRole('region', { name: 'Jogos semelhantes' }).screenshot({ path: join(output, `depois-semelhantes-${width}.png`) });
        }
      }
    }
    await context.close();
  }
  assert.deepEqual(errors, []);
  report[stage] = { checked, errors };
}

async function workflows() {
  const context = await browser.newContext({ viewport: { width: 390, height: 950 }, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('buscagames:cookie-choice', 'rejected'));
  await context.route('https://**/*', route => route.abort());
  const page = await context.newPage();
  await page.goto(current.url);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').innerText(), 'Pular para o conteúdo');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').evaluate(element => element.tagName), 'MAIN');
  await context.addCookies([{ name: 'bg_session', value: token, url: current.url }]);
  await page.goto(current.url);
  const recommendation = page.getByRole('region', { name: 'Para você' });
  await recommendation.getByRole('link', { name: /Vice City/ }).click();
  await page.getByRole('heading', { name: 'Confirme sua idade' }).waitFor();
  await page.getByRole('button', { name: 'Tenho 18 anos ou mais' }).click();
  await page.getByRole('heading', { name: 'Grand Theft Auto: Vice City', exact: true }).waitFor();
  assert.equal(await page.title(), 'Grand Theft Auto: Vice City — BuscaGames');
  await page.getByRole('region', { name: 'Jogos semelhantes' }).getByRole('link').first().waitFor();
  await page.getByRole('button', { name: /Adicionar .* aos favoritos/ }).click();
  await page.getByRole('button', { name: /Remover .* dos favoritos/ }).waitFor();
  await page.getByRole('radio', { name: '4 estrelas', exact: true }).click();
  await page.locator('[role=radio][aria-checked=true]').waitFor();
  await page.getByRole('textbox', { name: 'Sua opinião sobre o jogo' }).fill('Voltei por causa das sugestões. Gostei da ambientação.');
  await page.getByRole('button', { name: 'Publicar comentário' }).click();
  await page.getByText('Comentário publicado.', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Minha biblioteca' }).click();
  await page.getByRole('heading', { name: 'Minha biblioteca' }).waitFor();
  await page.getByText('Grand Theft Auto: Vice City', { exact: true }).first().waitFor();
  await page.goto(current.url + '/jogo/igdb-999999');
  await page.getByRole('heading', { name: 'Jogo não encontrado' }).waitFor();
  assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
  let firstRequest = true;
  await page.route('**/api/games/igdb-233', route => {
    if (!firstRequest) return route.continue();
    firstRequest = false;
    return route.fulfill({ status: 503, body: '' });
  });
  await page.goto(current.url + '/jogo/igdb-233');
  await page.getByRole('alert').getByRole('button', { name: 'Tentar novamente' }).click();
  await page.getByRole('heading', { name: 'Half-Life 2', exact: true }).waitFor();
  await page.goto(current.url + '/pagina-inexistente');
  await page.getByRole('heading', { name: 'Página não encontrada' }).waitFor();
  let releaseRecommendations;
  const held = new Promise(done => { releaseRecommendations = done; });
  let requests = 0;
  await page.route('**/api/auth/recommendations', async route => {
    if (requests++ === 0) {
      await held;
      return route.fulfill({ status: 503, json: { error: 'Sugestões indisponíveis.' } });
    }
    return route.fulfill({ json: { games: [], hasInterests: false } });
  });
  await page.goto(current.url, { waitUntil: 'domcontentloaded' });
  const pending = recommendation.getByRole('status');
  await pending.waitFor();
  assert.equal(await pending.locator('.skeleton-block').first().evaluate(el => getComputedStyle(el).animationName), 'none');
  releaseRecommendations();
  await recommendation.getByRole('alert').getByRole('button', { name: 'Tentar novamente' }).click();
  await recommendation.getByRole('link', { name: 'Editar meu Top 5' }).waitFor();
  await page.getByRole('searchbox', { name: 'Buscar jogos' }).fill('Inexistente nesta amostra');
  await page.getByText('Nenhum jogo encontrado.', { exact: true }).waitFor();
  assert.equal(await recommendation.count(), 0);
  report.workflows = ['keyboard skip link', 'personalized suggestions', 'age gate', 'related games', 'persisted favorite, rating and comment',
    'library includes activity', 'detail retry', 'missing game and missing page', 'recommendation skeleton, retry and empty state', 'search without results'];
  await context.close();
}

async function audit(url) {
  const modulePath = process.env.LIGHTHOUSE_MODULE;
  const lighthouse = (await import(pathToFileURL(join(modulePath, 'core', 'index.js')).href)).default;
  const chrome = require(resolve(modulePath, '..', 'chrome-launcher'));
  const launched = await chrome.launch({ chromePath: executablePath || chromium.executablePath(), chromeFlags: ['--headless=new'] });
  const results = [];
  try {
    for (let run = 0; run < 3; run++) {
      const { lhr } = await lighthouse(url, { port: launched.port, logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'seo'] },
        { extends: 'lighthouse:default', settings: { blockedUrlPatterns: ['https://*'] } });
      const scores = Object.fromEntries(Object.entries(lhr.categories).map(([key, value]) => [key, Math.round(value.score * 100)]));
      const metrics = Object.fromEntries(['first-contentful-paint', 'largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time']
        .map(key => [key, lhr.audits[key].numericValue]));
      const accessibility = lhr.categories.accessibility.auditRefs.filter(({ id }) => lhr.audits[id].score === 0).map(({ id }) => id);
      results.push({ scores, metrics, accessibility });
      await writeFile(join(output, `lighthouse-${url === previous?.url ? 'antes' : 'depois'}-${run + 1}.json`), JSON.stringify(lhr, null, 2));
    }
  } finally { await launched.kill(); }
  return results;
}

try {
  if (process.env.BUSCAGAMES_AUDIT_MODE !== 'metrics') {
    if (previous) await visit(previous, 'antes');
    await visit(current, 'depois');
    await workflows();
  }
  if (process.env.LIGHTHOUSE_MODULE) {
    if (previous) report.lighthouseAntes = await audit(previous.url);
    report.lighthouseDepois = await audit(current.url);
  }
} finally {
  const filename = process.env.BUSCAGAMES_AUDIT_MODE === 'metrics' ? 'product-metrics.json' : 'product-audit.json';
  await writeFile(join(output, filename), JSON.stringify(report, null, 2));
  await browser.close();
  await previous?.close();
  await current.close();
  db.close();
}
