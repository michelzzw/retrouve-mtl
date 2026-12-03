import test from "node:test";
import assert from "node:assert/strict";
import { readBrowserLocation } from "../public/geolocation.mjs";

const reading = (accuracy) => ({ coords: { latitude: 45.523123, longitude: -73.574321, accuracy } });

function browser(...results) {
  const calls = [];
  return {
    calls,
    getCurrentPosition(success, failure, options) {
      const result = results[calls.length];
      calls.push(options);
      if (result?.code) failure(result);
      else if (result) success(result);
    }
  };
}

test("nearby uses a short-lived browser reading without sending or storing coordinates", async () => {
  const geolocation = browser(reading(30));
  assert.deepEqual(await readBrowserLocation({ geolocation, secureContext: true }), {
    lat: 45.523123, lng: -73.574321, accuracyMeters: 30
  });
  assert.equal(geolocation.calls.length, 1);
  assert.equal(geolocation.calls[0].maximumAge, 15_000);
});

test("posting requests fresh readings and retries imprecise data in high accuracy mode", async () => {
  const geolocation = browser(reading(8_000), reading(25));
  const result = await readBrowserLocation({ geolocation, secureContext: true, fresh: true });
  assert.equal(result.accuracyMeters, 25);
  assert.deepEqual(geolocation.calls.map(({ maximumAge, enableHighAccuracy }) => [maximumAge, enableHighAccuracy]), [
    [0, false], [0, true]
  ]);
});

test("valid approximate readings survive a timeout while persistent low accuracy is explained", async () => {
  const options = { secureContext: true };
  assert.equal((await readBrowserLocation({ ...options, geolocation: browser(reading(2400), { code: 3 }) })).accuracyMeters, 2400);
  await assert.rejects(readBrowserLocation({ ...options, geolocation: browser(reading(8_000), { code: 3 }) }), { code: "geoImprecise" });
  await assert.rejects(readBrowserLocation({ ...options, geolocation: browser({ code: 2 }, { code: 3 }) }), { code: "geoTimeout" });
});

test("permission denial is reported once and never triggers a second prompt", async () => {
  const geolocation = browser({ code: 1 });
  await assert.rejects(readBrowserLocation({ geolocation, secureContext: true }), { code: "geoDenied" });
  assert.equal(geolocation.calls.length, 1);
});

test("an unsupported or insecure context does not attempt acquisition", async () => {
  const geolocation = browser();
  await assert.rejects(readBrowserLocation({ geolocation, secureContext: false }), { code: "geoInsecure" });
  assert.equal(geolocation.calls.length, 0);
  await assert.rejects(readBrowserLocation({ geolocation: null, secureContext: true }), { code: "geoUnsupported" });
});

test("canceling an in-flight browser request prevents the retry and ignores a late reading", async () => {
  let complete;
  let calls = 0;
  const geolocation = { getCurrentPosition(success) { calls += 1; complete = success; } };
  const controller = new AbortController();
  const pending = readBrowserLocation({ geolocation, secureContext: true, signal: controller.signal });
  controller.abort();
  complete(reading(42));
  await assert.rejects(pending, { code: "geoCanceled" });
  assert.equal(calls, 1);
});
