import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createAppServer } from '../server/index.mjs';
import { createPasswordHasher } from '../server/passwords.mjs';

const now = () => new Date('2026-02-17T15:00:00.000Z');
const foundKeys = {
  type: 'found',
  contactEmail: 'finder@example.test',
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
      cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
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
    const server = await createAppServer({ ...options, dataFile, now: options.now ?? now, onError: error => assert.fail(error.stack) });
    servers.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { origin: `http://127.0.0.1:${server.address().port}`, server };
  }

  return { ...await start(), dataFile, start };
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
  const claim = await claimant.request(threadPath, { method: 'POST', body: { text: 'Il y a trois clés et une étiquette gravée.', contactEmail: 'claimant@example.test' } });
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
  assert.equal(landingPage.headers.get('permissions-policy'), 'geolocation=(self)');
  assert.match(await landingPage.text(), /<title>/i);
  assert.equal((await fetch(`${origin}/data/board.json`)).status, 404);
});

test('the API stores coarse locations only and lets only the owner remove them', async context => {
  const { origin, dataFile } = await fixture(context, { demo: false });
  const finder = browser(origin);
  const outsider = browser(origin);
  const location = { lat: 45.52536, lng: -73.56984, accuracyMeters: 38.9, altitude: 71 };
  const expectedLocation = { lat: 45.53, lng: -73.57, accuracyMeters: 1000 };

  const legacy = await finder.request('/api/listings', { method: 'POST', body: foundKeys });
  assert.equal(legacy.response.status, 201);
  assert.ok(!Object.hasOwn(legacy.data.listing, 'location'));
  const malformed = await finder.request('/api/listings', {
    method: 'POST',
    body: { ...foundKeys, location: { ...location, lat: '45.52536' } },
  });
  assert.equal(malformed.response.status, 422);
  assert.equal(malformed.data.fields.location, 'invalid');

  const created = await finder.request('/api/listings', { method: 'POST', body: { ...foundKeys, location } });
  assert.equal(created.response.status, 201);
  assert.deepEqual(created.data.listing.location, expectedLocation);
  const endpoint = `/api/listings/${created.data.listing.id}`;
  const selectCreated = ({ data }) => data.listings.find(({ id }) => id === created.data.listing.id);
  const publicListing = selectCreated(await outsider.request('/api/board'));
  assert.deepEqual(publicListing.location, expectedLocation);
  assert.equal(publicListing.mine, false);
  assert.ok(!Object.hasOwn(publicListing, 'owner'));

  const stored = JSON.parse(await readFile(dataFile, 'utf8'));
  assert.deepEqual(stored.listings[0].location, expectedLocation);
  const forbidden = await outsider.request(endpoint, { method: 'PATCH', body: { location: null } });
  assert.equal(forbidden.response.status, 404);
  const overwrite = await finder.request(endpoint, { method: 'PATCH', body: { location } });
  assert.equal(overwrite.response.status, 422);
  assert.equal(overwrite.data.fields.location, 'invalid');
  assert.deepEqual(selectCreated(await outsider.request('/api/board')).location, expectedLocation);

  const removal = await finder.request(endpoint, { method: 'PATCH', body: { location: null } });
  assert.equal(removal.response.status, 200);
  assert.equal(removal.data.listing.status, 'open');
  assert.ok(!Object.hasOwn(removal.data.listing, 'location'));
  assert.ok(!Object.hasOwn(selectCreated(await outsider.request('/api/board')), 'location'));
  const afterRemoval = JSON.parse(await readFile(dataFile, 'utf8'));
  assert.ok(!Object.hasOwn(afterRemoval.listings[0], 'location'));
});

test('the board projects a curated location for older sample listings', async context => {
  const { origin, dataFile, start } = await fixture(context);
  const seeded = (await browser(origin).request('/api/board')).data.listings.find(({ location }) => location);
  assert.ok(seeded?.demo);
  const state = JSON.parse(await readFile(dataFile, 'utf8'));
  const previous = state.listings.find(({ id }) => id === seeded.id);
  delete previous.location;
  state.listings.push({ ...previous, id: 'old-real-post', demo: false });
  await writeFile(dataFile, JSON.stringify(state), 'utf8');

  const restarted = await start();
  const board = (await browser(restarted.origin).request('/api/board')).data.listings;
  assert.deepEqual(board.find(({ id }) => id === seeded.id).location, seeded.location);
  assert.ok(!Object.hasOwn(board.find(({ id }) => id === 'old-real-post'), 'location'));
});


