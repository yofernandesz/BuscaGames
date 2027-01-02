// Two full 90-day windows, so every period in the panel has a previous one to compare with.
export const REPORT_DAYS = 180;
const TOP_GAMES = 8;
const LIST_LIMIT = 6;

// Timestamps are stored in UTC and grouped by São Paulo time (UTC-3), as in the dashboard.
// Anonymous Radar rounds expire, so only rounds from accounts keep a comparable history.
function readHistory(db) {
  const first = db.prepare(`SELECT date('now','-3 hours',?) AS day`).get(`-${REPORT_DAYS - 1} days`).day;
  const history = Array.from({ length: REPORT_DAYS }, (_, index) => ({
    day: new Date(Date.parse(first) + index * 86400000).toISOString().slice(0, 10),
    registrations: 0, reviews: 0, comments: 0, rounds: 0, blocks: Array(8).fill(0),
  }));
  const byDay = new Map(history.map(row => [row.day, row]));
  const rows = db.prepare(`WITH activity(kind, at) AS (
      SELECT CASE event WHEN 'Cadastro criado' THEN 'registrations' ELSE 'reviews' END, datetime(created,'-3 hours')
        FROM account_events WHERE event IN ('Cadastro criado','Cadastro revisado') AND created >= ?
      UNION ALL SELECT 'comments', datetime(created_at,'-3 hours') FROM comments
      UNION ALL SELECT 'comments', datetime(created_at,'-3 hours') FROM comment_replies
      UNION ALL SELECT 'rounds', datetime(started_at / 1000,'unixepoch','-3 hours') FROM radar_rounds WHERE user_id IS NOT NULL
    )
    SELECT date(at) AS day, CAST(strftime('%H',at) AS INTEGER) / 3 AS block, kind, COUNT(*) AS total
    FROM activity WHERE at >= ? GROUP BY 1, 2, 3`).all(first, first);
  for (const { day, block, kind, total } of rows) {
    const entry = byDay.get(day);
    if (!entry) continue;
    entry[kind] += total;
    // Reviews are staff work; the weekly rhythm shows what players do.
    if (kind !== 'reviews') entry.blocks[block] += total;
  }
  return history;
}

const features = {
  'Favoritar jogos': 'SELECT user_id FROM user_favorites',
  'Guardar para jogar mais tarde': 'SELECT user_id FROM user_play_later',
  'Dar notas': 'SELECT user_id FROM user_ratings',
  'Comentar ou responder': 'SELECT user_id FROM comments UNION SELECT user_id FROM comment_replies',
  'Seguir jogadores': 'SELECT follower_id FROM user_follows',
  'Montar o Top 5': 'SELECT user_id FROM user_top_five',
  'Informar o que está jogando': 'SELECT user_id FROM user_playing',
  'Jogar o Radar Gamer': 'SELECT user_id FROM radar_rounds WHERE user_id IS NOT NULL',
  'Entrar com Google': 'SELECT user_id FROM google_accounts',
};

export function adminReport(db) {
  // CROSS JOIN keeps the actions first: otherwise SQLite reads the whole catalog and stalls the API.
  const games = db.prepare(`WITH actions(game_id, favorite, rating, comment, playing) AS (
      SELECT game_id, 1, NULL, 0, 0 FROM user_favorites
      UNION ALL SELECT game_id, 0, rating, 0, 0 FROM user_ratings
      UNION ALL SELECT game_id, 0, NULL, 1, 0 FROM comments
      UNION ALL SELECT game_id, 0, NULL, 0, 1 FROM user_playing
    )
    SELECT 'igdb-' || g.id AS id, g.title, json_extract(g.data,'$.cover') AS cover, COUNT(*) AS total,
      SUM(favorite) AS favorites, COUNT(actions.rating) AS ratings, AVG(actions.rating) AS average,
      SUM(comment) AS comments, SUM(playing) AS playing
    FROM actions CROSS JOIN games g ON g.id=actions.game_id
    GROUP BY g.id ORDER BY total DESC, favorites DESC, g.title LIMIT ${TOP_GAMES}`).all();
  const genres = db.prepare(`SELECT genre.value AS label, COUNT(*) AS value
    FROM user_favorites f JOIN games g ON g.id=f.game_id, json_each(g.data,'$.genres') genre
    GROUP BY genre.value ORDER BY value DESC, label LIMIT ${LIST_LIMIT}`).all();
  const platforms = db.prepare(`SELECT platform AS label, COUNT(DISTINCT user_id) AS value
    FROM user_playing GROUP BY platform ORDER BY value DESC, label LIMIT ${LIST_LIMIT}`).all();
  const adoption = Object.entries(features).map(([label, sql]) => ({
    label, value: db.prepare(`SELECT COUNT(*) AS total FROM (SELECT DISTINCT * FROM (${sql}))`).get().total,
  })).sort((a, b) => b.value - a.value);
  return { history: readHistory(db), games, genres, platforms, adoption };
}

export function lastCatalogSync(db) {
  const row = db.prepare("SELECT value FROM state WHERE key='lastSuccess'").get();
  return row ? JSON.parse(row.value) : null;
}
