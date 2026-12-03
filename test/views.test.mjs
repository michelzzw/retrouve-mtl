import assert from 'node:assert/strict';
import test from 'node:test';
import { seedListings } from '../public/domain/catalog.mjs';
import { validateListing } from '../public/domain/model.mjs';
import { copy, translate } from '../public/i18n.mjs';
import { createViews } from '../public/views.mjs';

const NOW = new Date('2026-12-03T15:00:00.000Z');
const examples = seedListings(NOW);

function viewState(overrides) {
  return {
    locale: 'fr', route: { page: 'listing', id: 'example-keys' }, listings: examples,
    fieldErrors: {}, boardStatus: 'ready', error: '', busy: false, photoStatus: '', messageDraft: '',
    demo: true, ...overrides,
  };
}

test('English and French copy define the same keys and interpolation fields', () => {
  const keys = Object.keys(copy.en).sort();
  assert.deepEqual(Object.keys(copy.fr).sort(), keys);
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const key of keys) {
    assert.ok(copy.en[key].trim() && copy.fr[key].trim(), key);
    assert.deepEqual(placeholders(copy.en[key]), placeholders(copy.fr[key]), key);
  }
  assert.equal(translate('en', 'itemCountMany', { n: 12 }), '12 listings');
  assert.equal(translate('fr', 'itemCountMany', { n: 12 }), '12 annonces');
});

