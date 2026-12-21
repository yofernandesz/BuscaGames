import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { openCatalog } from '../src/catalog/catalog.js';
import { createApp } from '../src/server.js';

test('PWA: backup de esquema legado, reserva única e confirmação isolada por conta', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'bg-pwa-'));
  const path = join(directory, 'catalog.sqlite');
  const snapshot = join(directory, 'before-pwa.sqlite');
  const legacy = new DatabaseSync(path);
  legacy.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL, salt TEXT NOT NULL);
     INSERT INTO users VALUES (1, 'Lia', 'lia@example.com', '', ''), (2, 'Ana', 'ana@example.com', '', '');`);
  await backup(legacy, snapshot);
  legacy.close();
  const db = openCatalog(path);
  const app = createApp(db);
  t.after(async () => {
    await new Promise(resolve => app.close(resolve));
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const restored = new DatabaseSync(snapshot, { readOnly: true });
  try {
    assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(restored.prepare('SELECT count(*) AS count FROM users').get().count, 2);
    assert.equal(restored.prepare("SELECT name FROM sqlite_schema WHERE name='pwa_install_tutorial'").get(), undefined);
  } finally { restored.close(); }

  const session = (accountId, digit) => {
    const token = digit.repeat(64);
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(createHash('sha256').update(token).digest('hex'), accountId, Date.now() + 60000);
    return 'bg_session=' + token;
  };
  const first = session(1, 'a');
  const second = session(1, 'b');
  const other = session(2, 'c');
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${app.address().port}`;
  const endpoint = '/api/auth/pwa-install-tutorial';
  const me = async cookie => (await (await fetch(origin + '/api/auth/me', { headers: { Cookie: cookie } })).json()).user;
  async function write(action, attemptId, cookie, accountId = 1, headers = {}) {
    const response = await fetch(origin + endpoint, {
      method: 'PUT', body: JSON.stringify({ action, accountId, attemptId }),
      headers: { 'Content-Type': 'application/json', 'X-BuscaGames-Request': '1', Cookie: cookie, ...headers },
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, data: await response.json() };
  }
  const attempts = [randomUUID(), randomUUID()];
  assert.equal((await me(first)).pwaInstallTutorialAvailable, true);
  assert.equal((await write('offer', attempts[0], '')).status, 401);
  assert.equal((await write('offer', attempts[0], first, 2)).status, 409);
  assert.equal((await write('offer', attempts[0], first, 1, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  const offers = await Promise.all([write('offer', attempts[0], first), write('offer', attempts[1], second)]);
  assert.equal(offers.filter(offer => offer.data.granted).length, 1);
  const winner = offers.findIndex(offer => offer.data.granted);
  const attempt = attempts[winner];
  assert.equal((await write('offer', attempt, first)).data.granted, true);
  assert.equal(db.prepare('SELECT seen_at FROM pwa_install_tutorial').get().seen_at, null);
  assert.equal((await write('finish', attempts[1 - winner], first)).status, 409);
  assert.equal((await write('finish', attempt, other)).status, 409);
  const finish = await write('finish', attempt, first);
  assert.equal(finish.status, 200);
  assert.ok(finish.data.seenAt);
  assert.deepEqual(await write('finish', attempt, second), finish);
  assert.equal((await write('offer', randomUUID(), second)).data.granted, false);
  assert.equal((await me(second)).pwaInstallTutorialAvailable, false);
  assert.equal((await me(other)).pwaInstallTutorialAvailable, true);
  const publicProfile = await (await fetch(origin + '/api/users/1')).json();
  assert.equal(publicProfile.profile.pwaInstallTutorialAvailable, undefined);
  const reopened = openCatalog(path);
  try {
    assert.equal(reopened.prepare('SELECT seen_at FROM pwa_install_tutorial WHERE user_id=1').get().seen_at, finish.data.seenAt);
    assert.deepEqual(reopened.prepare('PRAGMA foreign_key_check').all(), []);
  } finally { reopened.close(); }
});
