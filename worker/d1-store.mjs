import { initialState } from '../server/api.mjs';

const WRITE_ATTEMPTS = 12;

const selectMeta = 'SELECT version, demo FROM board_meta WHERE id = 1';
const selectEntries = 'SELECT kind, id, content FROM board_entry ORDER BY version, id';
const versionMatches = 'EXISTS (SELECT 1 FROM board_meta WHERE id = 1 AND version = ?)';

function storedRows(state) {
  const rows = new Map();
  function insert(kind, id, value) {
    rows.set(`${kind}/${id}`, { kind, id, content: JSON.stringify(value) });
  }
  for (const listing of state.listings) insert('listing', listing.id, listing);
  for (const { messages, ...thread } of state.threads) {
    insert('thread', thread.id, thread);
    for (const message of messages) insert('message', message.id, { ...message, threadId: thread.id });
  }
  return rows;
}

function decodeState(meta, rows) {
  const listings = [];
  const threads = new Map();
  const messages = [];
  for (const row of rows) {
    const entry = JSON.parse(row.content);
    if (row.kind === 'listing') listings.push(entry);
    if (row.kind === 'thread') threads.set(row.id, { ...entry, messages: [] });
    if (row.kind === 'message') messages.push(entry);
  }
  for (const { threadId, ...message } of messages) threads.get(threadId)?.messages.push(message);
  listings.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return { demo: Boolean(meta.demo), listings, threads: [...threads.values()] };
}

export function createD1Store(db, { demo = true, now = () => new Date() } = {}) {
  async function initialize() {
    const seeded = initialState({ demo, now: now() });
    const createBoard = db.prepare('INSERT OR IGNORE INTO board_meta VALUES (1, 0, ?)').bind(Number(demo));
    const entries = seeded.listings.map(listing => db.prepare(`
      INSERT OR IGNORE INTO board_entry (kind, id, version, content)
      SELECT 'listing', ?, 0, ? WHERE EXISTS (SELECT 1 FROM board_meta WHERE id = 1 AND version = 0 AND demo = 1)
    `).bind(listing.id, JSON.stringify(listing)));
    await db.batch([createBoard, ...entries]);
  }

  async function readSnapshot() {
    const readBoard = () => db.batch([db.prepare(selectMeta), db.prepare(selectEntries)]);
    let [metaRows, entries] = await readBoard();
    if (!metaRows.results.length) {
      await initialize();
      [metaRows, entries] = await readBoard();
    }
    const meta = metaRows.results[0];
    return { version: meta.version, state: decodeState(meta, entries.results) };
  }

  return {
    async read() {
      return (await readSnapshot()).state;
    },
    async update(mutator) {
      for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
        const { version, state } = await readSnapshot();
        const before = storedRows(state);
        const result = mutator(state);
        const after = storedRows(state);
        const writes = [];
        for (const [key, { kind, id, content }] of after) {
          if (before.get(key)?.content === content) continue;
          writes.push(db.prepare(`
            INSERT INTO board_entry (kind, id, version, content)
            SELECT ?, ?, ?, ? WHERE ${versionMatches}
            ON CONFLICT (kind, id) DO UPDATE SET content = excluded.content
          `).bind(kind, id, version + 1, content, version));
        }
        for (const [key, { kind, id }] of before) {
          if (after.has(key)) continue;
          writes.push(db.prepare(`DELETE FROM board_entry WHERE kind = ? AND id = ? AND ${versionMatches}`).bind(kind, id, version));
        }
        // Each row write is conditional on the observed revision. D1 commits a batch atomically.
        writes.push(db.prepare('UPDATE board_meta SET version = version + 1 WHERE id = 1 AND version = ?').bind(version));
        const results = await db.batch(writes);
        if (results.at(-1).meta.changes === 1) return result;
      }
      throw new Error('The board remained busy after retrying the write.');
    },
  };
}
