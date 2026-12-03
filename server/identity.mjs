import { normalizeContactEmail } from '../public/domain/contact.mjs';

export class ApiError extends Error {
  constructor(status, code, fields) {
    super(code);
    this.status = status;
    this.fields = fields;
  }
}

const HOUR = 3_600_000;
const CODE_AGE = 10 * 60_000;
const CODE_COOLDOWN = 60_000;
const SESSION_AGE = 30 * 24 * HOUR;
const GUEST_SESSION_AGE = 365 * 24 * HOUR;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;
const MODES = new Set(['login', 'verify']);
const LOCALES = new Set(['en', 'fr']);

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function freshSessionId() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

export function activeIdentity(state, sessionId, timestamp) {
  const session = state.sessions?.find(entry => entry.id === sessionId);
  if (session && (session.revoked || session.expiresAt <= timestamp)) return null;
  const account = session?.accountId ? state.accounts?.find(entry => entry.id === session.accountId) : null;
  if (session?.accountId && !account) return null;
  return {
    id: account?.id ?? session?.guestId ?? sessionId,
    account,
    session,
    verifiedEmail: account?.email ?? session?.verifiedEmail ?? null,
    emailNotifications: Boolean(account?.emailNotifications ?? session?.emailNotifications),
    locale: account?.locale ?? session?.locale,
  };
}

export function requireIdentity(state, sessionId, timestamp) {
  const identity = activeIdentity(state, sessionId, timestamp);
  if (!identity) throw new ApiError(401, 'authentication_required');
  return identity;
}

export function checkedContactEmail(value, identity, field = 'contactEmail') {
  if ((value == null || value === '') && identity.verifiedEmail) return identity.verifiedEmail;
  const email = normalizeContactEmail(value);
  if (!email) throw new ApiError(422, 'validation', { [field]: value == null || value === '' ? 'required' : 'invalid' });
  return email;
}

export function notificationTarget(state, actorId, email, locale, timestamp) {
  if (!email) return null;
  const account = state.accounts?.find(entry => entry.id === actorId);
  const guest = state.sessions?.find(entry => !entry.accountId && !entry.revoked && entry.expiresAt > timestamp
    && (entry.guestId ?? entry.id) === actorId && entry.verifiedEmail === email);
  const identity = account ?? guest;
  if ((account?.email ?? guest?.verifiedEmail) !== email || !identity?.emailNotifications) return null;
  return { to: email, locale: identity.locale ?? locale ?? 'fr' };
}

function putSession(state, session) {
  state.sessions ??= [];
  const previous = state.sessions.findIndex(entry => entry.id === session.id);
  if (previous === -1) state.sessions.push(session);
  else state.sessions[previous] = session;
}

function rotateSession(state, current, next, timestamp) {
  // Keep a tombstone for old-format cookies that may identify historical guest posts.
  putSession(state, { id: current, revoked: true, expiresAt: timestamp + GUEST_SESSION_AGE });
  putSession(state, next);
}

function accountView(identity, state, mail, demoAuth) {
  return {
    account: identity.account ? { email: identity.account.email } : null,
    verifiedEmail: identity.verifiedEmail,
    emailNotifications: identity.emailNotifications,
    mailAvailable: Boolean(mail),
    demoAuth: Boolean(demoAuth && state.demo),
  };
}

function codeInputs(body, verify = false) {
  const email = normalizeContactEmail(body.email);
  const { mode, locale = 'fr', adoptGuest = false } = body;
  const code = typeof body.code === 'string' ? body.code.trim().replace(/[\s-]+/g, '').toUpperCase() : '';
  const errors = {};
  if (!email) errors.email = body.email == null || body.email === '' ? 'required' : 'invalid';
  if (!MODES.has(mode)) errors.mode = 'invalid';
  if (!verify && !LOCALES.has(locale)) errors.locale = 'invalid';
  if (verify && !CODE_PATTERN.test(code)) errors.code = code ? 'invalid' : 'required';
  if (verify && typeof adoptGuest !== 'boolean') errors.adoptGuest = 'invalid';
  if (Object.keys(errors).length) throw new ApiError(422, 'validation', errors);
  return { email, mode, locale, code, adoptGuest };
}

function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => CODE_ALPHABET[byte & 31]).join('');
}

