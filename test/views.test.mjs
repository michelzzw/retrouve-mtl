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
    for (const reason of ['reasonCategory', 'reasonPlace', 'reasonDate', 'reasonWords']) {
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
