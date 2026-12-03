import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_LOCATIONS, seedListings } from '../public/domain/catalog.mjs';
import { coarsenLocation, distanceKm, locationSeparation, nearbyListings } from '../public/domain/geo.mjs';

const viewer = { lat: 45.53, lng: -73.57, accuracyMeters: 30 };

test('geotag coarsening strips extra fields, snaps coordinates and buckets accuracy idempotently', () => {
  const location = coarsenLocation({ lat: 45.5341, lng: -73.56842, accuracyMeters: 1_001, timestamp: 42 });
  assert.deepEqual(location, { lat: 45.53, lng: -73.57, accuracyMeters: 2_000 });
  assert.deepEqual(coarsenLocation(location), location);
  assert.deepEqual(coarsenLocation({ lat: -0.004, lng: -0.004, accuracyMeters: 0 }), { lat: 0, lng: 0, accuracyMeters: 1_000 });
  assert.equal(coarsenLocation({ ...viewer, accuracyMeters: 5_000 }).accuracyMeters, 5_000);
});

test('geotag coarsening rejects missing, non-numeric and out-of-range coordinates and accuracy', () => {
  for (const point of [null, {}, '45.53,-73.57',
    { ...viewer, lat: '45.53' }, { ...viewer, lat: 90.1 }, { ...viewer, lng: -180.1 },
    { ...viewer, lat: NaN }, { ...viewer, accuracyMeters: Infinity },
    { ...viewer, accuracyMeters: -1 }, { ...viewer, accuracyMeters: 5_001 },
  ]) {
    assert.equal(coarsenLocation(point), null);
  }
});

test('Haversine distance handles identity, the date line, long trips and invalid inputs', () => {
  assert.equal(distanceKm(viewer, viewer), 0);
  const acrossDateLine = distanceKm({ lat: 0, lng: 179.99 }, { lat: 0, lng: -179.99 });
  assert.ok(acrossDateLine > 2.22 && acrossDateLine < 2.23);
  const downtownQuébec = { lat: 46.81, lng: -71.21 };
  assert.ok(distanceKm(viewer, downtownQuébec) > 225 && distanceKm(viewer, downtownQuébec) < 240);
  assert.equal(distanceKm(viewer, { lat: Infinity, lng: 1 }), null);
});

test('GPS matching separation includes position and grid uncertainty', () => {
  const centre = { ...viewer, accuracyMeters: 2_574 };
  const result = locationSeparation(viewer, centre);
  assert.equal(result.minimum, 0);
  assert.equal(result.maximum, 5.6);
  assert.equal(locationSeparation(viewer, null), null);
});

test('nearby results include the radius boundary and sort by distance without using city-centre guesses', () => {
  const first = { id: 'first', location: { ...viewer } };
  const tie = { id: 'tie', location: { ...viewer } };
  const boundary = { id: 'boundary', location: { ...viewer, lat: 45.55 } };
  const outside = { id: 'outside', location: { ...viewer, lat: 45.57 } };
  const missing = { id: 'missing', city: 'montreal' };
  const invalid = { id: 'invalid', location: { ...viewer, lng: 181 } };
  const listings = [outside, missing, invalid, boundary, first, tie];
  const radius = distanceKm(viewer, boundary.location);
  assert.deepEqual(nearbyListings(listings, viewer, radius).map(({ listing }) => listing.id), ['first', 'tie', 'boundary']);
  assert.deepEqual(nearbyListings(listings, viewer, radius - 0.001).map(({ listing }) => listing.id), ['first', 'tie']);
  for (const badRadius of [0, -1, Infinity, '5', 51]) assert.deepEqual(nearbyListings(listings, viewer, badRadius), []);
  assert.deepEqual(nearbyListings(listings, { ...viewer, accuracyMeters: 7_000 }, 25), []);
});

test('fictional seed geotags support Montréal and Québec demos while leaving untagged posts intact', () => {
  const listings = seedListings(new Date('2026-12-03'));
  const montreal = nearbyListings(listings, viewer, 5).map(({ listing }) => listing.id);
  assert.ok(montreal.includes('example-keys') && montreal.includes('example-keys-lost'));
  assert.ok(!montreal.includes('example-headphones'));
  assert.deepEqual(nearbyListings(listings, DEMO_LOCATIONS['example-backpack'], 5).map(({ listing }) => listing.id), ['example-backpack']);
  for (const location of Object.values(DEMO_LOCATIONS)) assert.deepEqual(coarsenLocation(location), location);
});
