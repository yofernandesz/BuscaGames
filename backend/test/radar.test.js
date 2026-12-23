import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { openCatalog, upsertGames } from '../src/catalog/catalog.js';
import { localizationHash } from '../src/catalog/localization.js';
import { createApp } from '../src/server.js';
import { decodePng, mosaic } from '../src/radar/mosaic.js';
import { buildPool, drawGame, franchise, searchPool, titleKey } from '../src/radar/pool.js';
import { hideTitle } from '../src/radar/radar.js';

const GENRES = ['Adventure', 'Shooter', 'Platform', 'Racing', 'Puzzle', 'Sport', 'Strategy', 'Fighting'];
const ERAS = [1996, 2004, 2013, 2021];
const names = (list) => list.map((name) => ({ name }));
const game = (id, name, extra = {}) => ({
  id, name, game_type: { type: 'Main Game' }, genres: names(['Adventure']), themes: names(['Fantasy']), platforms: names(['PC (Microsoft Windows)']),
  involved_companies: [{ company: { name: 'Estúdio Norte' } }], cover: { image_id: `co${id}` }, screenshots: [{ image_id: `sc${id}` }],
  first_release_date: Date.UTC(2013, 5, 1) / 1000, total_rating_count: 100000 - id, ...extra,
});

function chunk(type, data) {
  const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
  return Buffer.concat([size, Buffer.from(type), data, Buffer.alloc(4)]);
}
function png(width, height, type, scanlines, palette) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = type;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), ...(palette ? [chunk('PLTE', Buffer.from(palette))] : []),
    chunk('IDAT', deflateSync(Buffer.from(scanlines))), chunk('IEND', Buffer.alloc(0))]);
}
const coverPng = png(6, 8, 3, Array.from({ length: 8 }, (_, y) => [0, ...Array.from({ length: 6 }, (_, x) => (x + y) % 2)]).flat(), [255, 0, 0, 0, 0, 255]);

async function serve(t, games) {
  const db = openCatalog(':memory:');
  upsertGames(db, games);
  const original = globalThis.fetch;
  const images = [];
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://images.igdb.com/')) return original(url, options);
    images.push(String(url));
    return new Response(coverPng, { status: serve.imageStatus ?? 200 });
  };
  const app = createApp(db);
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(async () => { globalThis.fetch = original; serve.imageStatus = undefined; app.closeAllConnections(); await new Promise((resolve) => app.close(resolve)); db.close(); });
  const client = () => {
    let cookie = '';
    const call = async (path, body, headers = {}) => {
      const response = await original(`http://127.0.0.1:${app.address().port}/api/radar${path}`, { method: body ? 'POST' : 'GET',
        headers: { Cookie: cookie, ...(body ? { 'Content-Type': 'application/json', 'X-BuscaGames-Request': '1' } : {}), ...headers }, body: body && JSON.stringify(body) });
      const text = await response.text();
      const set = response.headers.getSetCookie()[0];
      if (set) cookie = [cookie, set.split(';')[0]].filter(Boolean).join('; ');
      return { status: response.status, text, set, data: response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null };
    };
    call.cookie = (value) => { if (value !== undefined) cookie = value; return cookie; };
    return call;
  };
  return { db, client, images };
}
const secretOf = (db) => db.prepare('SELECT r.*, g.title FROM radar_rounds r JOIN games g ON g.id=r.game_id ORDER BY r.id DESC LIMIT 1').get();

test('Radar: decodes PNG filters and only exposes averaged blocks', () => {
  // The same 2x2 image written with a different filter on each line.
  const pixels = [10, 20, 30, 50, 60, 70];
  const up = png(2, 2, 2, [0, ...pixels, 2, 0, 0, 0, 0, 0, 0]);
  const sub = png(2, 2, 2, [1, 10, 20, 30, 40, 40, 40, 4, 0, 0, 0, 0, 0, 0]);
  const average = png(2, 2, 2, [0, ...pixels, 3, 5, 10, 15, 20, 20, 20]);
  for (const file of [up, sub, average]) assert.deepEqual([...decodePng(file).rgb], [...pixels, ...pixels]);
  assert.equal(decodePng(Buffer.from('not a png')), null);
  assert.equal(decodePng(up.subarray(0, 60)), null);
  const bmp = Buffer.from(mosaic(decodePng(coverPng), 1).split(',')[1], 'base64');
  assert.equal(bmp.toString('latin1', 0, 2), 'BM');
  assert.deepEqual([...bmp.subarray(54, 57)], [128, 0, 128]);
});

