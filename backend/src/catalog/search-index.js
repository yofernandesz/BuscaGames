import { setTimeout as pause } from 'node:timers/promises';

const READY = 'searchIndexReady';
const CURSOR = 'searchIndexCursor';
// Above this, scanning the covering index costs less than one row lookup per match.
const MAX_CANDIDATES = 3000;

const read = (db, key) => {
  const row = db.prepare('SELECT value FROM state WHERE key=?').get(key);
  return row ? JSON.parse(row.value) : null;
};
const write = (db, key, value) => db.prepare('INSERT OR REPLACE INTO state VALUES (?, ?)').run(key, JSON.stringify(value));

// The index stores only trigrams and row IDs, so it stays small and never duplicates the text.
export function initializeSearchIndex(db) {
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS games_trigram USING fts5(
      search, content='', contentless_delete=1, detail=none, tokenize='trigram case_sensitive 1'
    );
    CREATE TRIGGER IF NOT EXISTS games_trigram_insert AFTER INSERT ON games BEGIN
      INSERT INTO games_trigram(rowid, search) VALUES (NEW.id, NEW.search);
    END;
    CREATE TRIGGER IF NOT EXISTS games_trigram_update AFTER UPDATE OF search ON games WHEN OLD.search <> NEW.search BEGIN
      DELETE FROM games_trigram WHERE rowid=OLD.id;
      INSERT INTO games_trigram(rowid, search) VALUES (NEW.id, NEW.search);
    END;
    CREATE TRIGGER IF NOT EXISTS games_trigram_delete AFTER DELETE ON games BEGIN
      DELETE FROM games_trigram WHERE rowid=OLD.id;
    END;
  `);
}

// Index existing games in small transactions, so a large catalog never delays the boot or the API.
// The cursor follows (search, id): a row only moves when its text changes, and then the trigger indexes it.
export async function buildSearchIndex(db, { batch = 100, delay = 40, signal } = {}) {
  if (read(db, READY)) return;
  const next = db.prepare(`SELECT id, search FROM games INDEXED BY games_search
    WHERE (search, id) > (?, ?) ORDER BY search, id LIMIT ?`);
  const remove = db.prepare('DELETE FROM games_trigram WHERE rowid=?');
  const insert = db.prepare('INSERT INTO games_trigram(rowid, search) VALUES (?, ?)');
  let cursor = read(db, CURSOR) || ['', 0];
  while (!signal?.aborted) {
    const rows = next.all(...cursor, batch);
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const { id, search } of rows) { remove.run(id); insert.run(id, search); }
      if (rows.length) { cursor = [rows.at(-1).search, rows.at(-1).id]; write(db, CURSOR, cursor); }
      if (rows.length < batch) {
        write(db, READY, true);
        db.prepare('DELETE FROM state WHERE key=?').run(CURSOR);
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    if (rows.length < batch) return;
    await pause(delay);
  }
}

export function startSearchIndex(db) {
  const controller = new AbortController();
  buildSearchIndex(db, { signal: controller.signal })
    .catch((error) => console.warn('Índice de busca:', error.message)); // Searches keep using the full scan.
  return () => controller.abort();
}

// Returns null when the index cannot answer: short text, broad matches or a build in progress.
export function searchCandidates(db, text) {
  const characters = [...text];
  if (characters.length < 3 || text.includes('\0') || !read(db, READY)) return null;
  const trigrams = new Set(characters.slice(2).map((_, i) => characters.slice(i, i + 3).join('')));
  const match = [...trigrams].slice(0, 40).map((value) => `"${value.replaceAll('"', '""')}"`).join(' AND ');
  const ids = db.prepare('SELECT rowid FROM games_trigram WHERE games_trigram MATCH ? LIMIT ?').all(match, MAX_CANDIDATES + 1);
  return ids.length > MAX_CANDIDATES ? null : ids.map((row) => row.rowid);
}
