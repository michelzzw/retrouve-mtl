import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createAppServer } from '../server/index.mjs';

const now = () => new Date('2026-02-17T15:00:00.000Z');
const foundKeys = {
  type: 'found',
  title: 'Clés avec ruban rouge',
  category: 'keys',
  city: 'montreal',
  area: 'Parc La Fontaine',
  eventDate: '2026-02-17',
  language: 'fr-CA',
  description: 'J’ai trouvé ces clés près de la patinoire.',
};

function browser(origin, initialCookie) {
  let cookie = initialCookie;
  return {
    get cookie() { return cookie; },
    async request(path, { body, method = 'GET', headers } = {}) {
      const requestHeaders = new Headers(headers);
      if (cookie) requestHeaders.set('cookie', cookie);
      if (body !== undefined && !requestHeaders.has('content-type')) {
        requestHeaders.set('content-type', 'application/json');
      }
      const response = await fetch(`${origin}${path}`, {
        method,
        headers: requestHeaders,
        body: typeof body === 'string' ? body : JSON.stringify(body),
      });
      cookie ??= response.headers.get('set-cookie')?.split(';')[0];
      return { response, data: await response.json() };
    },
  };
}

async function fixture(context, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'retrouve-test-'));
  const dataFile = join(directory, 'board.json');
  const servers = [];
  context.after(async () => {
    for (const server of servers) {
      if (!server.listening) continue;
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
    await rm(directory, { recursive: true, force: true });
  });

  async function start() {
    const server = await createAppServer({ ...options, dataFile, now, onError: error => assert.fail(error.stack) });
    servers.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { origin: `http://127.0.0.1:${server.address().port}`, server };
  }

  return { ...await start(), start };
}

test('separate browsers can post, contact one another, reply, and resolve a report', async context => {
  const { origin } = await fixture(context, { demo: false });
  const finder = browser(origin);
  const claimant = browser(origin);
  const spectator = browser(origin);
  const initial = await finder.request('/api/board');
  assert.deepEqual(initial.data, { demo: false, listings: [] });
  assert.match(initial.response.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);

  const post = await finder.request('/api/listings', { method: 'POST', body: foundKeys });
  assert.equal(post.response.status, 201);
  const { listing } = post.data;
  assert.equal(listing.mine, true);
  assert.equal(listing.status, 'open');
  assert.equal(listing.owner, undefined);

  const board = await claimant.request('/api/board');
  assert.equal(board.data.listings[0].id, listing.id);
  assert.equal(board.data.listings[0].mine, false);
  const unauthorizedClosure = await claimant.request(`/api/listings/${listing.id}`, { method: 'PATCH', body: { status: 'resolved' } });
  assert.equal(unauthorizedClosure.response.status, 404);

  const threadPath = `/api/listings/${listing.id}/threads`;
  const self = await finder.request(threadPath, { method: 'POST', body: { text: 'My own listing' } });
  assert.equal(self.data.error, 'own_listing');
  const claim = await claimant.request(threadPath, { method: 'POST', body: { text: 'Il y a trois clés et une étiquette gravée.' } });
  assert.equal(claim.response.status, 201);
  assert.equal(claim.data.thread.messages[0].mine, true);
  assert.equal(claim.data.thread.messages[0].sender, undefined);
  const repeatedClaim = await claimant.request(threadPath, { method: 'POST', body: { text: 'Deuxième tentative' } });
  assert.equal(repeatedClaim.data.error, 'thread_exists');

  const { thread } = claim.data;
  assert.deepEqual((await spectator.request('/api/threads')).data, { threads: [] });
  const replyPath = `/api/threads/${thread.id}/messages`;
  assert.equal((await spectator.request(replyPath, { method: 'POST', body: { text: 'My reply' } })).response.status, 404);
  const inbox = await finder.request('/api/threads');
  assert.equal(inbox.data.threads[0].messages[0].mine, false);
  const reply = await finder.request(replyPath, { method: 'POST', body: { text: 'Cela correspond. Je peux vous retrouver au pavillon.' } });
  assert.equal(reply.response.status, 201);
  const claimantInbox = await claimant.request('/api/threads');
  assert.deepEqual(claimantInbox.data.threads[0].messages.map(({ mine }) => mine), [true, false]);

  const closure = await finder.request(`/api/listings/${listing.id}`, { method: 'PATCH', body: { status: 'resolved' } });
  assert.equal(closure.data.listing.status, 'resolved');
  assert.equal((await spectator.request(threadPath, { method: 'POST', body: { text: 'New claim' } })).data.error, 'listing_closed');
  const reopened = await finder.request(`/api/listings/${listing.id}`, { method: 'PATCH', body: { status: 'open' } });
  assert.equal(reopened.data.listing.status, 'open');
});

test('parallel writes survive a restart and existing browser ownership survives', async context => {
  const { origin, server, start } = await fixture(context, { demo: false });
  const owner = browser(origin);
  await owner.request('/api/board');
  const titles = ['未找到的钥匙', 'Clés avec ruban vert', 'Three brass keys'];
  const saves = await Promise.all(titles.map(title => owner.request('/api/listings', { method: 'POST', body: { ...foundKeys, title } })));
  assert.deepEqual(saves.map(save => save.response.status), [201, 201, 201]);

  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  const reopened = await start();
  const board = await browser(reopened.origin, owner.cookie).request('/api/board');
  assert.deepEqual(board.data.listings.map(({ title }) => title).sort(), titles.sort());
  assert.ok(board.data.listings.every(({ mine }) => mine));
});

test('invalid writes are rejected and fictional example posts are identified', async context => {
  const { origin } = await fixture(context);
  const guest = browser(origin);
  const initial = await guest.request('/api/board');
  assert.equal(initial.data.demo, true);
  assert.ok(initial.data.listings.length > 0);
  assert.ok(initial.data.listings.every(listing => listing.demo && !listing.mine));

  const invalidDate = await guest.request('/api/listings', { method: 'POST', body: { ...foundKeys, eventDate: '2026-02-18' } });
  assert.equal(invalidDate.response.status, 422);
  assert.equal(invalidDate.data.fields.eventDate, 'future');
  const wrongOrigin = await guest.request('/api/listings', { method: 'POST', body: foundKeys, headers: { origin: 'https://example.net' } });
  assert.equal(wrongOrigin.data.error, 'invalid_origin');
  const malformed = await guest.request('/api/listings', { method: 'POST', body: '{' });
  assert.equal(malformed.data.error, 'invalid_json');
  const invalidType = await guest.request('/api/listings', { method: 'POST', body: '{}', headers: { 'content-type': 'text/plain' } });
  assert.equal(invalidType.response.status, 415);
  const fakeImage = await guest.request('/api/listings', {
    method: 'POST', body: { ...foundKeys, image: 'data:image/png;base64,dGhpcyBpcyBub3QgYSByZWFsIGltYWdl' },
  });
  assert.equal(fakeImage.data.fields.image, 'invalid');
  assert.equal((await guest.request('/api/board')).data.listings.length, initial.data.listings.length);
});

test('the HTTP server serves the app shell and blocks access to its data file', async context => {
  const { origin } = await fixture(context);
  const landingPage = await fetch(`${origin}/`);
  assert.equal(landingPage.status, 200);
  assert.match(landingPage.headers.get('content-type'), /^text\/html/);
  assert.match(landingPage.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(await landingPage.text(), /<title>/i);
  assert.equal((await fetch(`${origin}/data/board.json`)).status, 404);
});
