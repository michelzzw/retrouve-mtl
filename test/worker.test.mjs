import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createWorker } from '../worker/site.mjs';

const migrations = ['0000_board.sql', '0001_identity.sql']
  .map(path => readFileSync(new URL('../drizzle/' + path, import.meta.url), 'utf8'));
const origin = 'https://retrouve.example';

function d1Database(context) {
  const sqlite = new DatabaseSync(':memory:');
  for (const migration of migrations) sqlite.exec(migration);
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
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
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
    contactEmail: 'finder@example.test',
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
  const claim = await sender(`/api/listings/${id}/threads`, 'POST', { text: 'Il y a trois clés.', contactEmail: 'claimant@example.test' });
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
test('D1 retains account ownership across devices and leaves older board data intact', async context => {
  const env = { DB: d1Database(context), DEMO_AUTH: '1' };
  const worker = createWorker({});
  const first = browser(worker, env);
  const second = browser(worker, env);
  const initial = await first('/api/board');
  const email = 'sql-demo@example.test';
  const payload = { email, locale: 'fr', mode: 'login' };
  const guestPost = await first('/api/listings', 'POST', {
    type: 'lost', title: 'Carnet rouge', description: 'Un carnet de démonstration.', category: 'other',
    city: 'montreal', area: 'Parc Laurier', eventDate: '2026-02-17', contactEmail: email,
  });
  assert.equal(guestPost.response.status, 201);
  assert.equal(guestPost.data.listing.contactEmail, undefined);
  const firstCode = await first('/api/account/code', 'POST', payload);
  assert.match(firstCode.data.demoCode, /^[A-Z2-9]{8}$/);
  const login = await first('/api/account/verify', 'POST', { ...payload, code: firstCode.data.demoCode, adoptGuest: true });
  assert.equal(login.data.account.email, email);
  assert.match(login.response.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Secure/);
  assert.ok((await first('/api/board')).data.listings.find(item => item.id === guestPost.data.listing.id).mine);

  await second('/api/account');
  const secondCode = await second('/api/account/code', 'POST', payload);
  assert.equal(secondCode.response.status, 429);
  const nonDemoAddress = await second('/api/account/code', 'POST', { ...payload, email: 'private@example.net' });
  assert.equal(nonDemoAddress.data.error, 'mail_unavailable');

  // Expire only the request cooldown without altering accounts or historical rows.
  const row = await env.DB.batch([env.DB.prepare("SELECT content FROM identity_entry WHERE kind = 'challenge'")]);
  assert.doesNotMatch(row[0].results[0].content, new RegExp(firstCode.data.demoCode));
  const entry = JSON.parse(row[0].results[0].content);
  entry.createdAt -= 61_000;
  await env.DB.batch([env.DB.prepare("UPDATE identity_entry SET content = ? WHERE kind = 'challenge' AND id = ?").bind(JSON.stringify(entry), entry.id)]);
  const newCode = await second('/api/account/code', 'POST', payload);
  assert.equal(newCode.response.status, 201);
  assert.equal((await second('/api/account/verify', 'POST', { ...payload, code: newCode.data.demoCode })).data.account.email, email);

  const restored = (await second('/api/board')).data.listings;
  assert.ok(restored.find(item => item.id === guestPost.data.listing.id).mine);
  assert.ok(initial.data.listings.every(item => restored.some(saved => saved.id === item.id)));
  assert.doesNotMatch(JSON.stringify(restored), /sql-demo@example\.test/);
});


test('the hosted Worker creates password accounts in D1 without an email provider', async context => {
  const env = { DB: d1Database(context), DEMO_MODE: '0', PASSWORD_SIGNUP: '1', PASSWORD_PEPPER: '78'.repeat(32) };
  const worker = createWorker({});
  const email = 'worker-signup@example.net';
  const password = 'a durable test passphrase only';
  const first = browser(worker, env);
  const setup = await first('/api/account');
  assert.equal(setup.data.passwordSignup, true);
  assert.equal(setup.data.mailAvailable, false);
  assert.equal((await first('/api/account/register', 'POST', { email, password })).data.account.emailVerified, false);

  // A second runtime request may be served by another isolate.
  const second = browser(createWorker({}), { ...env, PASSWORD_SIGNUP: '0' });
  const settings = await second('/api/account');
  assert.equal(settings.data.passwordSignup, false);
  assert.equal(settings.data.passwordLogin, true);
  assert.equal((await second('/api/account/login-password', 'POST', { email, password })).data.account.email, email);
  const rows = await env.DB.batch([env.DB.prepare("SELECT content FROM identity_entry WHERE kind = 'account'")]);
  assert.doesNotMatch(rows[0].results[0].content, /a durable test passphrase/);
});
