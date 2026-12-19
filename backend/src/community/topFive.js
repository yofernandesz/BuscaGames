import { accountTransaction } from './accountEmail.js';
import { combinedAgeRating } from '../catalog/age-rating.js';
import { steamAppId } from '../catalog/prices.js';

export function initializeTopFive(db) {
  accountTransaction(db, () => db.exec(`
    CREATE TABLE IF NOT EXISTS top_five_onboarding (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      completed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS user_top_five (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      position INTEGER NOT NULL CHECK(typeof(position) = 'integer' AND position BETWEEN 1 AND 5),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(user_id, position), UNIQUE(user_id, game_id)
    );
    CREATE INDEX IF NOT EXISTS top_five_game ON user_top_five(game_id);
  `));
}

export function needsTopFive(db, userId) {
  return Boolean(db.prepare('SELECT 1 FROM top_five_onboarding WHERE user_id=? AND completed_at IS NULL').get(userId));
}

export function readTopFive(db, userId) {
  return db.prepare(`SELECT t.position, g.data, r.rating, p.app_id, p.age_rating
    FROM user_top_five t JOIN games g ON g.id=t.game_id
    LEFT JOIN game_prices p ON p.game_id=t.game_id
    LEFT JOIN user_ratings r ON r.user_id=t.user_id AND r.game_id=t.game_id
    WHERE t.user_id=? ORDER BY t.position`).all(userId).map(({ position, data, rating, ...saved }) => {
    const game = JSON.parse(data);
    const { id, title, cover, releaseDate, genres } = game;
    const ageRating = combinedAgeRating(game, saved.app_id === steamAppId(game) ? saved : null);
    return { id, title, cover, releaseDate, genres, ageRating, position, rating };
  });
}

export function saveTopFive(db, userId, gameIds, fail) {
  if (!Array.isArray(gameIds) || gameIds.length > 5
    || gameIds.some(id => typeof id !== 'string' || !/^igdb-[1-9]\d{0,15}$/.test(id) || !Number.isSafeInteger(Number(id.slice(5))))
    || new Set(gameIds).size !== gameIds.length) {
    fail(400, 'Selecione até cinco jogos diferentes do catálogo.');
  }
  const ids = gameIds.map(id => Number(id.slice(5)));
  return accountTransaction(db, () => {
    if (needsTopFive(db, userId) && ids.length !== 5) fail(400, 'Escolha cinco jogos para concluir as boas-vindas.');
    const exists = db.prepare('SELECT 1 FROM games WHERE id=?');
    if (ids.some(id => !exists.get(id))) fail(400, 'Um dos jogos não está mais no catálogo. Atualize sua seleção.');

    const previous = new Map(db.prepare('SELECT * FROM user_top_five WHERE user_id=?').all(userId).map(row => [row.game_id, row]));
    const now = new Date().toISOString();
    db.prepare('DELETE FROM user_top_five WHERE user_id=?').run(userId);
    const insert = db.prepare('INSERT INTO user_top_five(user_id,game_id,position,created_at,updated_at) VALUES (?,?,?,?,?)');
    ids.forEach((id, index) => {
      const old = previous.get(id);
      const position = index + 1;
      insert.run(userId, id, position, old?.created_at ?? now, old?.position === position ? old.updated_at : now);
    });
    db.prepare('UPDATE top_five_onboarding SET completed_at=? WHERE user_id=? AND completed_at IS NULL').run(now, userId);
    return readTopFive(db, userId);
  });
}
