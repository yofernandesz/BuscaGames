import { createHash, randomBytes } from 'node:crypto';
import { localizeGame } from '../catalog/localization.js';
import { decodePng, mosaic } from './mosaic.js';
import { drawGame, loadPool, readEntry, searchPool, words } from './pool.js';

const MAX_ATTEMPTS = 5;
const MISS_COST = 100;
const BASE_SCORE = 1000;
const MIN_SCORE = 100;
const VISITOR_DAYS = 90;
// Mosaic columns for each attempt. Titles become readable near 24 columns, so only the easy round gets there.
const DIFFICULTIES = {
  facil: { multiplier: 1, columns: [9, 12, 15, 19, 24] },
  normal: { multiplier: 1.5, columns: [7, 9, 12, 15, 19] },
  dificil: { multiplier: 2, columns: [5, 7, 9, 12, 15] },
};
const CLUES = {
  ano: { cost: 100, value: ({ entry }) => String(entry.year) },
  genero: { cost: 100, value: ({ entry }) => entry.tags.slice(0, 5) },
  plataformas: { cost: 100, value: ({ entry }) => entry.platforms.slice(0, 8) },
  empresas: { cost: 200, value: ({ entry }) => entry.companies.slice(0, 3) },
  sinopse: { cost: 200, value: ({ summary, entry }) => hideTitle(summary, entry) },
  // Adult games never send a gameplay scene: their catalog page asks for confirmation first.
  cena: { cost: 250, value: ({ entry, round }) => entry.adult || !entry.scenes.length ? null : `/api/radar/scene?round=${round.id}` },
  iniciais: { cost: 300, value: ({ entry }) => entry.title.split(/\s+/).map(maskWord).join(' ') },
};

const maskWord = (word) => /^[\p{L}]{2,}/u.test(word) ? word[0] + word.slice(1).replace(/[\p{L}\p{N}]/gu, '_') : word.replace(/[\p{L}\p{N}]/gu, '_');

export function hideTitle(summary, { tokens, aliases }) {
  if (!summary || summary.length < 80) return null; // Too short to be worth its cost.
  const secret = tokens.filter((word) => word.length >= 3 && !['the', 'and', 'of'].includes(word));
  const text = summary.replace(/[\p{L}\p{N}'’]+/gu, (word) => words(word).some((plain) => aliases.includes(plain)
    || secret.some((item) => plain === item || (item.length >= 4 && plain.startsWith(item)))) ? '█████' : word);
  return text.length > 320 ? `${text.slice(0, 320).replace(/\s+\S*$/, '')}…` : text;
}