test('switching interface language preserves post text and escapes markup from the author', () => {
  const listing = {
    ...examples[0],
    title: '家の鍵 "<img src=x onerror=alert(1)>"',
    description: '赤と青 & </p><script>alert(1)</script>',
    area: 'Parc <svg/onload=alert(1)>',
    language: 'ja',
    image: 'javascript:alert(1)',
  };
  const state = viewState({ listings: [listing] });
  const views = createViews(state);
  for (const locale of ['en', 'fr']) {
    state.locale = locale;
    const html = views.render();
    assert.ok(html.includes(translate(locale, 'listingDetails')));
    assert.ok(html.includes('lang="ja" dir="auto">家の鍵 &quot;&lt;img src=x onerror=alert(1)&gt;&quot;'));
    assert.ok(html.includes('赤と青 &amp; &lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('Parc &lt;svg/onload=alert(1)&gt;'));
    assert.ok(!html.includes('<img src=x'));
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('<svg/onload'));
    assert.ok(!html.includes('javascript:alert(1)'));
  }
});

test('possible matches show localized labels explaining each suggestion', () => {
  for (const locale of ['en', 'fr']) {
    const html = createViews(viewState({ locale })).render();
    assert.ok(html.includes('href="#listing/example-keys-lost"'));
    assert.ok(html.includes('Brass keys with a red tag'));
    assert.ok(html.includes(`aria-label="${translate(locale, 'matchReasons')}"`));
    for (const reason of ['reasonCategory', 'reasonGps', 'reasonDate', 'reasonWords']) {
      assert.ok(html.includes(`<span>${translate(locale, reason)}</span>`), reason);
    }
  }
});

test('a valid unfinished draft retains fields and selected options after a language switch', () => {
  const draft = {
    type: 'found', category: 'keys', city: 'montreal', eventDate: '2026-12-02',
    title: '家の鍵 "青い"', area: 'Parc La Fontaine', description: '公園で見つけました。',
    languageChoice: 'other', language: 'ja', image: '',
  };
  assert.deepEqual(validateListing(draft, { now: NOW }).errors, {});

  const state = viewState({ route: { page: 'post' }, draft });
  const views = createViews(state);
  for (const locale of ['fr', 'en']) {
    state.locale = locale;
    const html = views.render();
    assert.ok(html.includes(translate(locale, 'newTitle')));
    assert.match(html, /data-value="found" aria-pressed="true"/);
    assert.match(html, /name="title"[^>]*value="家の鍵 &quot;青い&quot;"/);
    assert.match(html, /name="description"[^>]*>公園で見つけました。<\/textarea>/);
    assert.match(html, /name="area"[^>]*value="Parc La Fontaine"/);
    assert.match(html, /name="eventDate"[^>]*value="2026-12-02"/);
    assert.match(html, /name="language"[^>]*value="ja"/);
    for (const value of ['keys', 'montreal', 'other']) {
      assert.ok(html.includes(`<option value="${value}" selected>`));
    }
    assert.doesNotMatch(html, /aria-invalid="true"/);
  }
  assert.equal(state.draft, draft);
});

const nearbyPoint = { lat: 45.5, lng: -73.56, accuracyMeters: 1000 };

test('nearby board sorts located listings and keeps the viewer coordinates out of the markup', () => {
  const close = { ...examples[0], id: 'test-close', location: nearbyPoint };
  const distant = { ...examples[0], id: 'test-distant', location: { ...nearbyPoint, lat: 45.54 } };
  const outside = { ...examples[0], id: 'test-outside', location: { ...nearbyPoint, lat: 46 } };
  const untagged = { ...examples[0], id: 'test-untagged', location: undefined };
  const state = viewState({
    locale: 'en', route: { page: 'board' }, filters: {}, listings: [distant, untagged, outside, close],
    geo: { nearby: { lat: 45.501234, lng: -73.560432, accuracyMeters: 35 }, radiusKm: 5 },
  });
  const views = createViews(state);
  const html = views.render();
  assert.match(html, /data-action="geo-nearby"[^>]*>.*Refresh my location/);
  assert.match(html, /<option value="5" selected>5 km/);
  assert.match(html, /Only listings with a location are shown/);
  assert.match(html, /test-close[\s\S]+test-distant/);
  assert.match(html, /About \d+ km away/);
  assert.doesNotMatch(html, /test-untagged|test-outside|45\.501234|73\.560432/);
  state.geo.radiusKm = 2;
  assert.doesNotMatch(views.boardResults(), /test-distant/);
  state.listings = [outside];
  assert.match(views.boardResults(), /No listings with a location in this radius/);
  assert.match(views.boardResults(), /data-action="geo-clear"/);
});

test('GPS is optional on the post form and tagged location removal is visible to its owner', () => {
  const listing = { ...examples[0], location: nearbyPoint, mine: true };
  const state = viewState({
    locale: 'en', route: { page: 'post' }, draft: { ...listing, location: undefined },
    geo: { postStatus: 'geoFinding' },
  });
  const views = createViews(state);
  let html = views.render();
  assert.match(html, /Approximate location \(optional\)/);
  assert.match(html, /data-action="geo-post"[^>]*disabled/);
  assert.match(html, /data-action="geo-remove-draft"[^>]*>Cancel location lookup/);
  assert.match(html, /id="post-geo-status"[^>]*role="status"/);
  assert.match(html, /type="submit"[^>]*disabled/);
  state.geo.postStatus = 'geoDenied';
  html = views.render();
  assert.match(html, /id="post-geo-status"[^>]*role="alert"/);
  assert.match(html, /Your browser blocked location access/);
  assert.doesNotMatch(html, /type="submit"[^>]*disabled/);
  state.draft.location = nearbyPoint;
  state.geo.postStatus = 'geoAttached';
  html = views.render();
  assert.match(html, /Approximate location attached/);
  assert.match(html, /data-action="geo-remove-draft"[^>]*>Remove location/);
  assert.doesNotMatch(html, /73\.56/);

  state.route = { page: 'listing', id: listing.id };
  state.listings = [listing];
  assert.match(views.render(), /data-action="geo-remove-listing"/);
  listing.mine = false;
  html = views.render();
  assert.match(html, /Approximate location attached/);
  assert.doesNotMatch(html, /data-action="geo-remove-listing"|73\.56/);
});


test('a signed-in owner can go directly from a new listing to its ranked matches', () => {
  const original = examples.find(({ id }) => id === 'example-keys');
  const own = { ...original, id: 'my-report', demo: false, mine: true, title: 'Mon trousseau' };
  const state = viewState({
    route: { page: 'matches', id: own.id },
    listings: [own, ...examples],
    identity: { account: { email: 'private@example.test' } }
  });
  const html = createViews(state).render();
  assert.match(html, /<h2[^>]*>Mon trousseau<\/h2>/);
  assert.match(html, /href="#listing\/example-keys-lost"/);
  assert.match(html, /Positions approximatives proches/);
  assert.doesNotMatch(html, /private@example\.test/);
});

test('matches explains when visitors need to post or no candidates are compatible yet', () => {
  const state = viewState({ route: { page: 'matches', id: '' }, demo: false, listings: [] });
  assert.match(createViews(state).render(), new RegExp(translate('fr', 'matchesNoListings')));
  state.listings = [{ ...examples[0], mine: true, demo: false }];
  assert.match(createViews(state).render(), new RegExp(translate('fr', 'noMatches')));
});
