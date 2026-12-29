import { accountTransaction } from '../account/accountEmail.js';
import { label } from '../catalog/localization.js';
import { PLAYING_LIMIT, PLAYING_MAX_HOURS, PLAYING_PLATFORMS } from '../../../shared/playingPolicy.mjs';

export function initializePlaying(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS user_playing (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK(typeof(position) = 'integer' AND position BETWEEN 1 AND ${PLAYING_LIMIT}),
    platform TEXT NOT NULL,
    hours INTEGER NOT NULL CHECK(typeof(hours) = 'integer' AND hours BETWEEN 0 AND ${PLAYING_MAX_HOURS}),
    PRIMARY KEY(user_id, position), UNIQUE(user_id, game_id)
  );
  CREATE INDEX IF NOT EXISTS playing_game ON user_playing(game_id);`);
}

// Mesmos nomes exibidos pelo catálogo público.
const platformsOf = data => (JSON.parse(data).platforms ?? []).map(label);

export function readPlaying(db, userId) {
  return db.prepare(`SELECT p.platform, p.hours, g.data FROM user_playing p JOIN games g ON g.id=p.game_id
    WHERE p.user_id=? ORDER BY p.position`).all(userId).map(({ platform, hours, data }) => {
    const { id, title, cover } = JSON.parse(data);
    return { id, title, cover, platforms: platformsOf(data), platform, hours };
  });
}

export function savePlaying(db, userId, games, fail) {
  if (!Array.isArray(games) || games.length > PLAYING_LIMIT
    || games.some(game => typeof game?.id !== 'string' || !/^igdb-[1-9]\d{0,15}$/.test(game.id) || !Number.isSafeInteger(Number(game.id.slice(5))))
    || new Set(games.map(game => game.id)).size !== games.length) {
    fail(400, 'Selecione até cinco jogos diferentes do catálogo.');
  }
  if (games.some(({ hours }) => !Number.isInteger(hours) || hours < 0 || hours > PLAYING_MAX_HOURS)) {
    fail(400, 'Informe as horas de jogo com um número inteiro de 0 a 99.999.');
  }
  return accountTransaction(db, () => {
    const read = db.prepare('SELECT data FROM games WHERE id=?');
    // Uma plataforma já salva continua válida se o catálogo deixar de informá-la.
    const saved = new Map(readPlaying(db, userId).map(game => [game.id, game.platform]));
    for (const { id, platform } of games) {
      const row = read.get(Number(id.slice(5)));
      if (!row) fail(400, 'Um dos jogos não está mais no catálogo. Atualize sua seleção.');
      if (typeof platform !== 'string' || ![...platformsOf(row.data), ...PLAYING_PLATFORMS, saved.get(id)].includes(platform)) {
        fail(400, 'Escolha a plataforma de cada jogo.');
      }
    }
    db.prepare('DELETE FROM user_playing WHERE user_id=?').run(userId);
    const insert = db.prepare('INSERT INTO user_playing(user_id,game_id,position,platform,hours) VALUES (?,?,?,?,?)');
    games.forEach(({ id, platform, hours }, index) => insert.run(userId, Number(id.slice(5)), index + 1, platform, hours));
    return readPlaying(db, userId);
  });
}
