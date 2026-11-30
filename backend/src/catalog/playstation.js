import { DAY, getState, listGames, normalize, setState, transaction } from './catalog.js';

const chartUrl = 'https://ps-timetracker.com/statistic/last-7-days';
const platforms = ['PlayStation 4', 'PlayStation 5'];
const size = 3;

const entities = { amp: '&', apos: "'", quot: '"', reg: '®', trade: '™', nbsp: ' ', '#039': "'", '#39': "'", '#x27': "'" };

function chartSlug(title) {
  return normalize(title.replace(/[®™]/g, '')
    .replace(/\s*\(PlayStation\s*[45]\)\s*$/i, '')
    .replace(/['’]/g, '')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export async function fetchPlayStationChart(fetcher = fetch) {
  const response = await fetcher(chartUrl, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`PS-Timetracker: HTTP ${response.status}`);
  const html = await response.text();
  if (!/<th\b[^>]*>\s*Hours Played\s*<\/th>/i.test(html)) throw new Error('PS-Timetracker: tabela de horas indisponível');
  const games = [];
  let expectedRank = 1;
  for (const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
    const rank = Number(row.match(/<td\s+class="idx">\s*(\d+)\s*<\/td>/i)?.[1]);
    if (rank !== expectedRank) continue;
    expectedRank++;
    const game = row.match(/<a\s+href="(\/game\/(?:CUSA|PPSA)\d+_\d+)"[^>]*>([^<]+)<\/a>/i);
    if (!game) continue;
    const title = game[2].trim().replace(/&([\w#]+);/g, (entity, key) => Object.hasOwn(entities, key) ? entities[key] : entity);
    const slug = chartSlug(title);
    if (slug && !games.some((entry) => entry.slug === slug)) games.push({ rank, slug, title, url: new URL(game[1], chartUrl).href });
    if (games.length === size) break;
  }
  if (games.length < size) throw new Error('PS-Timetracker: ranking incompleto');
  return games;
}

export async function collectPlayStation(db, now = new Date(), loadChart = fetchPlayStationChart) {
  const collectedAt = now.toISOString();
  setState(db, 'playStationAttemptDay', collectedAt.slice(0, 10));
  try {
    const chart = await loadChart();
    const slugs = chart.map(({ slug }) => slug);
    const rows = db.prepare(`SELECT id, json_extract(raw, '$.slug') AS slug FROM games
      WHERE json_extract(raw, '$.slug') IN (${slugs.map(() => '?').join(',')})
      AND EXISTS (SELECT 1 FROM json_each(games.data, '$.platforms') WHERE value IN (?, ?))`).all(...slugs, ...platforms);
    const fichas = new Map(rows.map(({ slug, id }) => [slug, id]));
    const games = chart.map(({ slug, ...entry }) => {
      return { ...entry, gameId: fichas.get(slug) ?? null };
    });
    transaction(db, () => {
      setState(db, 'playStationChart', { collectedAt, games });
      setState(db, 'playStationLastError', null);
    });
  } catch (error) {
    setState(db, 'playStationLastError', error.message);
    console.warn('Seleção PlayStation preservada:', error.message);
  }
}

export function homePlayStation(db, now = Math.floor(Date.now() / 1000)) {
  const chart = getState(db, 'playStationChart');
  if (chart) {
    const findGame = db.prepare('SELECT data FROM games WHERE id = ?');
    const games = chart.games.map(({ rank, gameId, title, url }) => {
      const row = gameId && findGame.get(gameId);
      if (!row) return { title, url, rank };
      const game = JSON.parse(row.data);
      return { id: game.id, title: game.title, cover: game.cover, rank };
    });
    return {
      games, collectedAt: chart.collectedAt, source: 'PS-Timetracker', sourceUrl: chartUrl,
      selection: getState(db, 'playStationLastError') || now * 1000 - Date.parse(chart.collectedAt) > 2 * DAY * 1000 ? 'saved' : 'chart',
    };
  }
  const weekly = listGames(db, { section: 'weekly', playStationOnly: true, limit: size }, now);
  const interest = weekly.selection !== 'catalog' && weekly.games.length >= size;
  const { games } = interest ? weekly : listGames(db, { playStationOnly: true, limit: size }, now);
  return { games: games.map(({ id, title, cover }) => ({ id, title, cover })), selection: interest ? 'interest' : 'catalog', source: 'IGDB' };
}
