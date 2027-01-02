import { label } from './localization.js';

function picks(db, genres, { gameId = 0, userId = 0 } = {}) {
  const storedGenres = [...new Set(genres)].slice(0, 3);
  if (!storedGenres.length) return [];
  const section = db.prepare(`
    SELECT g.id, g.title, g.released, json_extract(g.data, '$.cover') AS cover
    FROM games g INDEXED BY games_search_rank
    WHERE g.id<>? AND instr(json_extract(g.data, '$.genres'), ?)>0
      AND NOT EXISTS (SELECT 1 FROM user_favorites WHERE user_id=? AND game_id=g.id)
      AND NOT EXISTS (SELECT 1 FROM user_play_later WHERE user_id=? AND game_id=g.id)
      AND NOT EXISTS (SELECT 1 FROM user_ratings WHERE user_id=? AND game_id=g.id)
      AND NOT EXISTS (SELECT 1 FROM user_top_five WHERE user_id=? AND game_id=g.id)
    ORDER BY g.rating_count DESC, g.id LIMIT 3
  `);
  const groups = storedGenres.map((genre) => section.all(gameId, JSON.stringify(genre), userId, userId, userId, userId)
    .map((row) => ({ ...row, genre: label(genre) })));
  const matches = new Map();
  for (let rank = 0; rank < 3; rank++) {
    for (const group of groups) {
      if (!group[rank]) continue;
      const { id, title, released, cover, genre } = group[rank];
      if (matches.has(id)) continue;
      matches.set(id, { id: `igdb-${id}`, title, cover, genre,
        year: released ? new Date(released * 1000).getUTCFullYear() : null });
      if (matches.size === 3) return [...matches.values()];
    }
  }
  return [...matches.values()];
}

export function similarGames(db, gameId) {
  const row = db.prepare("SELECT json_extract(data, '$.genres') AS genres FROM games WHERE id=?").get(gameId);
  return row ? { games: picks(db, JSON.parse(row.genres || '[]'), { gameId }) } : null;
}

export function recommendations(db, userId) {
  const signals = db.prepare(`
    WITH signals AS (
      SELECT game_id, 3 AS weight FROM user_top_five WHERE user_id=?
      UNION ALL
      SELECT game_id, 2 FROM (SELECT game_id FROM user_ratings WHERE user_id=? AND rating>=4
        ORDER BY rating DESC, game_id LIMIT 20)
      UNION ALL
      SELECT game_id, 1 FROM (SELECT game_id FROM user_favorites WHERE user_id=? ORDER BY game_id LIMIT 20)
    )
    SELECT genre.value AS name FROM signals s JOIN games g ON g.id=s.game_id, json_each(g.data, '$.genres') genre
    GROUP BY genre.value ORDER BY SUM(s.weight) DESC, genre.value LIMIT 3
  `).all(userId, userId, userId);
  return { games: picks(db, signals.map(({ name }) => name), { userId }), hasInterests: signals.length > 0 };
}

// Names behind the IDs of a game's base title and add-ons. IDs missing from the catalog are left out:
// their pages would not open. Expansions come first, then the most reviewed content.
export function linkedGames(db, game) {
  const rows = db.prepare(`
    SELECT g.id, g.title, g.released, json_extract(g.data, '$.cover') AS cover, json_extract(g.data, '$.type') AS type
    FROM games g WHERE g.id IN (SELECT value FROM json_each(?)) ORDER BY g.rating_count DESC, g.id
  `);
  const read = (ids) => rows.all(JSON.stringify(ids.map((id) => Number(id.slice(5))))).map(({ id, title, released, cover, type }) => ({
    id: `igdb-${id}`, title, cover, type: label(type), year: released ? new Date(released * 1000).getUTCFullYear() : null,
    expansion: /expansion/i.test(type),
  })).sort((a, b) => b.expansion - a.expansion).map(({ expansion: _expansion, ...item }) => item);
  return {
    parent: game.parentId ? read([game.parentId])[0] ?? null : null,
    related: game.relatedIds?.length ? read(game.relatedIds) : [],
  };
}
