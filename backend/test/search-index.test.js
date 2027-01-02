import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { get } from 'node:http';
import { openCatalog, upsertGames, listGames } from '../src/catalog/catalog.js';
import { buildSearchIndex, searchCandidates } from '../src/catalog/search-index.js';
import { createApp } from '../src/server.js';

const seed = (db) => upsertGames(db, [
  { id: 1, name: 'Pokémon "Azul"', total_rating_count: 5 }, { id: 2, name: 'POKEMON 100%_real', total_rating_count: 9 },
  { id: 3, name: 'Zelda', summary: 'Um pok e um mon separados' }, { id: 4, name: '東京ゲーム物語' }, { id: 5, name: 'Mario Kart' },
]);
const search = (db, options) => { const { games, total } = listGames(db, options); return [total, games.map((game) => game.id)]; };

test('indexed search returns the same games, order and totals as the full scan', async () => {
  const db = openCatalog(':memory:');
  try {
    seed(db);
    const cases = ['pokemon', 'Pokémon', 'mon "az', '100%_', '%%%', '京ゲーム', 'kart', 'po', 'nada disso', "ma'rio", 'pok mon']
      .flatMap((query) => [{ query }, { query, nameOnly: true }, { query, limit: 1, page: 2 }, { query, section: 'retro' }]);
    const scan = cases.map((options) => search(db, options));
    assert.equal(searchCandidates(db, 'pokemon'), null);
    // Existing rows, as in a catalog created before the index.
    db.exec("INSERT INTO games_trigram(games_trigram) VALUES ('delete-all')");
    await buildSearchIndex(db, { batch: 2, delay: 0 });
    assert.deepEqual(searchCandidates(db, 'pokemon').sort(), [1, 2]);
    assert.deepEqual(cases.map((options) => search(db, options)), scan);
  } finally { db.close(); }
});

test('the search index follows inserts, updates and an interrupted build', async () => {
  const db = openCatalog(':memory:');
  try {
    seed(db);
    db.exec("INSERT INTO games_trigram(games_trigram) VALUES ('delete-all')");
    const controller = new AbortController();
    const build = buildSearchIndex(db, { batch: 1, delay: 1, signal: controller.signal });
    controller.abort(); await build;
    assert.equal(searchCandidates(db, 'zelda'), null);
    upsertGames(db, [{ id: 3, name: 'Metroid', updated_at: 2 }, { id: 6, name: 'Zelda II' }]);
    await buildSearchIndex(db, { batch: 1, delay: 0 });
    assert.deepEqual(search(db, { query: 'zelda' }), [1, ['igdb-6']]);
    upsertGames(db, [{ id: 6, name: 'Link', updated_at: 3 }, { id: 7, name: 'Zelda III' }]);
    assert.deepEqual(search(db, { query: 'zelda' }), [1, ['igdb-7']]);
    assert.deepEqual(search(db, { query: 'metroid' }), [1, ['igdb-3']]);
  } finally { db.close(); }
});

test('public catalog responses are compressed, revalidate weak ETags and keep visits off the CDN', async () => {
  const db = openCatalog(':memory:');
  upsertGames(db, Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `Game ${i}` })));
  const app = createApp(db).listen(0); await once(app, 'listening');
  const request = (path, headers = {}) => new Promise((resolve, reject) => get({ port: app.address().port, path, headers, agent: false }, async (res) => {
    const chunks = []; for await (const chunk of res) chunks.push(chunk);
    resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) });
  }).on('error', reject));
  try {
    const plain = await request('/api/games');
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(plain.headers.vary, 'Accept-Encoding');
    assert.match(plain.headers['cdn-cache-control'], /s-maxage=30, stale-while-revalidate=300$/);
    assert.match((await request('/api/games?q=game')).headers['cdn-cache-control'], /s-maxage=30, stale-while-revalidate=3600$/);
    for (const [accept, encoding, decode] of [['gzip, br', 'br', brotliDecompressSync], ['gzip', 'gzip', gunzipSync], ['br;q=0, gzip', 'gzip', gunzipSync]]) {
      const packed = await request('/api/games', { 'Accept-Encoding': accept });
      assert.equal(packed.headers['content-encoding'], encoding);
      assert.equal(Number(packed.headers['content-length']), packed.body.length);
      assert.ok(packed.body.length < plain.body.length / 2);
      assert.deepEqual(decode(packed.body), plain.body);
    }
    const { etag } = plain.headers;
    for (const value of [etag, etag.replace('W/', ''), `"x", ${etag}`]) {
      assert.equal((await request('/api/games', { 'If-None-Match': value })).status, 304);
    }
    assert.equal((await request('/api/games', { 'If-None-Match': '"x"' })).status, 200);
    assert.equal((await request('/api/games/igdb-1')).headers['cdn-cache-control'], undefined);
    assert.equal((await request('/api/auth/me')).headers['cdn-cache-control'], undefined);
  } finally { app.close(); await once(app, 'close'); db.close(); }
});