test('Radar: recognises alternative titles, acronyms and typos', async () => {
  const db = openCatalog(':memory:');
  upsertGames(db, [game(1, 'Grand Theft Auto V'), game(2, 'Grand Theft Auto: San Andreas'), game(3, 'The Legend of Zelda: Breath of the Wild'),
    game(4, "Marvel's Spider-Man"), game(5, 'Pokémon Red'), game(6, 'Resident Evil 4'), game(7, 'Hollow Knight'), game(8, 'Pacote', { game_type: { type: 'Bundle' } })]);
  const pool = await buildPool(db);
  const first = (text) => searchPool(pool, text)[0]?.title;
  assert.equal(first('gta 5'), 'Grand Theft Auto V');
  assert.equal(first('GTA V'), 'Grand Theft Auto V');
  assert.equal(first('gta san andreas'), 'Grand Theft Auto: San Andreas');
  assert.equal(first('botw'), 'The Legend of Zelda: Breath of the Wild');
  assert.equal(first('spiderman'), "Marvel's Spider-Man");
  assert.equal(first('pokemon'), 'Pokémon Red');
  assert.equal(first('re4'), 'Resident Evil 4');
  assert.equal(first('holow knigth'), 'Hollow Knight');
  assert.equal(first('pacote'), undefined);
  assert.deepEqual(searchPool(pool, '%_\\ ?'), []);
  assert.equal(titleKey('The Last of Us Remastered'), titleKey('The Last of Us Part I'));
  assert.notEqual(titleKey('The Last of Us Part II'), titleKey('The Last of Us'));
  assert.equal(franchise('Grand Theft Auto V'), franchise('Grand Theft Auto: San Andreas'));
  assert.doesNotMatch(hideTitle('Hollow Knight e os Knights de Hallownest exploram cavernas, enfrentam insetos e procuram respostas.', pool.guesses.get(7)), /knight|hollow /i);
  assert.equal(hideTitle('Hollow Knight já está disponível!', pool.guesses.get(7)), null, 'a useless summary is not sold as a clue');
  db.close();
});

test('Radar: 2,000 draws without early repeats, consecutive franchises or a dominant group', async () => {
  const db = openCatalog(':memory:');
  // Skewed on purpose: half of the catalog is a recent adventure game.
  upsertGames(db, Array.from({ length: 1400 }, (_, index) => game(index + 1, `Saga${Math.floor(index / 3)} ${index % 3 + 1}`, index % 2 ? {} : {
    genres: names([GENRES[(index / 2) % GENRES.length]]), first_release_date: Date.UTC(ERAS[Math.floor(index / 16) % ERAS.length], 1, 1) / 1000 })));
  const pool = await buildPool(db);
  const byId = new Map(pool.answers.map((entry) => [entry.id, entry]));
  const sequences = [];
  for (const [difficulty, size] of [['facil', 300], ['normal', 1000], ['dificil', 800]]) {
    const history = [];
    for (let draw = 0; draw < 2000; draw++) history.unshift(drawGame(pool, difficulty, history).id);
    const order = history.toReversed();
    assert.equal(new Set(order.slice(0, size)).size, size, `${difficulty}: the whole band appears before any repeat`);
    const last = new Map();
    order.forEach((id, index) => {
      if (last.has(id)) assert.ok(index - last.get(id) > size / 2, `${difficulty}: repeat after ${index - last.get(id)} rounds`);
      last.set(id, index);
      if (index && index < size * .8) assert.notEqual(byId.get(id).franchise, byId.get(order[index - 1]).franchise);
    });
    const early = order.slice(0, 100).map((id) => byId.get(id));
    for (const attribute of ['era', 'genre']) {
      const counts = Object.values(Object.groupBy(early, (entry) => attribute === 'era' ? entry.era : entry.genres[0]));
      assert.ok(Math.max(...counts.map((list) => list.length)) <= 50, `${difficulty}: ${attribute} is not dominated by one group`);
    }
    sequences.push(order);
  }
  assert.notDeepEqual(Array.from({ length: 5 }, () => drawGame(pool, 'normal', []).id), sequences[1].slice(0, 5));
  db.close();
});

