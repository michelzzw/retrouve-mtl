import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createWorker } from '../worker/site.mjs';

const migration = readFileSync(new URL('../drizzle/0000_board.sql', import.meta.url), 'utf8');
const origin = 'https://retrouve.example';

function d1Database(context) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration);
  context.after(() => sqlite.close());
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind: (...values) => ({ statement, values, sql }),
        statement,
        values: [],
        sql,
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(({ sql, statement, values }) => /^SELECT/i.test(sql.trim())
          ? { results: statement.all(...values) }
          : { meta: statement.run(...values) });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function browser(worker, env) {
  let cookie;
  return async function request(path, method = 'GET', body) {
    const headers = new Headers({ origin });
    if (body !== undefined) headers.set('content-type', 'application/json');
    if (cookie) headers.set('cookie', cookie);
    const response = await worker.fetch(new Request(`${origin}${path}`, { method, headers, body: JSON.stringify(body) }), env);
    cookie ??= response.headers.get('set-cookie')?.split(';')[0];
    return { response, data: await response.json() };
  };
}

test('worker serves embedded assets and initializes its D1 board', async context => {
  const worker = createWorker({ '/index.html': Buffer.from('<title>Retrouve</title>').toString('base64') });
  const html = await worker.fetch(new Request(origin));
  assert.equal(html.headers.get('permissions-policy'), 'geolocation=(self)');
  assert.equal(await html.text(), '<title>Retrouve</title>');
  const request = browser(worker, { DB: d1Database(context) });
  const board = await request('/api/board');
  assert.match(board.response.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Secure/);
  assert.ok(board.data.listings.length > 0);
});

test('D1 retains concurrent publishes and mediates private messages across worker requests', async context => {
  const env = { DB: d1Database(context), DEMO_MODE: '0' };
  const worker = createWorker({});
  const finder = browser(worker, env);
  const sender = browser(worker, env);
  const spectator = browser(worker, env);
  await Promise.all([finder('/api/board'), sender('/api/board'), spectator('/api/board')]);

  const listing = {
    type: 'found', title: 'Clés avec ruban rouge', category: 'keys', city: 'montreal', area: 'Parc La Fontaine',
    eventDate: '2026-02-17', language: 'fr-CA', description: 'J’ai trouvé ces clés près de la patinoire.',
    location: { lat: 45.52536, lng: -73.56984, accuracyMeters: 38.9 },
  };
  const posts = await Promise.all(Array.from({ length: 5 }, (_, index) => finder('/api/listings', 'POST', {
    ...listing, title: `${listing.title} ${index + 1}`,
  })));
  assert.ok(posts.every(result => result.response.status === 201));
  const board = await sender('/api/board');
  assert.equal(board.data.listings.length, 5);

  const id = posts[0].data.listing.id;
  assert.deepEqual(board.data.listings.find(item => item.id === id).location, { lat: 45.53, lng: -73.57, accuracyMeters: 1000 });
  const claim = await sender(`/api/listings/${id}/threads`, 'POST', { text: 'Il y a trois clés.' });
  assert.equal(claim.response.status, 201);
  const replyPath = `/api/threads/${claim.data.thread.id}/messages`;
  const reply = await finder(replyPath, 'POST', { text: 'Je peux vous retrouver au parc.' });
  assert.equal(reply.response.status, 201);
  const result = await sender('/api/threads');
  assert.deepEqual(result.data.threads[0].messages.map(({ mine }) => mine), [true, false]);
  assert.deepEqual((await spectator('/api/threads')).data.threads, []);
  const closure = await finder(`/api/listings/${id}`, 'PATCH', { status: 'resolved' });
  assert.equal(closure.data.listing.status, 'resolved');
  const removal = await finder(`/api/listings/${id}`, 'PATCH', { location: null });
  assert.equal(removal.response.status, 200);
  const updated = await spectator('/api/board');
  assert.ok(!Object.hasOwn(updated.data.listings.find(item => item.id === id), 'location'));
});
