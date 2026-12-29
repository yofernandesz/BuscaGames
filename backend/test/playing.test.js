import test from 'node:test';
import assert from 'node:assert/strict';
import { openCatalog, upsertGames } from '../src/catalog/catalog.js';
import { createApp } from '../src/server.js';
import { activateTestAccount, testMailbox } from './support/accountEmail.js';

test('Jogando agora: validation, persistence, public projection and account isolation', async () => {
  const db = openCatalog(':memory:');
  const mailbox = testMailbox();
  const app = createApp(db, false, mailbox.deliver);
  upsertGames(db, Array.from({ length: 6 }, (_, index) => ({ id: index + 1, name: `Jogo ${index + 1}`, platforms: [{ name: 'Dreamcast' }] })));
  db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(1, 'Outra conta', 'old@example.com', '', '');
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  async function request(path, method = 'GET', body, cookie = '', headers = {}) {
    const response = await fetch(base + path, { method, headers: {
      Cookie: cookie, 'Content-Type': 'application/json', 'X-BuscaGames-Request': '1', ...headers,
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json(), cookies: response.headers.getSetCookie().map(value => value.split(';')[0]) };
  }
  const endpoint = '/api/auth/playing';
  const entry = (id, changes) => ({ id: `igdb-${id}`, platform: 'Dreamcast', hours: 10, ...changes });
  try {
    assert.equal((await request(endpoint)).status, 401);
    assert.equal((await request(endpoint, 'PUT', { games: [entry(1)] })).status, 401);
    const credentials = { name: 'Conta nova', email: 'new@example.com', password: 'nuvem-lunar-unica', passwordConfirmation: 'nuvem-lunar-unica' };
    assert.equal((await request('/api/auth/register', 'POST', credentials)).status, 201);
    const login = await activateTestAccount(request, mailbox, credentials);
    const [cookie] = login.cookies;
    const { id } = login.data.user;
    assert.equal(login.data.user.playingEnabled, true);
    const save = (games, headers) => request(endpoint, 'PUT', { games, userId: 1 }, cookie, headers);

    const five = [1, 2, 3, 4, 5].map(number => entry(number, { hours: number * 100 }));
    assert.equal((await save(five)).status, 200);
    for (const invalid of [null, [null], [...five, entry(6)], [entry(1), entry(1)], [entry(99)], [entry(1, { id: 1 })],
      [entry(1, { platform: '' })], [entry(1, { platform: 'Torradeira' })], [entry(1, { platform: undefined })],
      ...[-1, 1.5, '10', null, 100000].map(hours => [entry(1, { hours })])]) {
      assert.equal((await save(invalid)).status, 400, JSON.stringify(invalid));
    }
    assert.equal((await save([], { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await request(endpoint, 'GET', undefined, cookie)).data.games.length, 5);

    const selection = [entry(3, { platform: 'PlayStation 5', hours: 0 }), entry(1, { hours: 99999 })];
    assert.equal((await save(selection)).status, 200);
    const visitor = (await request(`/api/users/${id}`)).data.profile;
    assert.deepEqual(visitor.playing.map(({ id, platform, hours }) => ({ id, platform, hours })), selection);
    assert.deepEqual((await request('/api/users/1')).data.profile.playing, []);

    // O catálogo pode deixar de informar uma plataforma que já estava salva.
    upsertGames(db, [{ id: 1, name: 'Jogo 1', platforms: [{ name: 'Android' }] }]);
    assert.equal((await save(selection)).status, 200);
    assert.equal((await save([])).status, 200);
    assert.deepEqual((await request(`/api/users/${id}`)).data.profile.playing, []);
    assert.equal((await save([entry(1)])).status, 400);

    await save(five.slice(1));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM user_playing').get().n, 4);
    db.prepare('DELETE FROM account_events WHERE user_id=?').run(id);
    db.prepare('DELETE FROM users WHERE id=?').run(id);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM user_playing').get().n, 0);
  } finally {
    await new Promise(resolve => app.close(resolve));
    db.close();
  }
});