test('guests must supply a private email to post or initiate a conversation', async context => {
  const { origin } = await fixture(context, { demo: false });
  const owner = browser(origin);
  const claimant = browser(origin);
  const { contactEmail, ...withoutEmail } = foundKeys;
  const missing = await owner.request('/api/listings', { method: 'POST', body: withoutEmail });
  assert.deepEqual(missing.data.fields, { contactEmail: 'required' });
  const invalid = await owner.request('/api/listings', { method: 'POST', body: { ...withoutEmail, contactEmail: 'someone' } });
  assert.deepEqual(invalid.data.fields, { contactEmail: 'invalid' });
  const post = await owner.request('/api/listings', { method: 'POST', body: foundKeys });
  assert.equal(post.data.listing.hasContact, true);
  assert.equal(post.data.listing.contactEmail, undefined);
  const outsiderView = await claimant.request('/api/board');
  assert.doesNotMatch(JSON.stringify(outsiderView.data), /@example\.test|hasContact/);
  const path = '/api/listings/' + post.data.listing.id + '/threads';
  assert.deepEqual((await claimant.request(path, { method: 'POST', body: { text: 'A possible match' } })).data.fields, { contactEmail: 'required' });
  const conversation = await claimant.request(path, { method: 'POST', body: { text: 'A possible match', contactEmail: 'second@example.test' } });
  assert.equal(conversation.response.status, 201);
  assert.doesNotMatch(JSON.stringify(conversation.data), /@example\.test/);
  assert.doesNotMatch(JSON.stringify((await owner.request('/api/threads')).data), /@example\.test/);
});

test('passwordless demo login adopts guest activity, rotates the cookie, and restores data on another device', async context => {
  let clock = now().getTime();
  const { origin, dataFile } = await fixture(context, { demo: true, now: () => new Date(clock) });
  const current = browser(origin);
  const other = browser(origin);
  const email = foundKeys.contactEmail;
  const login = { email, mode: 'login' };
  const listing = (await current.request('/api/listings', { method: 'POST', body: foundKeys })).data.listing;
  const oldCookie = current.cookie;
  await other.request('/api/account');

  const sent = await current.request('/api/account/code', { method: 'POST', body: login });
  const code = sent.data.demoCode;
  assert.match(code, /^[A-Z2-9]{8}$/);
  assert.doesNotMatch(await readFile(dataFile, 'utf8'), new RegExp('"code":"' + code + '"'));
  const wrongDevice = await other.request('/api/account/verify', { method: 'POST', body: { ...login, code, adoptGuest: true } });
  assert.equal(wrongDevice.data.error, 'invalid_code');
  const successful = await current.request('/api/account/verify', { method: 'POST', body: { ...login, code, adoptGuest: true } });
  assert.equal(successful.data.account.email, email);
  assert.notEqual(current.cookie, oldCookie);
  assert.equal((await current.request('/api/account/verify', { method: 'POST', body: { ...login, code } })).data.error, 'invalid_code');
  assert.equal((await browser(origin, oldCookie).request('/api/board')).data.listings.find(item => item.id === listing.id).mine, false);

  clock += 61_000;
  const next = await other.request('/api/account/code', { method: 'POST', body: login });
  await other.request('/api/account/verify', { method: 'POST', body: { ...login, code: next.data.demoCode } });
  assert.equal((await other.request('/api/board')).data.listings.find(item => item.id === listing.id).mine, true);
  await other.request('/api/account/logout', { method: 'POST', body: {} });
  assert.equal((await other.request('/api/account')).data.account, null);
  assert.equal((await other.request('/api/board')).data.listings.find(item => item.id === listing.id).mine, false);
});

test('mail dispatch requires a verified opted-in recipient and sends no private message text', async context => {
  const deliveries = [];
  let failed = false;
  const mail = async envelope => {
    if (failed && envelope.kind === 'message') throw new Error('Simulated delivery failure');
    deliveries.push(envelope);
  };
  const { origin } = await fixture(context, { demo: false, mail });
  const owner = browser(origin);
  const partner = browser(origin);
  const email = foundKeys.contactEmail;
  const verify = { email, mode: 'verify' };
  await owner.request('/api/account');
  const optInEarly = await owner.request('/api/account', { method: 'PATCH', body: { emailNotifications: true } });
  assert.equal(optInEarly.data.error, 'authentication_required');

  const request = await owner.request('/api/account/code', { method: 'POST', body: verify });
  assert.deepEqual(request.data, { sent: true });
  assert.equal(deliveries[0].kind, 'code');
  const guest = await owner.request('/api/account/verify', { method: 'POST', body: { ...verify, code: deliveries[0].code } });
  assert.equal(guest.data.account, null);
  assert.equal(guest.data.verifiedEmail, email);
  assert.equal((await owner.request('/api/account', { method: 'PATCH', body: { emailNotifications: true } })).data.emailNotifications, true);

  const posting = (await owner.request('/api/listings', { method: 'POST', body: foundKeys })).data.listing;
  const path = '/api/listings/' + posting.id + '/threads';
  const claim = await partner.request(path, { method: 'POST', body: { text: 'Secret identification detail', contactEmail: 'test-claim@example.test' } });
  assert.equal(claim.response.status, 201);
  assert.equal(deliveries.length, 2);
  const [, notification] = deliveries;
  assert.equal(notification.kind, 'message');
  assert.equal(notification.to, email);
  assert.equal(notification.threadId, claim.data.thread.id);
  assert.doesNotMatch(JSON.stringify(notification), /Secret identification|test-claim@example\.test/);

  const responsePath = '/api/threads/' + claim.data.thread.id + '/messages';
  await owner.request(responsePath, { method: 'POST', body: { text: 'Reply to unverified partner' } });
  assert.equal(deliveries.length, 2);
  failed = true;
  const reply = await partner.request(responsePath, { method: 'POST', body: { text: 'Reply survives failed notification' } });
  assert.equal(reply.response.status, 201);
  assert.match(JSON.stringify((await owner.request('/api/threads')).data), /Reply survives failed notification/);
});