export function initializeRadar(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS radar_rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, visitor TEXT,
      game_id INTEGER NOT NULL REFERENCES games(id), difficulty TEXT NOT NULL,
      clues TEXT NOT NULL DEFAULT '[]', guesses TEXT NOT NULL DEFAULT '[]',
      started_at INTEGER NOT NULL, finished_at INTEGER,
      won INTEGER NOT NULL DEFAULT 0, score INTEGER NOT NULL DEFAULT 0,
      CHECK((user_id IS NULL) <> (visitor IS NULL))
    );
    CREATE INDEX IF NOT EXISTS radar_user ON radar_rounds(user_id, id) WHERE user_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS radar_visitor ON radar_rounds(visitor, id) WHERE visitor IS NOT NULL;
    CREATE INDEX IF NOT EXISTS radar_visitor_age ON radar_rounds(started_at) WHERE visitor IS NOT NULL;`);
}

const parse = (row) => row && { ...row, clues: JSON.parse(row.clues), guesses: JSON.parse(row.guesses) };

export function radarStats(db, column, player) {
  const rounds = db.prepare(`SELECT game_id, difficulty, won, score, finished_at, json_array_length(guesses) AS attempts
    FROM radar_rounds WHERE ${column}=? AND finished_at IS NOT NULL ORDER BY finished_at, id`).all(player);
  let streak = 0, bestStreak = 0, wins = 0, best = 0, total = 0;
  for (const round of rounds) {
    streak = round.won ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
    wins += round.won;
    best = Math.max(best, round.score);
    total += round.score;
  }
  const title = db.prepare('SELECT title FROM games WHERE id=?');
  return { played: rounds.length, wins, streak, bestStreak, bestScore: best, totalScore: total,
    history: rounds.slice(-10).reverse().map((round) => ({ id: `igdb-${round.game_id}`, title: title.get(round.game_id).title,
      difficulty: round.difficulty, won: Boolean(round.won), score: round.score, attempts: round.attempts, finishedAt: round.finished_at })) };
}

export function radarHandler(db, fetcher = fetch) {
  const covers = new Map();
  const usage = new Map();

  function limit(key, maximum, minutes, { res, fail }) {
    const now = Date.now();
    if (usage.size > 5000) for (const [name, item] of usage) if (item.expires <= now) usage.delete(name);
    let item = usage.get(key);
    if (!item || item.expires <= now) usage.set(key, item = { count: 0, expires: now + minutes * 60000 });
    if (++item.count > maximum) {
      res.setHeader('Retry-After', String(Math.ceil((item.expires - now) / 1000)));
      fail(429, 'Muitas ações seguidas. Aguarde um instante e continue a partida.');
    }
  }

  async function image(size, id, extension) {
    const response = await fetcher(`https://images.igdb.com/igdb/image/upload/${size}/${id}.${extension}`, {
      signal: AbortSignal.timeout(5000), redirect: 'error',
    });
    if (!response.ok) { await response.body?.cancel(); throw new Error(`Imagem IGDB: HTTP ${response.status}`); }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 1024 * 1024) throw new Error('Imagem IGDB acima do limite');
    return bytes;
  }

  async function readCover(entry) {
    let cover = covers.get(entry.id);
    if (!cover) {
      cover = decodePng(await image('t_cover_small', entry.cover, 'png'));
      if (!cover) throw new Error('Capa em formato inesperado');
      if (covers.size >= 100) covers.delete(covers.keys().next().value);
      covers.set(entry.id, cover);
    }
    return cover;
  }

  const entryOf = (pool, id) => pool.guesses.get(id) ?? readEntry(db, id);

  function compare(guess, answer) {
    const gap = guess.year && answer.year - guess.year;
    return { id: `igdb-${guess.id}`, title: guess.title, year: guess.year,
      yearHint: gap === null ? null : gap === 0 ? 'igual' : gap > 0 ? 'depois' : 'antes', yearClose: gap !== null && Math.abs(gap) <= 2,
      genres: guess.genres.slice(0, 4).map((name) => ({ name, match: answer.tags.includes(name) })),
      platforms: guess.platforms.slice(0, 6).map((name) => ({ name, match: answer.platforms.includes(name) })),
      sameCompany: guess.companies.some((name) => answer.companies.includes(name)), sameFranchise: guess.franchise === answer.franchise };
  }

  function contextOf(round, pool) {
    const { data } = db.prepare('SELECT data FROM games WHERE id=?').get(round.game_id);
    return { entry: entryOf(pool, round.game_id), round, summary: localizeGame(db, JSON.parse(data)).summary };
  }

  // Everything the player may see. The title, id and cover address only appear after the round ends.
  async function view(round, pool) {
    if (!round) return null;
    const rules = DIFFICULTIES[round.difficulty];
    const context = contextOf(round, pool);
    const { entry } = context;
    const finished = round.finished_at !== null;
    let picture = null;
    if (!finished) {
      try { picture = mosaic(await readCover(entry), rules.columns[round.guesses.length]); }
      catch (error) { console.warn('Radar Gamer:', error.message); }
    }
    return {
      id: round.id, difficulty: round.difficulty, status: finished ? (round.won ? 'won' : 'lost') : 'active',
      maxAttempts: MAX_ATTEMPTS, missCost: MISS_COST * rules.multiplier, worth: worth(round), picture,
      guesses: round.guesses.map((id) => id === null ? { skipped: true }
        : { ...compare(entryOf(pool, id), entry), correct: matches(entryOf(pool, id), entry) }),
      clues: Object.entries(CLUES).flatMap(([id, clue]) => {
        const value = clue.value(context);
        const used = round.clues.includes(id);
        return value === null && !used ? [] : [{ id, cost: clue.cost * rules.multiplier, used, value: used ? value : null }];
      }),
      score: finished ? round.score : null,
      answer: finished ? { id: `igdb-${entry.id}`, title: entry.title, year: entry.year, genres: entry.tags.slice(0, 4),
        cover: `https://images.igdb.com/igdb/image/upload/t_cover_big/${entry.cover}.jpg` } : null,
    };
  }

  const matches = (guess, answer) => guess.id === answer.id || guess.key === answer.key;
  const misses = (round) => round.won ? round.guesses.length - 1 : round.guesses.length;
  const worth = (round) => DIFFICULTIES[round.difficulty].multiplier * Math.max(MIN_SCORE,
    BASE_SCORE - misses(round) * MISS_COST - round.clues.reduce((sum, id) => sum + CLUES[id].cost, 0));

  // Visitors get an anonymous, HttpOnly identity so their progress is as tamper-proof as an account's.
  function identify(req, userId) {
    const token = /(?:^|;\s*)bg_radar=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    const visitor = token && createHash('sha256').update(token).digest('hex');
    // Unknown tokens are ignored: a forged cookie must not skip the quota for new visitors.
    const known = visitor && db.prepare('SELECT 1 FROM radar_rounds WHERE visitor=?').get(visitor);
    if (!userId) return { column: 'visitor', player: known ? visitor : null };
    if (known) {
      // Signing in keeps what was played before it.
      db.prepare(`DELETE FROM radar_rounds WHERE visitor=? AND finished_at IS NULL
        AND EXISTS (SELECT 1 FROM radar_rounds WHERE user_id=? AND finished_at IS NULL)`).run(visitor, userId);
      db.prepare('UPDATE radar_rounds SET user_id=?, visitor=NULL WHERE visitor=?').run(userId, visitor);
    }
    return { column: 'user_id', player: userId };
  }

  return async (req, res, url, { userId, readBody, requireActive, fail, send, cookie }) => {
    const route = url.pathname.slice('/api/radar'.length);
    const guard = { res, fail };
    const reading = req.method === 'GET' && ['', '/search', '/scene'].includes(route);
    const writing = req.method === 'POST' && ['/rounds', '/clues', '/guesses', '/surrender'].includes(route);
    if (!reading && !writing) fail(['', '/search', '/scene', '/rounds', '/clues', '/guesses', '/surrender'].includes(route) ? 405 : 404, 'Ação não disponível.');
    const body = writing ? await readBody(req, 512) : null;
    if (userId) requireActive(userId);
    let { column, player } = identify(req, userId);
    let headers = {};
    const active = () => player && parse(db.prepare(`SELECT * FROM radar_rounds WHERE ${column}=? AND finished_at IS NULL ORDER BY id DESC LIMIT 1`).get(player));
    if (player) limit(`${route === '/search' ? 'search' : 'play'}:${player}`, route === '/search' ? 240 : 90, 1, guard);
    const pool = await loadPool(db);

    if (route === '/search') {
      if (!active()) fail(409, 'Comece uma rodada para buscar palpites.');
      const query = url.searchParams.get('q') || '';
      if (query.length > 80) fail(400, 'Digite um nome mais curto.');
      return send(200, { games: searchPool(pool, query).map(({ id, title, year, type }) => ({ id: `igdb-${id}`, title, year, type })) });
    }
    if (route === '/scene') {
      const round = player && parse(db.prepare(`SELECT * FROM radar_rounds WHERE id=? AND ${column}=?`).get(Number(url.searchParams.get('round')) || 0, player));
      const entry = round?.clues.includes('cena') ? entryOf(pool, round.game_id) : null;
      if (!entry || entry.adult || !entry.scenes.length) fail(404, 'Cena não encontrada.');
      let scene;
      try { scene = await image('t_screenshot_med', entry.scenes[round.id % entry.scenes.length], 'jpg'); }
      catch { fail(503, 'A cena não pôde ser carregada. Tente novamente.'); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
      return res.end(scene);
    }

    const reply = async (round, status = 200) => send(status, { round: await view(round, pool), stats: player ? radarStats(db, column, player) : null }, headers);
    if (route === '') return reply(active() ?? null);

    if (route === '/rounds') {
      if (!Object.hasOwn(DIFFICULTIES, body.difficulty)) fail(400, 'Escolha uma dificuldade válida.');
      if (active()) return reply(active()); // Two tabs or a double click continue the same round.
      if (!player) {
        // shortcut: one shared quota, because the API cannot trust client addresses behind the proxy; split it per address when it can.
        limit('new-visitors', 600, 10, guard);
        const token = randomBytes(32).toString('hex');
        player = createHash('sha256').update(token).digest('hex');
        headers = { 'Set-Cookie': cookie(token, VISITOR_DAYS * 86400) };
      }
      db.prepare('DELETE FROM radar_rounds WHERE visitor IS NOT NULL AND started_at<?').run(Date.now() - VISITOR_DAYS * 86400000);
      const history = db.prepare(`SELECT game_id FROM radar_rounds WHERE ${column}=? ORDER BY id DESC`).all(player).map((row) => row.game_id);
      let entry = null;
      // A mystery without its cover is unplayable: try other games before giving up.
      for (let attempt = 0; attempt < 3 && !entry; attempt++) {
        const candidate = drawGame(pool, body.difficulty, history);
        if (!candidate) fail(503, 'O catálogo ainda está sendo preparado. Tente novamente em instantes.');
        try { await readCover(candidate); entry = candidate; }
        catch (error) { console.warn('Radar Gamer:', error.message); history.unshift(candidate.id); }
      }
      if (!entry) fail(503, 'As imagens dos jogos estão indisponíveis agora. Tente novamente em instantes.');
      if (!active()) {
        db.prepare(`INSERT INTO radar_rounds(${column},game_id,difficulty,started_at) VALUES (?,?,?,?)`).run(player, entry.id, body.difficulty, Date.now());
      }
      return reply(active(), 201);
    }

    const round = active();
    if (!round || round.id !== body.roundId) fail(409, 'Esta rodada já terminou. Atualize para continuar jogando.');
    const finish = (won) => {
      round.won = Number(won);
      round.finished_at = Date.now();
      const { streak } = radarStats(db, column, player);
      round.score = won ? Math.round(worth(round) * (1 + Math.min(streak, 10) * 0.05)) : 0;
    };
    if (route === '/clues') {
      if (typeof body.clue !== 'string' || !Object.hasOwn(CLUES, body.clue)) fail(400, 'Pista inválida.');
      if (CLUES[body.clue].value(contextOf(round, pool)) === null) fail(400, 'Esta pista não está disponível para o jogo atual.');
      if (!round.clues.includes(body.clue)) round.clues.push(body.clue);
    } else if (route === '/surrender') {
      finish(false);
    } else {
      const { gameId } = body;
      const id = gameId === null ? null : typeof gameId === 'string' && /^igdb-\d{1,15}$/.test(gameId) ? Number(gameId.slice(5)) : NaN;
      if (id !== null && !pool.guesses.has(id)) fail(400, 'Escolha um jogo da lista de sugestões.');
      if (id !== null && round.guesses.includes(id)) fail(409, 'Você já tentou esse jogo nesta rodada.');
      round.guesses.push(id);
      const answer = entryOf(pool, round.game_id);
      if (id !== null && matches(pool.guesses.get(id), answer)) finish(true);
      else if (round.guesses.length === MAX_ATTEMPTS) finish(false);
    }
    db.prepare('UPDATE radar_rounds SET clues=?, guesses=?, finished_at=?, won=?, score=? WHERE id=?')
      .run(JSON.stringify(round.clues), JSON.stringify(round.guesses), round.finished_at, round.won, round.score, round.id);
    return reply(round);
  };
}
