import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { openCatalog, upsertGames } from '../src/catalog/catalog.js';
import { createApp } from '../src/server.js';

test('discovery uses private interests, excludes known games and leaves community data intact', async (t) => {
  const db = openCatalog(':memory:');
  t.after(() => db.close());
  upsertGames(db, [
    [1, 'Base', 'Adventure'], [2, 'Salvo', 'Adventure'], [3, 'Avaliado', 'Adventure'],
    [4, 'Descoberta', 'Adventure'], [5, 'Corrida', 'Racing'], [6, 'Pista', 'Racing'], [7, 'Sem gênero'],
  ].map(([id, name, genre]) => ({ id, name, genres: genre ? [{ name: genre }] : [], total_rating_count: 100 - id })));
  const cookies = new Map();
  for (const id of [1, 2, 3]) {
    const token = String(id).repeat(64);
    db.prepare("INSERT INTO users VALUES (?, ?, ?, '', '')").run(id, `Player ${id}`, `teste${id}@example.org`);
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(createHash('sha256').update(token).digest('hex'), id, Date.now() + 60000);
    cookies.set(id, `bg_session=${token}`);
  }
  db.exec(`
    INSERT INTO user_top_five VALUES (1,1,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
    INSERT INTO user_favorites VALUES (1,2),(2,5);
    INSERT INTO user_ratings VALUES (1,3,4);
    INSERT INTO comments(user_id,game_id,body,created_at) VALUES (1,1,'Uma opinião',CURRENT_TIMESTAMP);
  `);
  const app = createApp(db);
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => app.close(resolve)));
  const base = `http://127.0.0.1:${app.address().port}/api`;
  const get = (path, id) => fetch(base + path, id ? { headers: { Cookie: cookies.get(id) } } : {});
  const ids = async (response) => (await response.json()).games.map(game => game.id);
  assert.equal((await get('/auth/recommendations')).status, 401);
  const privateResponse = await get('/auth/recommendations', 1);
  assert.equal(privateResponse.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await ids(privateResponse), ['igdb-4']);
  assert.deepEqual(await ids(await get('/auth/recommendations', 2)), ['igdb-6']);
  db.exec('INSERT INTO user_play_later VALUES (2,6)');
  assert.deepEqual(await ids(await get('/auth/recommendations', 2)), []);
  assert.deepEqual(await (await get('/auth/recommendations', 3)).json(), { games: [], hasInterests: false });
  assert.deepEqual(await ids(await get('/games/igdb-1/related')), ['igdb-2', 'igdb-3', 'igdb-4']);
  assert.deepEqual(await ids(await get('/games/igdb-7/related')), []);
  assert.equal((await get('/games/igdb-8/related')).status, 404);
  assert.equal(db.prepare('SELECT count(*) AS n FROM comments').get().n, 1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM user_favorites').get().n, 2);
});

test('catalog cache reuses a listing across equivalent parameters', async (t) => {
  const db = openCatalog(':memory:');
  t.after(() => db.close());
  upsertGames(db, [{ id: 1, name: 'Primeiro' }]);
  let listQueries = 0;
  const prepare = db.prepare.bind(db);
  t.mock.method(db, 'prepare', (sql) => {
    if (sql.startsWith('SELECT COUNT(*) AS count FROM games')) listQueries++;
    return prepare(sql);
  });
  const app = createApp(db);
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => app.close(resolve)));
  const base = `http://127.0.0.1:${app.address().port}/api/games`;
  const original = await fetch(base);
  assert.equal(original.status, 200);
  await original.json();
  assert.equal(listQueries, 1);
  const equivalent = await fetch(base + '?limit=12&page=1&q=%20&nameOnly=1&unused=value', {
    headers: { 'If-None-Match': original.headers.get('etag') },
  });
  assert.equal(equivalent.status, 304);
  assert.equal(listQueries, 1);
  assert.equal((await fetch(base + '?limit=49')).status, 400);
});
