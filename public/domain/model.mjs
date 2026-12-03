import { CATEGORIES, CITIES, DAY_MS, serviceDate } from './catalog.mjs';
import { coarsenLocation, distanceKm, locationSeparation } from './geo.mjs';

const CATEGORY_IDS = new Set(CATEGORIES.map(({ id }) => id));
const CITY_BY_ID = new Map(CITIES.map((city) => [city.id, city]));
const LISTING_TYPES = new Set(['lost', 'found']);
const ALL = 'all';

export const LISTING_LIMITS = Object.freeze({ title: 96, description: 1600, area: 96, language: 63 });

function textField(input, field, errors, required) {
  const value = typeof input?.[field] === 'string' ? input[field].trim().normalize('NFC') : '';
  if (required && !value) errors[field] = 'required';
  if (value.length > LISTING_LIMITS[field]) errors[field] = 'tooLong';
  return value;
}

function epochDay(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const ms = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) return NaN;
  return ms / DAY_MS;
}

export function validateListing(input, { now = new Date() } = {}) {
  const errors = {};
  const { type, category, city, eventDate, location } = input ?? {};
  const title = textField(input, 'title', errors, true);
  const description = textField(input, 'description', errors, true);
  const area = textField(input, 'area', errors, true);
  let language = textField(input, 'language', errors, false);

  if (!LISTING_TYPES.has(type)) errors.type = 'invalid';
  if (!CATEGORY_IDS.has(category)) errors.category = 'invalid';
  if (!CITY_BY_ID.has(city)) errors.city = 'invalid';
  if (!eventDate) errors.eventDate = 'required';
  else if (!Number.isFinite(epochDay(eventDate))) errors.eventDate = 'invalid';
  else if (eventDate > serviceDate(now)) errors.eventDate = 'future';

  if (language && !errors.language) {
    try {
      language = /^x(?:-[a-z0-9]{1,8})+$/i.test(language)
        ? language.toLowerCase()
        : Intl.getCanonicalLocales(language)[0];
    } catch {
      errors.language = 'invalid';
    }
  }

  const value = { type, category, city, eventDate, title, description, area, language };
  if (location != null) {
    const approximateLocation = coarsenLocation(location);
    if (approximateLocation) value.location = approximateLocation;
    else errors.location = 'invalid';
  }

  return { value, errors };
}

// Fold accents on Latin letters for French and English while preserving other writing systems.
export function normalizeText(value) {
  return (typeof value === 'string' ? value : '')
    .normalize('NFKD')
    .replace(/\p{Script=Latin}\p{Mark}+/gu, (letters) => letters.replace(/\p{Mark}/gu, ''))
    .normalize('NFC')
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae');
}

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('und', { granularity: 'word' }) : null;

