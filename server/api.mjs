import { DEMO_LOCATIONS, seedListings } from '../public/domain/catalog.mjs';
import { validateListing } from '../public/domain/model.mjs';

const SESSION_COOKIE = 'retrouve_session';
const SESSION_AGE = 60 * 60 * 24 * 365;
const MAX_REQUEST_BYTES = 512 * 1024;
const MAX_IMAGE_BYTES = 350 * 1024;
const MAX_MESSAGE_LENGTH = 2_000;
const methodsWithBody = ['POST', 'PATCH'];

class ApiError extends Error {
  constructor(status, code, fields) {
    super(code);
    this.status = status;
    this.fields = fields;
  }
}

export function initialState({ demo = true, now = new Date() } = {}) {
  const listings = demo ? seedListings(now).map(listing => ({
    ...listing,
    owner: `demo-${listing.id}`,
    demo: true,
  })) : [];
  return { demo, listings, threads: [] };
}

function listingView({ owner, ...listing }, session) {
  // Older demo databases can use the curated public landmarks without a write.
  if (listing.demo === true && !Object.hasOwn(listing, 'location') && Object.hasOwn(DEMO_LOCATIONS, listing.id)) {
    listing.location = DEMO_LOCATIONS[listing.id];
  }
  return { ...listing, mine: owner === session };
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
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return { id, fresh: true };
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

export function createApi({ store, now = () => new Date(), publicOrigin, secureCookies = false, onError = console.error }) {
  async function route(request, url, session) {
    const { pathname } = url;
    const { method } = request;
    if (method === 'GET' && pathname === '/api/board') {
      const { demo, listings } = await store.read();
      return { demo, listings: listings.map(listing => listingView(listing, session)) };
    }

    if (method === 'GET' && pathname === '/api/threads') {
      const state = await store.read();
      const listings = new Map(state.listings.map(listing => [listing.id, listing]));
      const threads = state.threads.flatMap(thread => {
        const listing = listings.get(thread.listingId);
        return listing && isParticipant(thread, listing, session) ? [threadView(thread, listing, session)] : [];
      });
      return { threads: threads.sort((first, second) => second.updatedAt.localeCompare(first.updatedAt)) };
    }

    if (methodsWithBody.includes(method)) assertSameOrigin(request, url, publicOrigin);

    if (method === 'POST' && pathname === '/api/listings') {
      const body = await jsonBody(request);
      const created = now();
      const { value, errors } = validateListing(body, { now: created });
      if (Object.keys(errors).length) throw new ApiError(422, 'validation', errors);
      const listing = {
        ...value,
        image: checkedImage(body.image),
        id: crypto.randomUUID(),
        createdAt: created.toISOString(),
        status: 'open',
        demo: false,
        owner: session,
      };
      await store.update(state => state.listings.unshift(listing));
      return { listing: listingView(listing, session) };
    }

    const listingUpdate = /^\/api\/listings\/([\w-]+)$/.exec(pathname);
    if (method === 'PATCH' && listingUpdate) {
      const body = await jsonBody(request);
      const updatesStatus = Object.hasOwn(body, 'status');
      const updatesLocation = Object.hasOwn(body, 'location');
      const errors = {};
      if ((updatesStatus || !updatesLocation) && body.status !== 'open' && body.status !== 'resolved') {
        errors.status = 'invalid';
      }
      if (updatesLocation && body.location !== null) errors.location = 'invalid';
      if (Object.keys(errors).length) throw new ApiError(422, 'validation', errors);
      return store.update(state => {
        const listing = findListing(state, listingUpdate[1]);
        if (listing.owner !== session) throw new ApiError(404, 'not_found');
        if (updatesStatus) listing.status = body.status;
        if (updatesLocation) delete listing.location;
        return { listing: listingView(listing, session) };
      });
    }

    const listingThread = /^\/api\/listings\/([\w-]+)\/threads$/.exec(pathname);
    if (method === 'POST' && listingThread) {
      const message = checkedMessage(await jsonBody(request), now().toISOString(), session);
      const id = crypto.randomUUID();
      return store.update(state => {
        const listing = findListing(state, listingThread[1]);
        if (listing.owner === session) throw new ApiError(409, 'own_listing');
        if (listing.status !== 'open') throw new ApiError(409, 'listing_closed');
        if (state.threads.some(thread => thread.listingId === listing.id && thread.sender === session)) {
          throw new ApiError(409, 'thread_exists');
        }
        const thread = { id, listingId: listing.id, sender: session, messages: [message] };
        state.threads.push(thread);
        return { thread: threadView(thread, listing, session) };
      });
    }

    const threadMessage = /^\/api\/threads\/([\w-]+)\/messages$/.exec(pathname);
    if (method === 'POST' && threadMessage) {
      const message = checkedMessage(await jsonBody(request), now().toISOString(), session);
      return store.update(state => {
        const thread = state.threads.find(candidate => candidate.id === threadMessage[1]);
        if (!thread) throw new ApiError(404, 'not_found');
        const listing = findListing(state, thread.listingId);
        if (!isParticipant(thread, listing, session)) throw new ApiError(404, 'not_found');
        thread.messages.push(message);
        return { thread: threadView(thread, listing, session) };
      });
    }

    throw new ApiError(404, 'not_found');
  }

  return async request => {
    const url = new URL(request.url);
    const session = sessionFrom(request);
    const headers = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    if (session.fresh) headers.set('set-cookie', sessionCookie(session.id, secureCookies || url.protocol === 'https:'));
    try {
      const result = await route(request, url, session.id);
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