async function codeHash(id, code) {
  const bytes = new TextEncoder().encode(id + ':' + code);
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

function equalHashes(first, second) {
  let differences = first.length ^ second.length;
  for (let index = 0; index < first.length; index++) {
    differences |= first.charCodeAt(index) ^ second.charCodeAt(index);
  }
  return differences === 0;
}

function adoption(state, guestId, accountId) {
  for (const listing of state.listings) if (listing.owner === guestId) listing.owner = accountId;
  for (const thread of state.threads) {
    if (thread.sender === guestId) thread.sender = accountId;
    for (const message of thread.messages) if (message.sender === guestId) message.sender = accountId;
  }
}

export function createAccountApi({ store, now, mail, demoAuth }) {
  return async function accountRoute({ pathname, method, snapshot, getBody, context, url }) {
    const timestamp = now().getTime();
    const initial = requireIdentity(snapshot, context.id, timestamp);
    const view = (identity, state) => accountView(identity, state, mail, demoAuth);

    if (method === 'GET' && pathname === '/api/account') return view(initial, snapshot);

    if (method === 'POST' && pathname === '/api/account/code') {
      const { email, mode, locale } = codeInputs(await getBody());
      const demo = Boolean(demoAuth && snapshot.demo && /@example\.test$/i.test(email));
      if (!demo && !mail) throw new ApiError(503, 'mail_unavailable');
      if (mode === 'verify' && initial.account) throw new ApiError(409, 'already_signed_in');

      const id = crypto.randomUUID();
      const code = newCode();
      const hash = await codeHash(id, code);
      await store.update(state => {
        requireIdentity(state, context.id, timestamp);
        const past = state.challenges ?? [];
        const recent = past.filter(entry => entry.createdAt > timestamp - HOUR);
        const addressRequests = recent.filter(entry => entry.email.toLowerCase() === email.toLowerCase());
        const sessionRequests = recent.filter(entry => entry.sessionId === context.id);
        if (recent.length >= 1000 || addressRequests.length >= 5 || sessionRequests.length >= 5
          || [...addressRequests, ...sessionRequests].some(entry => entry.createdAt > timestamp - CODE_COOLDOWN)) {
          throw new ApiError(429, 'rate_limited');
        }
        // Bound the number of expired records deleted in a single atomic write.
        const expired = past.filter(entry => entry.createdAt <= timestamp - HOUR).slice(0, 15).map(entry => entry.id);
        state.challenges = past.filter(entry => !expired.includes(entry.id));
        state.challenges.push({
          id, email, mode, locale, hash, sessionId: context.id,
          createdAt: timestamp, expiresAt: timestamp + CODE_AGE, attempts: 0,
        });
      });
      if (!demo) {
        try {
          await mail({ kind: 'code', to: email, locale, code, mode, idempotencyKey: id, origin: url.origin });
        } catch {
          await store.update(state => {
            const entry = state.challenges.find(candidate => candidate.id === id);
            if (entry) entry.consumed = true;
          });
          throw new ApiError(503, 'delivery_failed');
        }
      }
      return { sent: true, ...(demo ? { demoCode: code } : {}) };
    }

    if (method === 'POST' && pathname === '/api/account/verify') {
      const { email, mode, code, adoptGuest } = codeInputs(await getBody(), true);
      const challenge = snapshot.challenges?.filter(entry => entry.email === email && entry.sessionId === context.id
        && entry.mode === mode && entry.expiresAt > timestamp && !entry.consumed && entry.attempts < 5).at(-1);
      if (!challenge) throw new ApiError(422, 'invalid_code');

      const hash = await codeHash(challenge.id, code);
      const nextId = freshSessionId();
      const accountId = 'account-' + crypto.randomUUID();
      const result = await store.update(state => {
        const current = requireIdentity(state, context.id, timestamp);
        const entry = state.challenges?.find(candidate => candidate.id === challenge.id);
        if (!entry || entry.consumed || entry.attempts >= 5 || entry.expiresAt <= timestamp) return null;
        entry.attempts += 1;
        if (!equalHashes(entry.hash, hash)) return null;

        entry.consumed = true;
        // One successful proof closes any outstanding requests for this device.
        for (const outstanding of state.challenges) {
          if (outstanding.sessionId === context.id) outstanding.consumed = true;
        }
        if (mode === 'verify') {
          if (current.account) throw new ApiError(409, 'already_signed_in');
          putSession(state, {
            id: context.id, guestId: current.id, verifiedEmail: email,
            emailNotifications: current.verifiedEmail === email && current.emailNotifications,
            locale: entry.locale, expiresAt: timestamp + GUEST_SESSION_AGE,
          });
          return { view: view(requireIdentity(state, context.id, timestamp), state) };
        }

        state.accounts ??= [];
        let account = state.accounts.find(candidate => candidate.email === email);
        if (!account) {
          account = {
            id: accountId, email, locale: entry.locale,
            emailNotifications: current.verifiedEmail === email && current.emailNotifications,
          };
          state.accounts.push(account);
        }
        if (adoptGuest && !current.account) adoption(state, current.id, account.id);
        const guest = current.account ? current.session.returnGuest : adoptGuest ? null : {
          id: current.id, email: current.verifiedEmail, notifications: current.emailNotifications, locale: current.locale,
        };
        rotateSession(state, context.id, {
          id: nextId, accountId: account.id, expiresAt: timestamp + SESSION_AGE, returnGuest: guest,
        }, timestamp);
        return { view: view(requireIdentity(state, nextId, timestamp), state), nextId };
      });
      if (!result) throw new ApiError(422, 'invalid_code');
      if (result.nextId) context.setSession(result.nextId);
      return result.view;
    }

    if (method === 'PATCH' && pathname === '/api/account') {
      const { emailNotifications } = await getBody();
      if (typeof emailNotifications !== 'boolean') {
        throw new ApiError(422, 'validation', { emailNotifications: 'invalid' });
      }
      return store.update(state => {
        const identity = requireIdentity(state, context.id, timestamp);
        if (!identity.verifiedEmail) throw new ApiError(401, 'authentication_required');
        if (emailNotifications && !mail) throw new ApiError(503, 'mail_unavailable');
        const record = identity.account ?? identity.session;
        record.emailNotifications = emailNotifications;
        return view(requireIdentity(state, context.id, timestamp), state);
      });
    }

    if (method === 'POST' && pathname === '/api/account/logout') {
      await getBody();
      const nextId = freshSessionId();
      const result = await store.update(state => {
        const current = requireIdentity(state, context.id, timestamp);
        const guest = current.account ? current.session.returnGuest : { id: current.id };
        rotateSession(state, context.id, {
          id: nextId, guestId: guest?.id ?? nextId, verifiedEmail: guest?.email,
          emailNotifications: Boolean(guest?.notifications), locale: guest?.locale, expiresAt: timestamp + GUEST_SESSION_AGE,
        }, timestamp);
        return view(requireIdentity(state, nextId, timestamp), state);
      });
      context.setSession(nextId);
      return result;
    }

    throw new ApiError(404, 'not_found');
  };
}
