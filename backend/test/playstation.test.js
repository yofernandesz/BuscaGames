import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, openCatalog, upsertGames } from '../src/catalog/catalog.js';
import { collectPlayStation, fetchPlayStationChart, homePlayStation } from '../src/catalog/playstation.js';
import { createApp } from '../src/server.js';

const now = Date.UTC(2026, 10, 28, 6) / 1000;
const ps5 = { name: 'PlayStation 5' };
const ps4 = { name: 'PlayStation 4' };
const pc = { name: 'PC (Microsoft Windows)' };
const game = (id, name, slug, platform, ratings = 0) => ({ id, name, slug, platforms: [platform], total_rating_count: ratings });
const parsedChart = async () => {
  const entries = [['PPSA00001_00', 'Arcade™ VII'], ['CUSA00001_00', 'Arcade VII (PlayStation®4)'], ['NPUB00001_00', 'Older Console'], ['CUSA00002_00', 'Pilot&#039;s Run'], ['PPSA00002_00', 'Night &amp; Day']];
  const rows = entries.map(([id, title], i) => `<tr><td class="idx">${i + 1}</td><td>=</td><td><a href="/game/${id}">${title}</a></td></tr>`).join('');
  return fetchPlayStationChart(async () => new Response(`<table><tr><th class="num">Hours Played</th></tr>${rows}</table>`));
};

test('PlayStation weekly ranking keeps source order, uses existing catalog records and preserves the snapshot on failure', async () => {
  const db = openCatalog(':memory:');
  try {
    assert.deepEqual((await parsedChart()).map(({ rank, slug }) => [rank, slug]), [
      [1, 'arcade-vii'], [4, 'pilots-run'], [5, 'night-day'],
    ]);
    upsertGames(db, [game(3, 'Night & Day', 'night-day', pc), game(2, "Pilot's Run", 'pilots-run', ps4), game(1, 'Arcade VII', 'arcade-vii', ps5)]);
    await collectPlayStation(db, new Date(now * 1000), parsedChart);
    const fresh = homePlayStation(db, now);
    assert.equal(fresh.selection, 'chart');
    assert.deepEqual(fresh.games.map(({ id, rank }) => [id, rank]), [['igdb-1', 1], ['igdb-2', 4], [undefined, 5]]);
    assert.deepEqual(fresh.games[2], { title: 'Night & Day', url: 'https://ps-timetracker.com/game/PPSA00002_00', rank: 5 });
    assert.equal(fresh.source, 'PS-Timetracker');
    assert.equal(homePlayStation(db, now + 3 * DAY).selection, 'saved');
    const invalidChart = () => fetchPlayStationChart(async () => new Response('<p>Unavailable</p>'));
    await collectPlayStation(db, new Date((now + DAY) * 1000), invalidChart);
    assert.deepEqual(homePlayStation(db, now + DAY), { ...fresh, selection: 'saved' });
  } finally { db.close(); }
});

test('home fallback uses PlayStation-only records, first by weekly IGDB interest and then by review volume', async () => {
  const now = Math.floor(Date.now() / 1000);
  const db = openCatalog(':memory:');
  const server = createApp(db);
  try {
    assert.deepEqual(homePlayStation(db, now).games, []);
    upsertGames(db, [game(1, 'PC only', 'pc-only', pc, 10000), game(2, 'Arcade', 'arcade', ps4, 5),
      game(3, 'Pilot', 'pilot', ps5, 100), game(4, 'Night', 'night', ps5, 20)]);
    assert.deepEqual(homePlayStation(db, now).games.map(({ id }) => id), ['igdb-3', 'igdb-4', 'igdb-2']);
    const day = new Date(now * 1000).toISOString().slice(0, 10);
    const write = db.prepare('INSERT INTO popularity VALUES (?, ?, ?, ?)');
    for (const [id, score] of [[1, 99], [2, 25], [3, 30], [4, 50]]) write.run(id, day, score, now);
    const interest = homePlayStation(db, now);
    assert.equal(interest.selection, 'interest');
    assert.deepEqual(interest.games.map(({ id }) => id), ['igdb-4', 'igdb-3', 'igdb-2']);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/home`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).playStation, interest);
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
