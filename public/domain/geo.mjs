export const MAX_LOCATION_ACCURACY_METERS = 5_000;
export const NEARBY_RADII_KM = Object.freeze([2, 5, 10, 25, 50]);

export const DEFAULT_NEARBY_RADIUS_KM = 5;

const EARTH_RADIUS_KM = 6371.0088;
const RADIANS_PER_DEGREE = Math.PI / 180;
const MAX_NEARBY_RADIUS_KM = NEARBY_RADII_KM.at(-1);
const ACCURACY_BUCKET_METERS = 1_000;
// A point can move at most 0.8 km when placed on the 0.01° grid.
const LOCATION_GRID_OFFSET_KM = 0.8;

function validCoordinates(point) {
  return point != null && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90
    && Number.isFinite(point.lng) && Math.abs(point.lng) <= 180;
}

function validLocation(point) {
  return validCoordinates(point) && Number.isFinite(point.accuracyMeters)
    && point.accuracyMeters >= 0 && point.accuracyMeters <= MAX_LOCATION_ACCURACY_METERS;
}

function snapCoordinate(value) {
  return Number(value.toFixed(2)) || 0;
}

export function coarsenLocation(point) {
  if (!validLocation(point)) return null;

  return {
    lat: snapCoordinate(point.lat),
    lng: snapCoordinate(point.lng),
    accuracyMeters: Math.max(1, Math.ceil(point.accuracyMeters / ACCURACY_BUCKET_METERS)) * ACCURACY_BUCKET_METERS,
  };
}

export function distanceKm(origin, point) {
  if (!validCoordinates(origin) || !validCoordinates(point)) return null;

  const latA = origin.lat * RADIANS_PER_DEGREE;
  const latB = point.lat * RADIANS_PER_DEGREE;
  const lngDelta = (point.lng - origin.lng) * RADIANS_PER_DEGREE;
  const h = Math.sin((latB - latA) / 2) ** 2
    + Math.cos(latA) * Math.cos(latB) * Math.sin(lngDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}

export function locationSeparation(first, second) {
  const left = coarsenLocation(first);
  const right = coarsenLocation(second);
  if (!left || !right) return null;

  const distance = distanceKm(left, right);
  const uncertainty = (left.accuracyMeters + right.accuracyMeters) / 1_000 + 2 * LOCATION_GRID_OFFSET_KM;
  return { minimum: Math.max(0, distance - uncertainty), maximum: distance + uncertainty };
}

export function nearbyListings(listings, origin, radiusKm) {
  if (!validLocation(origin) || !Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_NEARBY_RADIUS_KM) {
    return [];
  }

  const results = [];
  for (const listing of listings) {
    const point = coarsenLocation(listing.location);
    if (!point) continue;

    const distance = distanceKm(origin, point);
    if (distance <= radiusKm) results.push({ listing, distanceKm: distance });
  }
  // Preserve the board's order when centers are equally distant.
  return results.sort((left, right) => left.distanceKm - right.distanceKm);
}