test('Radar: a visitor round never leaks the answer and scores on the server', async (t) => {
  const { db, client, images } = await serve(t, [game(1, 'Farol Distante'), game(2, 'Ilha Submersa', { first_release_date: Date.UTC(2001, 1, 1) / 1000, genres: names(['Racing']) }),
    game(3, 'Vale Partido'), game(4, 'Noite Clara'), game(5, 'Rio Turvo'), game(6, 'Monte Gelado'), game(7, 'Erótico', { themes: names(['Erotic']) })]);
  const summary = db.prepare('SELECT id, data FROM games').all();
  for (const { id, data } of summary) {
    const stored = { ...JSON.parse(data), summary: 'x' };
    db.prepare('UPDATE games SET data=? WHERE id=?').run(JSON.stringify(stored), id);
    db.prepare('INSERT INTO game_localization VALUES (?,?,?,?,?,?)').run(id, localizationHash(stored), `Em ${stored.title}, explore um mundo antigo, converse com os moradores e descubra o que aconteceu com a cidade.`, null, null, new Date().toISOString());
  }
  const call = client();
  assert.deepEqual((await call('')).data, { round: null, stats: null });
  assert.equal((await call('/search?q=farol')).status, 409);
  assert.equal((await call('/rounds', { difficulty: 'constructor' })).status, 400);
  assert.equal((await call('/rounds', { difficulty: 'normal' }, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);

  const started = await call('/rounds', { difficulty: 'normal' });
  assert.equal(started.status, 201);
  assert.match(started.set, /^bg_radar=[a-f0-9]{64}; Path=\/api\/radar; HttpOnly; SameSite=Lax/);
  const { round } = started.data;
  const secret = secretOf(db);
  const assertHidden = (text) => { for (const leak of [secret.title, `igdb-${secret.game_id}`, `co${secret.game_id}`, `sc${secret.game_id}`]) assert.ok(!text.includes(leak), leak); };
  assertHidden(started.text);
  assert.equal(round.worth, 1500);
  assert.ok(round.clues.every((clue) => clue.value === null));
  assert.match(round.picture, /^data:image\/bmp;base64,/);
  assert.match(images[0], /t_cover_small/);

  assert.equal((await call('/rounds', { difficulty: 'facil' })).data.round.id, round.id, 'a second start resumes the round');
  assert.equal((await call(`/scene?round=${round.id}`)).status, 404, 'the scene must be bought first');
  for (const clue of ['ano', 'sinopse', 'cena']) assertHidden((await call('/clues', { roundId: round.id, clue })).text);
  const paid = (await call('/clues', { roundId: round.id, clue: 'ano' })).data.round;
  assert.equal(paid.worth, 675, 'buying the same clue twice charges once');
  assert.match(paid.clues.find((clue) => clue.id === 'sinopse').value, /█/);
  assert.equal((await call(`/scene?round=${round.id}`)).status, 200);
  assert.equal((await call('/clues', { roundId: round.id, clue: '__proto__' })).status, 400);

  const wrong = [1, 2, 3, 4, 5, 6].filter((id) => id !== secret.game_id);
  for (const gameId of ['igdb-999', 7.5, 'igdb-1 OR 1=1', undefined]) assert.equal((await call('/guesses', { roundId: round.id, gameId })).status, 400);
  const missed = await call('/guesses', { roundId: round.id, gameId: `igdb-${wrong[0]}`, score: 99999, won: true });
  assertHidden(missed.text);
  assert.equal(missed.data.round.worth, 525);
  assert.equal(missed.data.round.guesses[0].correct, false);
  assert.equal((await call('/guesses', { roundId: round.id, gameId: `igdb-${wrong[0]}` })).status, 409);
  assert.equal((await call('/guesses', { roundId: round.id + 1, gameId: `igdb-${secret.game_id}` })).status, 409);
  assert.equal((await client()('/guesses', { roundId: round.id, gameId: `igdb-${secret.game_id}` })).status, 409, 'another visitor cannot play this round');

  const won = (await call('/guesses', { roundId: round.id, gameId: `igdb-${secret.game_id}` })).data;
  assert.equal(won.round.status, 'won');
  assert.equal(won.round.answer.title, secret.title);
  assert.equal(won.round.score, 525);
  assert.deepEqual([won.stats.played, won.stats.wins, won.stats.streak, won.stats.bestScore], [1, 1, 1, 525]);
  assert.equal((await call('/guesses', { roundId: round.id, gameId: `igdb-${secret.game_id}` })).status, 409, 'a finished round is closed');

  const seen = new Set([secret.game_id]);
  for (let index = 0; index < 5; index++) {
    const next = (await call('/rounds', { difficulty: 'facil' })).data.round;
    const hidden = secretOf(db);
    assert.ok(!seen.has(hidden.game_id), 'consecutive rounds do not repeat a game');
    assert.notEqual(hidden.game_id, 7);
    seen.add(hidden.game_id);
    if (index === 0) {
      const { round: bonus, stats } = (await call('/guesses', { roundId: next.id, gameId: `igdb-${hidden.game_id}` })).data;
      assert.equal(bonus.score, 1050, 'the streak adds 5%');
      assert.equal(stats.streak, 2);
    } else if (index === 1) {
      let last;
      for (let skip = 0; skip < 5; skip++) last = (await call('/guesses', { roundId: next.id, gameId: null })).data;
      assert.equal(last.round.status, 'lost');
      assert.equal(last.round.answer.title, hidden.title);
      assert.deepEqual([last.stats.streak, last.stats.bestStreak, last.round.score], [0, 2, 0]);
    } else assert.equal((await call('/surrender', { roundId: next.id })).data.round.status, 'lost');
  }
  assert.equal((await call('')).data.stats.history.length, 6);
});

test('Radar: accounts keep visitor progress and stay isolated', async (t) => {
  const { db, client } = await serve(t, [game(1, 'Farol Distante', { age_ratings: [{ organization: { name: 'PEGI' }, rating_category: { rating: 'Eighteen' } }] }), game(2, 'Farol Distante Remastered')]);
  const { createHash } = await import('node:crypto');
  const session = (id) => {
    const token = String(id).repeat(64);
    db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(id, `Conta ${id}`, `${id}@example.com`, '', '');
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(createHash('sha256').update(token).digest('hex'), id, Date.now() + 60000);
    return `bg_session=${token}`;
  };
  const call = client();
  const { round } = (await call('/rounds', { difficulty: 'dificil' })).data;
  db.prepare('UPDATE radar_rounds SET game_id=1').run();
  assert.ok(!(await call('')).data.round.clues.some((clue) => clue.id === 'cena'), 'adult games never offer a scene');
  assert.equal((await call('/clues', { roundId: round.id, clue: 'cena' })).status, 400);
  const won = (await call('/guesses', { roundId: round.id, gameId: 'igdb-2' })).data;
  assert.equal(won.round.status, 'won', 'another edition of the same title is accepted');

  call.cookie(`${call.cookie()}; ${session(1)}`);
  assert.equal((await call('')).data.stats.wins, 1);
  assert.deepEqual({ ...db.prepare('SELECT user_id, visitor FROM radar_rounds').get() }, { user_id: 1, visitor: null });
  const other = client(); other.cookie(session(2));
  assert.equal((await other('')).data.stats.played, 0);
  db.exec('DELETE FROM account_events WHERE user_id=1; DELETE FROM users WHERE id=1');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM radar_rounds').get().n, 0, 'removing the account removes its rounds');
});

test('Radar: limits bursts and explains image or catalog failures', async (t) => {
  const { db, client } = await serve(t, [game(1, 'Farol Distante'), game(2, 'Ilha Submersa')]);
  serve.imageStatus = 500;
  const call = client();
  const failed = await call('/rounds', { difficulty: 'facil' });
  assert.equal(failed.status, 503);
  assert.match(failed.data.error, /imagens/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM radar_rounds').get().n, 0);
  serve.imageStatus = 200;
  assert.equal((await call('/rounds', { difficulty: 'facil' })).status, 201);
  const statuses = await Promise.all(Array.from({ length: 95 }, () => call('').then(({ status }) => status)));
  assert.ok(statuses.includes(429));
  assert.equal((await call('/search?q=ilha')).data.games[0].title, 'Ilha Submersa', 'search has its own quota');
  assert.equal((await call('/nada')).status, 404);
});
