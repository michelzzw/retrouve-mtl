import assert from 'node:assert/strict';
import test from 'node:test';
import { CATEGORIES, CITIES, seedListings, serviceDate } from '../public/domain/catalog.mjs';
import { filterListings, normalizeText, rankMatches, validateListing } from '../public/domain/model.mjs';

const NOW = new Date('2026-12-03T03:00:00.000Z');
const demo = seedListings(NOW);
const get = (id) => demo.find((listing) => listing.id === id);

test('the fictional board has valid current Québec records and stable unique identifiers', () => {
  assert.equal(serviceDate(NOW), '2026-12-02');
  assert.equal(new Set(demo.map(({ id }) => id)).size, demo.length);
  for (const listing of demo) {
    assert.deepEqual(validateListing(listing, { now: NOW }).errors, {});
    assert.equal(listing.demo, true);
  }
  for (const option of [...CATEGORIES, ...CITIES]) {
    assert.ok(option.label.en.trim() && option.label.fr.trim());
  }
});

test('validation preserves author language and canonicalizes an optional language tag', () => {
  const input = {
    ...get('example-keys-lost'), title: '  家の鍵  ', description: '駅の近くで家の鍵をなくしました。', language: 'ja-jp',
  };
  const { value, errors } = validateListing(input, { now: NOW });
  assert.deepEqual(errors, {});
  assert.equal(value.title, '家の鍵');
  assert.equal(value.description, input.description);
  assert.equal(value.language, 'ja-JP');
  assert.equal(value.id, undefined);
  assert.equal(value.demo, undefined);
  assert.equal(validateListing({ ...input, language: '' }, { now: NOW }).value.language, '');
  assert.equal(validateListing({ ...input, language: 'X-CUSTOM' }, { now: NOW }).value.language, 'x-custom');
});

test('validation rejects blank, too-long and impossible fields', () => {
  const input = {
    title: '   ', description: 'a'.repeat(1601), area: '', type: 'buy', category: 'car', city: 'paris',
    eventDate: '2026-02-30', language: 'not a language tag',
  };
  assert.deepEqual(validateListing(input, { now: NOW }).errors, {
    title: 'required', description: 'tooLong', area: 'required', type: 'invalid', category: 'invalid',
    city: 'invalid', eventDate: 'invalid', language: 'invalid',
  });
  assert.equal(validateListing({ ...input, eventDate: '2026-12-03' }, { now: NOW }).errors.eventDate, 'future');
});

test('listing location is optional and the validator emits only an approximate point', () => {
  const input = get('example-keys-lost');
  const raw = { lat: 45.525391, lng: -73.574127, accuracyMeters: 12, timestamp: 123 };
  assert.deepEqual(validateListing({ ...input, location: raw }, { now: NOW }).value.location, {
    lat: 45.53, lng: -73.57, accuracyMeters: 1_000,
  });
  assert.equal(validateListing({ ...input, location: {} }, { now: NOW }).errors.location, 'invalid');
  assert.equal(validateListing({ ...input, location: null }, { now: NOW }).value.location, undefined);
});

test('French and English candidates meet through item vocabulary, place names and dates', () => {
  for (const [left, right] of [
    ['example-keys', 'example-keys-lost'],
    ['example-wallet', 'example-wallet-found'],
    ['example-headphones', 'example-headphones-lost'],
  ]) {
    const forward = rankMatches(get(left), demo);
    const reverse = rankMatches(get(right), demo);
    assert.equal(forward[0]?.listing.id, right);
    assert.equal(reverse[0]?.listing.id, left);
    assert.deepEqual(forward[0].reasons, ['category', left === 'example-keys' ? 'gps' : 'place', 'date', 'words']);
    assert.ok(forward[0].score >= 85 && forward[0].score <= 100);
    assert.equal(reverse[0].score, forward[0].score);
  }
});

test('same-direction, resolved, unrelated, distant, and implausibly early candidates are excluded', () => {
  const subject = get('example-headphones-lost');
  const candidate = get('example-headphones');
  const decoys = [
    { ...candidate, id: 'same-direction', type: 'lost' },
    { ...candidate, id: 'resolved', status: 'resolved' },
    { ...candidate, id: 'faraway', city: 'gatineau' },
    { ...candidate, id: 'incompatible', title: 'Black phone', description: 'Black smartphone' },
    { ...candidate, id: 'premature', eventDate: '2026-10-22' },
    { ...candidate, id: 'late', eventDate: '2027-03-11' },
  ];
  assert.deepEqual(rankMatches(subject, decoys), []);
  assert.deepEqual(rankMatches({ ...subject, status: 'resolved' }, [candidate]), []);
});

test('nearby municipalities need stronger textual evidence', () => {
  const subject = get('example-keys-lost');
  const candidate = { ...get('example-keys'), city: 'longueuil', area: 'Parc St. Mark', location: null };
  assert.ok(rankMatches(subject, [candidate])[0].reasons.includes('nearby'));
  assert.deepEqual(rankMatches(subject, [{ ...candidate, title: 'Objet trouvé', description: 'Près du parc' }]), []);
});

test('nearby GPS tags bridge unrelated place names, with text fallback when tags are uncertain or absent', () => {
  const subject = get('example-keys-lost');
  const candidate = { ...get('example-keys'), city: 'other', area: 'Parc des voisins' };
  assert.ok(rankMatches(subject, [candidate])[0].reasons.includes('gps'));
  assert.deepEqual(rankMatches(subject, [{ ...candidate, location: null }]), []);

  const fallback = { ...get('example-keys'), location: { ...subject.location, accuracyMeters: 5_000 } };
  const uncertainSubject = { ...subject, location: { ...subject.location, accuracyMeters: 5_000 } };
  assert.ok(rankMatches(uncertainSubject, [fallback])[0].reasons.includes('place'));
  const farAway = { ...fallback, location: { lat: 46.82, lng: -71.23, accuracyMeters: 1_000 } };
  assert.deepEqual(rankMatches(subject, [farAway]), []);
});

test('a post in another language can match shared terms without translation', () => {
  const subject = {
    ...get('example-keys-lost'), title: '玄関の鍵を探しています', description: '赤いストラップがついた玄関の鍵です。', language: 'ja',
  };
  const candidate = {
    ...get('example-keys'), title: '玄関の鍵を拾いました', description: '赤いストラップがついた玄関の鍵を拾いました。', language: 'ja',
  };
  assert.ok(rankMatches(subject, [candidate])[0].reasons.includes('words'));
  assert.equal(normalizeText('éàÇ نُور'), 'eac نُور');
});

test('board search uses bilingual terms, locality, status and typed facets', () => {
  assert.deepEqual(filterListings(demo, { query: 'brass keys', type: 'found', city: 'montreal' }).map(({ id }) => id), ['example-keys']);
  assert.deepEqual(filterListings(demo, { query: 'Québec', category: 'bags' }).map(({ id }) => id), ['example-backpack']);
  assert.deepEqual(filterListings(demo, { query: 'Montreal', category: 'wallet' }).map(({ id }) => id), ['example-wallet', 'example-wallet-found']);
  assert.deepEqual(filterListings([{ ...demo[0], status: 'resolved' }]), []);
  assert.equal(filterListings([{ ...demo[0], status: 'resolved' }], { status: 'resolved' }).length, 1);
});
