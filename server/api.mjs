import { DEMO_LOCATIONS, seedListings } from '../public/domain/catalog.mjs';
import { validateListing } from '../public/domain/model.mjs';
import { normalizeContactEmail } from '../public/domain/contact.mjs';
import { activeIdentity, ApiError, checkedContactEmail, createAccountApi, freshSessionId, notificationTarget, requireIdentity } from './identity.mjs';

const SESSION_COOKIE = 'retrouve_session';
const SESSION_AGE = 60 * 60 * 24 * 365;
const MAX_REQUEST_BYTES = 512 * 1024;
const MAX_IMAGE_BYTES = 350 * 1024;
const MAX_MESSAGE_LENGTH = 2_000;
const methodsWithBody = ['POST', 'PATCH'];

export function initialState({ demo = true, now = new Date() } = {}) {
  const listings = demo ? seedListings(now).map(listing => ({
    ...listing,
    owner: `demo-${listing.id}`,
    demo: true,
  })) : [];
  return { demo, listings, threads: [] };
}

function listingView({ owner, contactEmail, contactLocale, ...listing }, identity) {
  // Older demo databases can use the curated public landmarks without a write.
  if (listing.demo === true && !Object.hasOwn(listing, 'location') && Object.hasOwn(DEMO_LOCATIONS, listing.id)) {
    listing.location = DEMO_LOCATIONS[listing.id];
  }
  const mine = owner === identity;
  return { ...listing, mine, ...(mine ? { hasContact: Boolean(contactEmail) } : {}) };
}

function threadView(thread, listing, session) {
  return {
    id: thread.id,
    listingId: thread.listingId,
    listingTitle: listing.title,
    listingType: listing.type,
    listingStatus: listing.status,
    updatedAt: thread.messages.at(-1).createdAt,
    mine: thread.sender === session,
    messages: thread.messages.map(({ sender, ...message }) => ({
      ...message,
      mine: sender === session,
    })),
  };
}

function findListing(state, id) {
  const listing = state.listings.find(candidate => candidate.id === id);
  if (!listing) throw new ApiError(404, 'not_found');
  return listing;
}

function sessionFrom(request) {
  const cookie = request.headers.get('cookie') ?? '';
  for (const entry of cookie.split(';')) {
    const [name, value] = entry.trim().split('=');
    if (name === SESSION_COOKIE && /^[a-f0-9]{64}$/.test(value ?? '')) {
      return { id: value, fresh: false };
    }
  }
  return { id: freshSessionId(), fresh: true };
}