function tokenize(value) {
  const normalized = normalizeText(value);
  if (!segmenter) return normalized.match(/[\p{Letter}\p{Number}]+/gu) ?? [];
  return [...segmenter.segment(normalized.replace(/['’]/g, ' '))]
    .filter(({ isWordLike }) => isWordLike)
    .map(({ segment }) => segment);
}

const ITEM_WORDS = {
  keys: ['key', 'keys', 'cle', 'cles', 'clef', 'clefs', 'trousseau', 'keyring', 'porte cles', 'porte clefs'],
  wallet: ['wallet', 'wallets', 'portefeuille', 'portefeuilles', 'porte monnaie', 'bifold'],
  backpack: ['backpack', 'backpacks', 'rucksack', 'daypack', 'sac a dos'],
  handbag: ['handbag', 'purse', 'sac a main'],
  luggage: ['luggage', 'suitcase', 'valise'],
  headphones: ['headphones', 'headphone', 'headset', 'casque d ecoute', 'casque audio', 'casque'],
  earbuds: ['earbuds', 'earbud', 'ecouteurs', 'oreillettes', 'airpods'],
  phone: ['phone', 'telephone', 'cellulaire', 'cellphone', 'smartphone', 'iphone'],
  laptop: ['laptop', 'ordinateur portable', 'macbook', 'notebook computer'],
  tablet: ['tablet', 'tablette', 'ipad'],
  camera: ['camera', 'appareil photo'],
  jacket: ['jacket', 'coat', 'manteau', 'veste', 'blouson'],
  umbrella: ['umbrella', 'parapluie'],
  glove: ['glove', 'gloves', 'gant', 'gants', 'mitten', 'mittens', 'mitaines'],
  scarf: ['scarf', 'echarpe', 'foulard'],
  hat: ['hat', 'beanie', 'tuque', 'bonnet', 'cap', 'casquette'],
  glasses: ['glasses', 'eyeglasses', 'sunglasses', 'lunettes'],
  document: ['document', 'documents', 'papier', 'papiers'],
  passport: ['passport', 'passeport'],
  transit: ['transit card', 'transit pass', 'carte de transport', 'carte opus', 'opus'],
  licence: ['driver license', 'driver licence', 'driver s license', 'driver s licence', 'permis de conduire'],
  waterbottle: ['water bottle', 'bouteille d eau', 'gourde'],
  jewellery: ['jewellery', 'jewelry', 'bijou', 'bijoux'],
  ring: ['ring', 'anneau', 'bague', 'alliance'],
  bracelet: ['bracelet', 'wristband'],
};

const DESCRIPTIVE_WORDS = {
  red: ['red', 'rouge', 'rouges'],
  blue: ['blue', 'bleu', 'bleue', 'bleus', 'bleues'],
  green: ['green', 'vert', 'verte', 'verts', 'vertes'],
  black: ['black', 'noir', 'noire', 'noirs', 'noires'],
  white: ['white', 'blanc', 'blanche', 'blancs', 'blanches'],
  brown: ['brown', 'brun', 'brune', 'marron'],
  grey: ['grey', 'gray', 'gris', 'grise'],
  orange: ['orange'],
  yellow: ['yellow', 'jaune'],
  pink: ['pink', 'rose'],
  purple: ['purple', 'violet', 'violette', 'violets', 'mauve'],
  navy: ['navy blue', 'navy', 'bleu marine'],
  brass: ['brass', 'laiton'],
  leather: ['leather', 'cuir'],
  wool: ['wool', 'laine'],
  canvas: ['canvas', 'toile'],
  wireless: ['wireless', 'sans fil', 'bluetooth'],
  matte: ['matte', 'mat', 'mate'],
  tag: ['tag', 'ribbon', 'ruban', 'etiquette'],
  fabric: ['fabric', 'tissu'],
  folding: ['folding', 'foldable', 'pliant', 'pliante'],
  scratch: ['scratch', 'scratches', 'rayure', 'egratignure'],
  gold: ['gold', 'golden', 'dore', 'doree'],
  silver: ['silver', 'argent', 'argente', 'argentee'],
  zipper: ['zipper', 'fermeture eclair'],
};

const STOP_WORDS = new Set(`a an are around as at be been by can de describe des do don du en est found from had has have i il in is it j je l la le les lost m me mon near of on or ou par please pour pres que qui s some sur t the them they this to une un with you your y dans tres pas was were tell tellme trouve trouvee trouvees trouves perdu perdue perdus perdues item objet chose set pair paire autour vers peux donner dit dites moi the thing here there left forgot oublie oubliee ramasse ramassee describe description distinct distinctive near nord north sud south west ouest east est`.split(' '));

const PLACE_WORDS = new Set(`a au aux avenue av boulevard boul blvd de des du la le les m metro metropolitain parc park place quartier rue saint st station street village stm`.split(' '));

function aliasIndex(groups) {
  const index = new Map();
  for (const [canonical, aliases] of Object.entries(groups)) {
    for (const alias of aliases) {
      const [first, ...rest] = tokenize(alias);
      if (!index.has(first)) index.set(first, []);
      index.get(first).push({ rest, canonical });
    }
  }
  for (const variants of index.values()) variants.sort((left, right) => right.rest.length - left.rest.length);
  return index;
}

const ALIASES = aliasIndex({ ...ITEM_WORDS, ...DESCRIPTIVE_WORDS });
const ITEM_TERMS = new Set(Object.keys(ITEM_WORDS));

function terms(value) {
  const words = tokenize(value);
  const vocabulary = new Set();
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    const synonym = ALIASES.get(word)?.find(({ rest }) => rest.every((part, offset) => words[index + offset + 1] === part));
    if (synonym) {
      vocabulary.add(synonym.canonical);
      index += synonym.rest.length;
    } else if (!STOP_WORDS.has(word) && (word.length > 1 || /[^\p{Script=Latin}\p{Number}]/u.test(word))) {
      vocabulary.add(word);
    }
  }
  return vocabulary;
}

function areaTerms(value) {
  return new Set(tokenize(value).filter((word) => !PLACE_WORDS.has(word)));
}

function overlap(left, right) {
  return [...left].filter((term) => right.has(term));
}

const METRO_DISTANCE_KM = 22;
const STRONG_GPS_MATCH_KM = 4.5;
const NEAR_GPS_MATCH_KM = 10;

function nearbyCities(left, right) {
  const leftCentre = CITY_BY_ID.get(left)?.centre;
  const rightCentre = CITY_BY_ID.get(right)?.centre;
  if (!leftCentre || !rightCentre) return false;

  const [leftLat, leftLng] = leftCentre;
  const [rightLat, rightLng] = rightCentre;
  return distanceKm({ lat: leftLat, lng: leftLng }, { lat: rightLat, lng: rightLng }) <= METRO_DISTANCE_KM;
}

function textPlaceEvidence(subject, candidate) {
  const subjectArea = areaTerms(subject.area);
  const candidateArea = areaTerms(candidate.area);
  const shared = overlap(subjectArea, candidateArea).length;
  const union = subjectArea.size + candidateArea.size - shared;
  const sameArea = shared > 0 && shared / union >= 0.5;
  if (subject.city === candidate.city && sameArea) return { score: 29, reason: 'place' };
  if (subject.city === candidate.city && subject.city !== 'other') return { score: 15, reason: 'place' };
  if (nearbyCities(subject.city, candidate.city)) return { score: 7, reason: 'nearby' };
  return null;
}

function placeEvidence(subject, candidate) {
  const separation = locationSeparation(subject.location, candidate.location);
  if (separation?.minimum > METRO_DISTANCE_KM) return null;

  const text = textPlaceEvidence(subject, candidate);
  if (!separation) return text;
  if (separation.maximum <= STRONG_GPS_MATCH_KM) return { score: 29, reason: 'gps' };
  if (separation.maximum <= NEAR_GPS_MATCH_KM && (text?.score ?? 0) < 18) return { score: 18, reason: 'gps' };
  return text;
}

const MAX_DAYS_AFTER_LOSS = 45;

function dateEvidence(subject, candidate) {
  const lost = subject.type === 'lost' ? subject : candidate;
  const found = subject.type === 'found' ? subject : candidate;
  const offset = epochDay(found.eventDate) - epochDay(lost.eventDate);
  if (!Number.isFinite(offset) || offset < -1 || offset > MAX_DAYS_AFTER_LOSS) return null;
  const distance = Math.abs(offset);
  if (distance <= 1) return 22;
  if (distance <= 3) return 20;
  if (distance <= 7) return 16;
  if (distance <= 14) return 11;
  if (distance <= 30) return 6;
  return 3;
}

function listingTerms(listing) {
  const title = terms(listing.title);
  return { title, all: new Set([...title, ...terms(listing.description)]) };
}

function textEvidence(subject, candidate) {
  const shared = overlap(subject.all, candidate.all);
  const subjectItems = new Set([...subject.title].filter((word) => ITEM_TERMS.has(word)));
  const candidateItems = new Set([...candidate.title].filter((word) => ITEM_TERMS.has(word)));
  const conflictingItems = subjectItems.size && candidateItems.size && !overlap(subjectItems, candidateItems).length;
  if (conflictingItems) return null;

  const score = shared.reduce((total, word) => {
    if (ITEM_TERMS.has(word)) return total + 13;
    if (subject.title.has(word) && candidate.title.has(word)) return total + 9;
    if (subject.title.has(word) || candidate.title.has(word)) return total + 5;
    return total + 3;
  }, 0);
  return Math.min(34, score);
}

const SCORE_THRESHOLD = 66;
const MAX_SCORE = 26 + 29 + 22 + 34;

export function rankMatches(subject, listings) {
  if (!subject || (subject.status && subject.status !== 'open') || !LISTING_TYPES.has(subject.type)) return [];

  const subjectTerms = listingTerms(subject);
  const matches = [];
  for (const listing of listings) {
    if (listing.id === subject.id || listing.status !== 'open' || !LISTING_TYPES.has(listing.type) || listing.type === subject.type) continue;
    const sameCategory = listing.category === subject.category;
    if (!sameCategory && listing.category !== 'other' && subject.category !== 'other') continue;

    const place = placeEvidence(subject, listing);
    const date = dateEvidence(subject, listing);
    if (!place || date === null) continue;
    const words = textEvidence(subjectTerms, listingTerms(listing));
    if (words === null || (words < 13 && (place.score < 29 || !sameCategory))) continue;

    const category = sameCategory && subject.category !== 'other' ? 26 : 10;
    const score = category + place.score + date + words;
    if (score < SCORE_THRESHOLD) continue;
    const reasons = [place.reason];
    if (sameCategory) reasons.unshift('category');
    if (date >= 11) reasons.push('date');
    if (words >= 8) reasons.push('words');
    matches.push({ listing, score: Math.round(score / MAX_SCORE * 100), reasons });
  }

  return matches.sort((left, right) => right.score - left.score
    || right.listing.eventDate.localeCompare(left.listing.eventDate)
    || left.listing.id.localeCompare(right.listing.id));
}

export function filterListings(listings, { query = '', type = ALL, category = ALL, city = ALL, status = 'open' } = {}) {
  const queryTerms = [...terms(query)];
  const queryText = normalizeText(query).trim();
  return listings.filter((listing) => {
    if (type && type !== ALL && type !== listing.type) return false;
    if (category && category !== ALL && category !== listing.category) return false;
    if (city && city !== ALL && city !== listing.city) return false;
    if (status && status !== ALL && status !== listing.status) return false;
    if (!queryText) return true;

    const cityLabels = CITY_BY_ID.get(listing.city)?.label ?? {};
    const searchable = [listing.title, listing.description, listing.area, ...Object.values(cityLabels)].join(' ');
    if (normalizeText(searchable).includes(queryText)) return true;
    if (queryTerms.length === 0) return false;
    const searchableTerms = terms(searchable);
    return queryTerms.every((term) => [...searchableTerms].some((candidate) => candidate === term || candidate.startsWith(term)));
  });
}
