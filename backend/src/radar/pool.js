import { randomInt } from 'node:crypto';
import { setImmediate as breathe } from 'node:timers/promises';
import { label } from '../catalog/localization.js';
import { adultOnly } from '../catalog/age-rating.js';

const POOL_SIZE = 3000;
const SCAN_LIMIT = 6000;
const POOL_TTL = 24 * 3600000;
const ANSWER_TYPES = new Set(['Jogo base', 'Recriação']);
const GUESS_TYPES = new Set([...ANSWER_TYPES, 'Remasterização', 'Edição expandida', 'Expansão independente', 'Conversão']);
const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 };
const EDITION = /\b(?:remastered|remaster|definitive|enhanced|complete|special|anniversary|deluxe|goty|game of the year|directors cut|hd|edition|part (?:i|1)$)(?=\s|$)/g;
const ARTICLES = new Set(['the', 'a', 'an', 'of', 'and', 'o', 'de']);

export const words = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/['’`]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const isNumber = (word) => /^\d+$/.test(word) || Object.hasOwn(ROMAN, word);
const numeral = (word) => Object.hasOwn(ROMAN, word) ? String(ROMAN[word]) : word;

// "The Last of Us Remastered" answers for "The Last of Us": the player recognised the game.
export const titleKey = (title) => words(title).join(' ').replace(EDITION, ' ').split(' ').filter((word) => word && word !== 'the').join(' ');

// shortcut: franchises come from the title because the catalog stores no franchise field; use IGDB's once it is synced.
export function franchise(title) {
  const names = words(title.split(/:| - | – /)[0]).filter((word) => !isNumber(word) && !ARTICLES.has(word));
  return names.slice(0, 2).join(' ') || titleKey(title);
}

function aliases(title) {
  const found = new Set();
  const [main, ...rest] = title.split(/:| - | – /).map(words);
  for (const list of [main, rest.flat(), [...main, ...rest.flat()]]) {
    const initials = list.filter((word) => !isNumber(word)).map((word) => word[0]).join('');
    const numbers = list.filter(isNumber);
    for (const alias of [initials, initials + numbers.join(''), initials + numbers.map(numeral).join('')]) {
      if (alias.length >= 3) found.add(alias);
    }
  }
  return [...found];
}

const imageId = (url) => /^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_\w+\/([\w-]+)\.jpg$/.exec(url || '')?.[1] || null;

function toEntry(row) {
  const data = JSON.parse(row.data);
  const tokens = words(data.title);
  const genres = [...new Set((data.genres || []).map(label))];
  const year = data.releaseDate ? Number(data.releaseDate.slice(0, 4)) : null;
  return {
    id: row.id, title: data.title, year, genres,
    tags: [...new Set([...genres, ...(data.themes || []).map(label)])],
    platforms: (data.platforms || []).map(label), companies: [...new Set(data.companies || [])],
    cover: imageId(data.cover), scenes: (data.images || []).filter((url) => url !== data.cover).map(imageId).filter(Boolean),
    type: label(data.type), erotic: (data.themes || []).includes('Erotic'), adult: adultOnly(data, { age_rating: row.age_rating }),
    key: titleKey(data.title), franchise: franchise(data.title), aliases: aliases(data.title),
    tokens: [...new Set([...tokens, ...tokens.map(numeral)])], compact: tokens.join(''),
    era: !year || year < 2000 ? '1900' : String(Math.floor(year / 10) * 10),
  };
}

// A mystery game must be able to answer every basic clue. Explicit sexual themes stay out of the draw.
const canBeAnswer = (entry, now) => ANSWER_TYPES.has(entry.type) && entry.cover && entry.year && entry.year <= now.getFullYear()
  && entry.genres.length && entry.platforms.length && entry.companies.length && !entry.erotic && entry.compact.length > 1;

const ENTRY_SQL = 'SELECT g.id, g.data, p.age_rating FROM games g LEFT JOIN game_prices p ON p.game_id=g.id WHERE g.id';
export const readEntry = (db, id) => {
  const row = db.prepare(`${ENTRY_SQL}=?`).get(id);
  return row ? toEntry(row) : null;
};

export async function buildPool(db, now = new Date()) {
  const ids = db.prepare('SELECT id FROM games ORDER BY rating_count DESC, id LIMIT ?').all(SCAN_LIMIT).map((row) => row.id);
  const answers = [], guesses = new Map();
  // The JSON rows live on slow disks: small batches keep the API answering while the pool warms up.
  for (let start = 0; start < ids.length && answers.length < POOL_SIZE; start += 25) {
    const batch = ids.slice(start, start + 25);
    const rows = new Map(db.prepare(`${ENTRY_SQL} IN (${batch.map(() => '?').join(',')})`).all(...batch).map((row) => [row.id, row]));
    for (const id of batch) {
      if (!rows.has(id)) continue;
      const entry = toEntry(rows.get(id));
      if (GUESS_TYPES.has(entry.type)) guesses.set(id, entry);
      if (answers.length < POOL_SIZE && canBeAnswer(entry, now)) { entry.rank = answers.length; answers.push(entry); }
    }
    await breathe();
  }
  return { answers, guesses };
}

const pools = new WeakMap();
export async function loadPool(db) {
  if (!pools.has(db)) pools.set(db, { pool: null, expires: 0, loading: null });
  const state = pools.get(db);
  if (Date.now() >= state.expires && !state.loading) {
    state.loading = buildPool(db).then((pool) => {
      state.pool = pool;
      state.expires = Date.now() + (pool.answers.length ? POOL_TTL : 60000);
      return pool;
    }).finally(() => { state.loading = null; });
    // A stale pool keeps serving during a failed refresh.
    state.loading.catch((error) => { if (state.pool) state.expires = Date.now() + 60000; console.warn('Radar Gamer:', error.message); });
  }
  return state.pool ?? state.loading;
}

// Edit distance that counts swapped neighbours ("knigth") as a single typo.
function distance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before = [], previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2] + 1 : Infinity);
    }
    if (Math.min(...current) > limit) return limit + 1;
    before = previous; previous = current;
  }
  return previous[b.length];
}

