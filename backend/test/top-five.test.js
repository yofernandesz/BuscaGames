import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openCatalog, upsertGames } from '../src/catalog/catalog.js';
import { createApp } from '../src/server.js';
import { activateTestAccount, testMailbox } from '../test-support/accountEmail.js';

test('Top 5: verified signup, atomic ordering, public projection and account isolation', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'bg-top-five-'));
  const path = join(directory, 'catalog.sqlite');
  const db = openCatalog(path);
  const mailbox = testMailbox();
  const app = createApp(db, false, mailbox.deliver);
  const games = Array.from({ length: 6 }, (_, index) => `igdb-${index + 1}`);
  upsertGames(db, games.map((id, index) => ({ id: index + 1, name: id, genres: [{ name: 'Adventure' }] })));
  db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(1, 'Conta anterior', 'old@example.com', '', '');
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  async function request(path, method = 'GET', body, cookie = '', headers = {}) {
    const response = await fetch(base + path, { method, headers: {
      Cookie: cookie, 'Content-Type': 'application/json', 'X-BuscaGames-Request': '1', ...headers,
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json(), cookies: response.headers.getSetCookie().map(value => value.split(';')[0]) };
  }
  const credentials = { name: 'Conta nova', email: 'new@example.com', password: 'nuvem-lunar-unica', passwordConfirmation: 'nuvem-lunar-unica' };
  const endpoint = '/api/auth/top-5';

  try {
    assert.equal((await request('/api/games?q=Adventure')).data.games.length, 6);
    assert.equal((await request('/api/games?q=Adventure&nameOnly=1')).data.games.length, 0);
    assert.deepEqual((await request('/api/games?q=igdb-3&nameOnly=1')).data.games.map(game => game.id), ['igdb-3']);
    const registered = await request('/api/auth/register', 'POST', credentials);
    assert.equal(registered.status, 201);
    assert.equal((await request('/api/auth/login', 'POST', credentials)).status, 202);
    assert.equal((await request(endpoint, 'PUT', { gameIds: games.slice(0, 5) })).status, 401);

    const login = await activateTestAccount(request, mailbox, credentials);
    const [cookie] = login.cookies;
    const id = login.data.user.id;
    const save = (gameIds, headers) => request(endpoint, 'PUT', { gameIds, userId: 1 }, cookie, headers);
    assert.equal(login.data.user.topFivePending, true);
    assert.equal((await request(endpoint, 'GET', undefined, cookie)).data.onboardingPending, true);
    for (const invalid of [null, [], games, [...games.slice(0, 4), games[0]], [...games.slice(0, 4), 'igdb-99'], [...games.slice(0, 4), 'igdb-9999999999999999']]) {
      assert.equal((await save(invalid)).status, 400);
    }
    assert.equal((await save(games.slice(0, 5), { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM user_top_five').get().n, 0);

    await request('/api/games/igdb-1/rating', 'PUT', { rating: 2 }, cookie);
    await request('/api/games/igdb-1/favorite', 'PUT', { favorite: true }, cookie);
    await request('/api/games/igdb-1/comments', 'POST', { body: 'Gostei da exploração.' }, cookie);
    const initial = await save(games.slice(0, 5));
    assert.equal(initial.status, 200);
    assert.equal(initial.data.onboardingPending, false);
    assert.equal(initial.data.games[0].rating, 2);
    assert.equal((await request(`/api/users/${id}/top-5`, 'PUT', { gameIds: [] }, cookie)).status, 404);

    const order = [games[3], games[1], games[5]];
    assert.equal((await save(order)).status, 200);
    assert.equal((await save(['igdb-99'])).status, 400);
    const visitor = (await request(`/api/users/${id}`)).data.profile;
    assert.deepEqual(visitor.topFive.map(({ id, position }) => [id, position]), order.map((game, index) => [game, index + 1]));
    assert.equal(visitor.email, undefined);
    assert.equal(visitor.topFivePending, undefined);
    assert.deepEqual((await request('/api/users/1')).data.profile.topFive, []);

    assert.equal((await request('/api/auth/logout', 'POST', {}, cookie)).status, 200);
    assert.equal((await request(endpoint, 'GET', undefined, cookie)).status, 401);
    const relogin = await request('/api/auth/login', 'POST', credentials);
    assert.equal(relogin.data.user.topFivePending, false);
    assert.equal(relogin.data.user.ratings['igdb-1'], 2);
    assert.deepEqual(relogin.data.user.favorites, ['igdb-1']);
    assert.deepEqual(relogin.data.user.commentGameIds, ['igdb-1']);
    const reopened = openCatalog(path);
    try {
      assert.deepEqual(reopened.prepare('SELECT game_id FROM user_top_five WHERE user_id=? ORDER BY position').all(id).map(row => row.game_id), [4, 2, 6]);
      assert.equal(reopened.prepare('SELECT 1 FROM top_five_onboarding WHERE user_id=1').get(), undefined);
      assert.throws(() => reopened.prepare('INSERT INTO user_top_five VALUES (1,1,6,?,?)').run('date', 'date'), /CHECK/);
      assert.throws(() => reopened.prepare('INSERT INTO user_top_five VALUES (1,99,1,?,?)').run('date', 'date'), /FOREIGN KEY/);
    } finally { reopened.close(); }
  } finally {
    await new Promise(resolve => app.close(resolve));
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
