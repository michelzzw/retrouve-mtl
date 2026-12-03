import { MAX_LOCATION_ACCURACY_METERS } from "./domain/geo.mjs";

const PREFERRED_ACCURACY_METERS = 1_000;
const ATTEMPTS = [
  { highAccuracy: false, timeout: 6_000, deadline: 18_000 },
  { highAccuracy: true, timeout: 10_000, deadline: 12_000 }
];

const browserErrors = { 1: "geoDenied", 2: "geoUnavailable", 3: "geoTimeout" };

class LocationError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function positionFrom(reading) {
  const { latitude: lat, longitude: lng, accuracy: accuracyMeters } = reading?.coords ?? {};
  if (!Number.isFinite(lat) || Math.abs(lat) > 90
    || !Number.isFinite(lng) || Math.abs(lng) > 180
    || !Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
    throw new LocationError("geoUnavailable");
  }
  if (accuracyMeters > MAX_LOCATION_ACCURACY_METERS) throw new LocationError("geoImprecise");
  return { lat, lng, accuracyMeters };
}

function requestPosition(geolocation, attempt, maximumAge, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new LocationError("geoCanceled"));
      return;
    }
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      callback(value);
    };
    const abort = () => finish(reject, new LocationError("geoCanceled"));
    const timer = setTimeout(() => finish(reject, new LocationError("geoTimeout")), attempt.deadline);
    signal?.addEventListener("abort", abort, { once: true });

    try {
      geolocation.getCurrentPosition(
        (reading) => finish(resolve, reading),
        (error) => finish(reject, new LocationError(browserErrors[error?.code] ?? "geoUnavailable")),
        { enableHighAccuracy: attempt.highAccuracy, maximumAge, timeout: attempt.timeout }
      );
    } catch (error) {
      finish(reject, new LocationError(error?.name === "SecurityError" ? "geoDenied" : "geoUnavailable"));
    }
  });
}

export async function readBrowserLocation({
  geolocation = globalThis.navigator?.geolocation,
  secureContext = globalThis.isSecureContext,
  signal,
  fresh = false
} = {}) {
  if (!secureContext) throw new LocationError("geoInsecure");
  if (typeof geolocation?.getCurrentPosition !== "function") throw new LocationError("geoUnsupported");

  let best;
  let failure = new LocationError("geoUnavailable");
  for (const attempt of ATTEMPTS) {
    try {
      const maximumAge = fresh || attempt.highAccuracy ? 0 : 15_000;
      const position = positionFrom(await requestPosition(geolocation, attempt, maximumAge, signal));
      if (signal?.aborted) throw new LocationError("geoCanceled");
      if (position.accuracyMeters <= PREFERRED_ACCURACY_METERS) return position;
      if (!best || position.accuracyMeters < best.accuracyMeters) best = position;
    } catch (error) {
      if (error.code === "geoDenied" || error.code === "geoCanceled") throw error;
      if (failure.code !== "geoImprecise") failure = error;
    }
  }
  if (best) return best;
  throw failure;
}