test('password registration accepts a standard email without mail, keeps it private, and restores account state on a new device', async context => {
  const passwordHasher = createPasswordHasher('12'.repeat(32));
  const { origin, dataFile } = await fixture(context, { demo: false, passwordHasher, allowPasswordSignup: true });
  const first = browser(origin);
  const second = browser(origin);
  const email = 'registration-only@example.net';
  const password = 'a long test-only passphrase';
  const credentials = { email, password, locale: 'en' };
  const publicPage = (await first.request('/api/account')).data;
  assert.equal(publicPage.passwordSignup, true);
  assert.equal(publicPage.mailAvailable, false);
  const oldCookie = first.cookie;
  const short = await first.request('/api/account/register', { method: 'POST', body: { ...credentials, password: 'short' } });
  assert.equal(short.data.fields.password, 'passwordTooShort');
  const signed = await first.request('/api/account/register', { method: 'POST', body: credentials });
  assert.equal(signed.response.status, 201);
  assert.deepEqual(signed.data.account, { email, emailVerified: false });
  assert.equal(signed.data.verifiedEmail, null);
  assert.notEqual(first.cookie, oldCookie);
  assert.equal((await first.request('/api/account', { method: 'PATCH', body: { emailNotifications: true } })).data.error, 'authentication_required');

  const { contactEmail, ...body } = foundKeys;
  const saved = (await first.request('/api/listings', { method: 'POST', body })).data.listing;
  assert.equal(saved.mine, true);
  assert.equal(saved.hasContact, true);

  const duplicate = await second.request('/api/account/register', { method: 'POST', body: { ...credentials, email: email.toUpperCase() } });
  assert.equal(duplicate.data.error, 'email_unavailable');
  const wrong = await second.request('/api/account/login-password', { method: 'POST', body: { ...credentials, password: 'an incorrect test passphrase' } });
  assert.equal(wrong.data.error, 'invalid_credentials');
  const other = await second.request('/api/account/login-password', { method: 'POST', body: { ...credentials, email: email.toUpperCase() } });
  assert.equal(other.data.account.email, email);
  const board = (await second.request('/api/board')).data.listings;
  assert.ok(board.find(item => item.id === saved.id).mine);
  assert.doesNotMatch(JSON.stringify(board), /registration-only@example\.net/);

  const raw = await readFile(dataFile, 'utf8');
  assert.ok(!raw.includes(password));
  assert.match(JSON.parse(raw).accounts[0].password.hash, /^[a-f0-9]{64}$/);
});

test('email codes cannot enter a password account until its signed-in owner verifies the mailbox', async context => {
  const deliveries = [];
  let clock = now().getTime();
  const { origin } = await fixture(context, {
    demo: false, now: () => new Date(clock), allowPasswordSignup: true,
    passwordHasher: createPasswordHasher('56'.repeat(32)), mail: async envelope => { deliveries.push(envelope); },
  });
  const owner = browser(origin);
  const other = browser(origin);
  const credentials = { email: 'owner-verification@example.net', password: 'a different long test password' };
  await owner.request('/api/account/register', { method: 'POST', body: credentials });
  const byCode = { email: credentials.email, mode: 'login' };
  await other.request('/api/account/code', { method: 'POST', body: byCode });
  const rejected = await other.request('/api/account/verify', {
    method: 'POST', body: { ...byCode, code: deliveries.at(-1).code },
  });
  assert.equal(rejected.data.error, 'password_required');
  assert.equal((await other.request('/api/account')).data.account, null);

  clock += 61_000;
  const verify = { email: credentials.email, mode: 'verify' };
  await owner.request('/api/account/code', { method: 'POST', body: verify });
  const confirmed = await owner.request('/api/account/verify', { method: 'POST', body: { ...verify, code: deliveries.at(-1).code } });
  assert.equal(confirmed.data.account.emailVerified, true);
  assert.equal(confirmed.data.verifiedEmail, credentials.email);
});