const tolerance = (word) => word.length >= 7 ? 2 : word.length >= 4 ? 1 : 0;
const similar = (word, target) => tolerance(word) > 0 && distance(word, target, tolerance(word)) <= tolerance(word);

export function searchPool({ guesses }, text, limit = 8) {
  const query = words(text);
  if (!query.length) return [];
  const compact = query.join('');
  const ranks = [[], [], []];
  const missed = [];
  for (const entry of guesses.values()) {
    if (entry.compact === compact || entry.aliases.includes(compact)) ranks[0].push(entry);
    else if (query.every((word) => entry.aliases.includes(word) || entry.tokens.some((token) => token.startsWith(word)))) ranks[1].push(entry);
    else if (compact.length >= 3 && entry.compact.includes(compact)) ranks[2].push(entry);
    else missed.push(entry);
  }
  const found = ranks.flat();
  // Tolerate typos only when the exact search leaves room in the list.
  if (found.length < limit) {
    found.push(...missed.filter((entry) => similar(compact, entry.compact)
      || query.every((word) => entry.tokens.some((token) => token.startsWith(word) || similar(word, token)))));
  }
  return found.slice(0, limit);
}

const BANDS = { facil: [0, 300], normal: [0, 1000], dificil: [600, POOL_SIZE] };
const RECENT = 12;

function pickGroup(entries, attribute, recent, random) {
  const used = recent.map(attribute);
  // The square root stops the biggest group from dominating; recent groups lose priority without being banned.
  const weights = [...Map.groupBy(entries, attribute)].map(([value, list]) => {
    const repeats = used.filter((item) => item === value).length;
    return [list, Math.max(1, Math.round(1000 * Math.sqrt(list.length) / (1 + repeats) ** 2))];
  });
  let ticket = random(weights.reduce((sum, [, weight]) => sum + weight, 0));
  return weights.find(([, weight]) => (ticket -= weight) < 0)[0];
}

// `history` holds the player's game ids, newest first.
export function drawGame({ answers }, difficulty, history, random = randomInt) {
  const [from, to] = BANDS[difficulty];
  // Small catalogs may not reach the harder band.
  const band = answers.length > from ? answers.slice(from, to) : answers;
  if (!band.length) return null;
  const played = new Set(history);
  let candidates = band.filter((entry) => !played.has(entry.id));
  if (!candidates.length) {
    // Everything was shown: renew the set with the games seen longest ago.
    const inBand = new Set(band.map((entry) => entry.id));
    const latest = new Set([...played].filter((id) => inBand.has(id)).slice(0, Math.floor(band.length / 2)));
    candidates = band.filter((entry) => !latest.has(entry.id));
  }
  const byId = new Map(answers.map((entry) => [entry.id, entry]));
  const recent = history.slice(0, RECENT).map((id) => byId.get(id)).filter(Boolean);
  const franchises = new Set(recent.map((entry) => entry.franchise));
  const fresh = candidates.filter((entry) => !franchises.has(entry.franchise));
  if (fresh.length) candidates = fresh;
  const popularity = (entry) => Math.floor(3 * (entry.rank - band[0].rank) / band.length);
  for (const attribute of [(entry) => entry.era, (entry) => entry.genres[0], popularity]) {
    candidates = pickGroup(candidates, attribute, recent, random);
  }
  return candidates[random(candidates.length)];
}
