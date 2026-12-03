export const LOCALES = Object.freeze({ en: 'en-CA', fr: 'fr-CA' });

export const CATEGORIES = Object.freeze([
  { id: 'keys', label: { en: 'Keys', fr: 'Clés' } },
  { id: 'wallet', label: { en: 'Wallets', fr: 'Portefeuilles' } },
  { id: 'electronics', label: { en: 'Electronics', fr: 'Électronique' } },
  { id: 'bags', label: { en: 'Bags', fr: 'Sacs' } },
  { id: 'clothing', label: { en: 'Clothing', fr: 'Vêtements' } },
  { id: 'documents', label: { en: 'Cards and documents', fr: 'Cartes et documents' } },
  { id: 'other', label: { en: 'Other', fr: 'Autre' } },
]);

export const CITIES = Object.freeze([
  { id: 'montreal', label: { en: 'Montréal', fr: 'Montréal' }, centre: [45.5019, -73.5674] },
  { id: 'laval', label: { en: 'Laval', fr: 'Laval' }, centre: [45.5779, -73.7489] },
  { id: 'longueuil', label: { en: 'Longueuil', fr: 'Longueuil' }, centre: [45.5312, -73.5181] },
  { id: 'brossard', label: { en: 'Brossard', fr: 'Brossard' }, centre: [45.4501, -73.4628] },
  { id: 'quebec', label: { en: 'Québec City', fr: 'Québec' }, centre: [46.8139, -71.208] },
  { id: 'gatineau', label: { en: 'Gatineau', fr: 'Gatineau' }, centre: [45.4765, -75.7013] },
  { id: 'sherbrooke', label: { en: 'Sherbrooke', fr: 'Sherbrooke' }, centre: [45.4042, -71.8929] },
  { id: 'trois-rivieres', label: { en: 'Trois-Rivières', fr: 'Trois-Rivières' }, centre: [46.343, -72.543] },
  { id: 'other', label: { en: 'Elsewhere in Québec', fr: 'Ailleurs au Québec' } },
]);

export const SERVICE_TIME_ZONE = 'America/Toronto';
export const DAY_MS = 24 * 60 * 60 * 1000;

const localDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SERVICE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function serviceDate(now = new Date()) {
  const parts = Object.fromEntries(localDateFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function daysAgo(date, days) {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) - days * DAY_MS).toISOString().slice(0, 10);
}

// Fictional geotags centered on public areas, stored at the published grid precision.
export const DEMO_LOCATIONS = Object.freeze({
  'example-keys': Object.freeze({ lat: 45.53, lng: -73.57, accuracyMeters: 1_000 }),
  'example-wallet': Object.freeze({ lat: 45.49, lng: -73.59, accuracyMeters: 1_000 }),
  'example-backpack': Object.freeze({ lat: 46.82, lng: -71.23, accuracyMeters: 1_000 }),
  'example-transit-card': Object.freeze({ lat: 45.56, lng: -73.72, accuracyMeters: 1_000 }),
  'example-keys-lost': Object.freeze({ lat: 45.53, lng: -73.57, accuracyMeters: 1_000 }),
  'example-gloves': Object.freeze({ lat: 45.55, lng: -73.48, accuracyMeters: 1_000 }),
});

const DEMO = [
  {
    id: 'example-keys', type: 'found', category: 'keys', city: 'montreal', area: 'Parc La Fontaine',
    title: 'Trousseau avec ruban rouge', language: 'fr', image: 'assets/keys.webp',
    description: 'J’ai ramassé des clés en laiton avec un ruban rouge près des bancs du parc La Fontaine. Dites-moi combien de clés il y avait.', age: 0,
  },
  {
    id: 'example-wallet', type: 'lost', category: 'wallet', city: 'montreal', area: 'Métro Atwater',
    title: 'Brown leather wallet', language: 'en', image: 'assets/wallet.webp',
    description: 'I lost a brown leather folding wallet around Atwater metro. It has a distinctive mark inside that I can describe.', age: 1,
  },
  {
    id: 'example-headphones', type: 'found', category: 'electronics', city: 'montreal', area: 'Mile End',
    title: 'Black wireless headphones', language: 'en', image: 'assets/headphones.webp',
    description: 'Matte black wireless headphones left on a bench in the Mile End. Please describe the brand and a scratch on the case.', age: 1,
  },
  {
    id: 'example-backpack', type: 'lost', category: 'bags', city: 'quebec', area: 'Saint-Roch',
    title: 'Sac à dos vert forêt', language: 'fr', image: 'assets/backpack.webp',
    description: 'Sac à dos en toile vert foncé perdu dans Saint-Roch. Il contient un carnet dont je peux donner la description.', age: 2,
  },
  {
    id: 'example-jacket', type: 'found', category: 'clothing', city: 'montreal', area: 'Marché Jean-Talon',
    title: 'Manteau bleu marine', language: 'fr', image: 'assets/jacket.webp',
    description: 'Manteau de laine bleu marine trouvé au marché Jean-Talon. Précisez la taille et ce qu’il y avait dans la poche.', age: 2,
  },
  {
    id: 'example-transit-card', type: 'found', category: 'documents', city: 'laval', area: 'Métro Montmorency',
    title: 'Transit card near Montmorency', language: 'en', image: 'assets/transit-card.webp',
    description: 'I found a transit pass near the ticket machines at Montmorency. Please describe the sleeve to identify it.', age: 3,
  },
  {
    id: 'example-keys-lost', type: 'lost', category: 'keys', city: 'montreal', area: 'La Fontaine Park',
    title: 'Brass keys with a red tag', language: 'en',
    description: 'I dropped a set of brass keys with a red fabric tag by the benches at La Fontaine Park.', age: 2,
  },
  {
    id: 'example-wallet-found', type: 'found', category: 'wallet', city: 'montreal', area: 'Station Atwater',
    title: 'Portefeuille brun en cuir', language: 'fr',
    description: 'Ce portefeuille brun en cuir est pliant. Je l’ai trouvé vers la sortie de la station Atwater.', age: 1,
  },
  {
    id: 'example-headphones-lost', type: 'lost', category: 'electronics', city: 'montreal', area: 'Mile-End',
    title: 'Casque sans fil noir mat', language: 'fr',
    description: 'J’ai oublié mon casque d’écoute sans fil noir mat sur un banc dans le Mile-End.', age: 2,
  },
  {
    id: 'example-gloves', type: 'found', category: 'clothing', city: 'longueuil', area: 'Parc Michel-Chartrand',
    title: 'Paire de gants violets', language: 'fr',
    description: 'J’ai trouvé une paire de gants violets au parc Michel-Chartrand, près du pavillon.', age: 4,
  },
];

export function seedListings(now = new Date()) {
  const today = serviceDate(now);
  return DEMO.map(({ age, ...listing }, index) => ({
    ...listing,
    ...(Object.hasOwn(DEMO_LOCATIONS, listing.id) ? { location: DEMO_LOCATIONS[listing.id] } : {}),
    eventDate: daysAgo(today, age),
    createdAt: new Date(now.getTime() - (index + 1) * 60 * 60 * 1000).toISOString(),
    status: 'open',
    demo: true,
  }));
}