function sessionCookie(id, secure) {
  return `${SESSION_COOKIE}=${id}; Path=/; Max-Age=${SESSION_AGE}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

async function jsonBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES) {
    throw new ApiError(413, 'body_too_large');
  }
  const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') throw new ApiError(415, 'unsupported_media_type');
  if (!request.body) throw new ApiError(400, 'invalid_json');

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let body = '';
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > MAX_REQUEST_BYTES) throw new ApiError(413, 'body_too_large');
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
    const value = JSON.parse(body);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new ApiError(400, 'invalid_json');
    }
    return value;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'invalid_json');
  } finally {
    reader.releaseLock();
  }
}

const imageChecks = {
  jpeg: value => value.startsWith('\xff\xd8\xff'),
  png: value => value.startsWith('\x89PNG\r\n\x1a\n'),
  webp: value => value.startsWith('RIFF') && value.slice(8, 12) === 'WEBP',
};

function checkedImage(image) {
  if (image == null || image === '') return undefined;
  if (typeof image !== 'string') throw new ApiError(422, 'validation', { image: 'invalid' });
  const divider = image.indexOf(',');
  const header = /^data:image\/(jpeg|png|webp);base64$/.exec(image.slice(0, divider));
  if (!header || divider < 0) throw new ApiError(422, 'validation', { image: 'invalid' });

  const encoded = image.slice(divider + 1);
  const padding = encoded.endsWith('==') ? 2 : Number(encoded.endsWith('='));
  const size = encoded.length * 0.75 - padding;
  if (size > MAX_IMAGE_BYTES) throw new ApiError(422, 'validation', { image: 'tooLarge' });
  if (size < 12 || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new ApiError(422, 'validation', { image: 'invalid' });
  }
  if (!imageChecks[header[1]](atob(encoded.slice(0, 16)))) {
    throw new ApiError(422, 'validation', { image: 'invalid' });
  }
  return image;
}

function checkedMessage(body, timestamp, session) {
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError(422, 'validation', { text: text ? 'tooLong' : 'required' });
  }
  return { id: crypto.randomUUID(), text, createdAt: timestamp, sender: session };
}

function isParticipant(thread, listing, session) {
  return thread.sender === session || listing.owner === session;
}

function assertSameOrigin(request, url, publicOrigin) {
  const origin = request.headers.get('origin');
  if ((origin && origin !== (publicOrigin ?? url.origin)) || request.headers.get('sec-fetch-site') === 'cross-site') {
    throw new ApiError(403, 'invalid_origin');
  }
}

export function createApi({
  store, now = () => new Date(), publicOrigin, secureCookies = false, onError = console.error,
  mail, demoAuth = false, passwordHasher, allowPasswordSignup = false,
}) {
  const accountRoute = createAccountApi({ store, now, mail, demoAuth, passwordHasher, allowPasswordSignup });

  async function sendMessageNotification(target, threadId, messageId, origin) {
    if (!mail || !target) return;
    try {
      await mail({ kind: 'message', ...target, threadId, idempotencyKey: messageId, origin });
    } catch {
      // The message is already stored. A delivery failure leaves the private inbox intact.
    }
  }

  async function route(request, url, context, snapshot) {
    const { pathname } = url;
    const { method } = request;
    const timestamp = now().getTime();
    const principal = state => requireIdentity(state, context.id, timestamp);
    if (methodsWithBody.includes(method)) assertSameOrigin(request, url, publicOrigin);
    if (pathname === '/api/account' || pathname.startsWith('/api/account/')) {
      return accountRoute({ pathname, method, snapshot, getBody: () => jsonBody(request), context, url });
    }
    if (method === 'GET' && pathname === '/api/board') {
      const { demo, listings } = snapshot;
      const { id } = principal(snapshot);
      return { demo, listings: listings.map(listing => listingView(listing, id)) };
    }

    if (method === 'GET' && pathname === '/api/threads') {
      const { id } = principal(snapshot);
      const listings = new Map(snapshot.listings.map(listing => [listing.id, listing]));
      const threads = snapshot.threads.flatMap(thread => {
        const listing = listings.get(thread.listingId);
        return listing && isParticipant(thread, listing, id) ? [threadView(thread, listing, id)] : [];
      });
      return { threads: threads.sort((first, second) => second.updatedAt.localeCompare(first.updatedAt)) };
    }

    if (method === 'POST' && pathname === '/api/listings') {
      const body = await jsonBody(request);
      const created = now();
      const { value, errors } = validateListing(body, { now: created });
      if (Object.keys(errors).length) throw new ApiError(422, 'validation', errors);
      const image = checkedImage(body.image);
      const listingId = crypto.randomUUID();
      return store.update(state => {
        const identity = principal(state);
        const contactEmail = checkedContactEmail(body.contactEmail, identity);
        const listing = {
          ...value,
          image,
          contactEmail,
          contactLocale: body.locale === 'en' ? 'en' : 'fr',
          id: listingId,
          createdAt: created.toISOString(),
          status: 'open',
          demo: false,
          owner: identity.id,
        };
        state.listings.unshift(listing);
        return { listing: listingView(listing, identity.id) };
      });
    }

    const listingUpdate = /^\/api\/listings\/([\w-]+)$/.exec(pathname);
    if (method === 'PATCH' && listingUpdate) {
      const body = await jsonBody(request);
      const updatesStatus = Object.hasOwn(body, 'status');
      const updatesLocation = Object.hasOwn(body, 'location');
      const updatesContact = Object.hasOwn(body, 'contactEmail');
      const contactEmail = updatesContact ? normalizeContactEmail(body.contactEmail) : undefined;
      const errors = {};
      if ((updatesStatus || (!updatesLocation && !updatesContact)) && body.status !== 'open' && body.status !== 'resolved') {
        errors.status = 'invalid';
      }
      if (updatesLocation && body.location !== null) errors.location = 'invalid';
      if (updatesContact && !contactEmail) errors.contactEmail = 'invalid';
      if (Object.keys(errors).length) throw new ApiError(422, 'validation', errors);
      return store.update(state => {
        const identity = principal(state);
        const listing = findListing(state, listingUpdate[1]);
        if (listing.owner !== identity.id) throw new ApiError(404, 'not_found');
        if (updatesStatus) listing.status = body.status;
        if (updatesLocation) delete listing.location;
        if (updatesContact) listing.contactEmail = contactEmail;
        return { listing: listingView(listing, identity.id) };
      });
    }

    const listingThread = /^\/api\/listings\/([\w-]+)\/threads$/.exec(pathname);
    if (method === 'POST' && listingThread) {
      const body = await jsonBody(request);
      const id = crypto.randomUUID();
      const message = checkedMessage(body, now().toISOString(), principal(snapshot).id);
      const { result, target } = await store.update(state => {
        const identity = principal(state);
        const listing = findListing(state, listingThread[1]);
        if (listing.owner === identity.id) throw new ApiError(409, 'own_listing');
        if (listing.status !== 'open') throw new ApiError(409, 'listing_closed');
        if (state.threads.some(thread => thread.listingId === listing.id && thread.sender === identity.id)) {
          throw new ApiError(409, 'thread_exists');
        }
        const contactEmail = checkedContactEmail(body.contactEmail, identity);
        const contactLocale = body.locale === 'en' ? 'en' : 'fr';
        const thread = { id, listingId: listing.id, sender: identity.id, contactEmail, contactLocale, messages: [message] };
        state.threads.push(thread);
        return {
          result: { thread: threadView(thread, listing, identity.id) },
          target: notificationTarget(state, listing.owner, listing.contactEmail, listing.contactLocale, timestamp),
        };
      });
      await sendMessageNotification(target, id, message.id, url.origin);
      return result;
    }

    const threadMessage = /^\/api\/threads\/([\w-]+)\/messages$/.exec(pathname);
    if (method === 'POST' && threadMessage) {
      const message = checkedMessage(await jsonBody(request), now().toISOString(), principal(snapshot).id);
      const { result, target } = await store.update(state => {
        const identity = principal(state);
        const thread = state.threads.find(candidate => candidate.id === threadMessage[1]);
        if (!thread) throw new ApiError(404, 'not_found');
        const listing = findListing(state, thread.listingId);
        if (!isParticipant(thread, listing, identity.id)) throw new ApiError(404, 'not_found');
        thread.messages.push(message);
        let target = null;
        if (thread.sender !== listing.owner) {
          target = identity.id === listing.owner
            ? notificationTarget(state, thread.sender, thread.contactEmail, thread.contactLocale, timestamp)
            : notificationTarget(state, listing.owner, listing.contactEmail, listing.contactLocale, timestamp);
        }
        return { result: { thread: threadView(thread, listing, identity.id) }, target };
      });
      await sendMessageNotification(target, result.thread.id, message.id, url.origin);
      return result;
    }

    throw new ApiError(404, 'not_found');
  }

  return async request => {
    const url = new URL(request.url);
    const headers = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    try {
      const snapshot = await store.read();
      const requested = sessionFrom(request);
      const active = activeIdentity(snapshot, requested.id, now().getTime());
      const context = {
        id: requested.id,
        setSession(id) {
          this.id = id;
          headers.set('set-cookie', sessionCookie(id, secureCookies || url.protocol === 'https:'));
        },
      };
      if (!active) context.setSession(freshSessionId());
      else if (requested.fresh) context.setSession(requested.id);
      const result = await route(request, url, context, snapshot);
      const status = request.method === 'POST' ? 201 : 200;
      return Response.json(result, { status, headers });
    } catch (error) {
      if (error instanceof ApiError) {
        return Response.json({ error: error.message, fields: error.fields }, { status: error.status, headers });
      }
      onError(error);
      return Response.json({ error: 'server_error' }, { status: 500, headers });
    }
  };
}
