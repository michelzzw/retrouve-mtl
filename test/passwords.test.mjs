import assert from 'node:assert/strict';
import test from 'node:test';
import { createPasswordHasher, passwordPolicy } from '../server/passwords.mjs';

const pepper = 'a58af470b763f69466ce88ba7afe6fc5109db7190866521ed740bfe0a78feeb0';
const alternativePepper = '8f2d8be6e36f3f34bdaec12bfa0f6292b568424d97769ce44871f2d25719c7cf';
const password = ' roc et rivière 🌊 ';

test('password policy bounds Unicode code points without trimming passwords', () => {
  assert.equal(passwordPolicy(''), 'required');
  assert.equal(passwordPolicy(undefined), 'required');
  assert.equal(passwordPolicy(120015), 'invalid');
  assert.equal(passwordPolicy('\ud800' + 'a'.repeat(15)), 'invalid');
  assert.equal(passwordPolicy('😊'.repeat(14)), 'passwordTooShort');
  assert.equal(passwordPolicy('😊'.repeat(15)), null);
  assert.equal(passwordPolicy('a'.repeat(128)), null);
  assert.equal(passwordPolicy('😊'.repeat(128)), null);
  assert.equal(passwordPolicy('😊'.repeat(129)), 'tooLong');
  assert.equal(passwordPolicy(password), null);
});

test('password digests use independent salts and never store the password', async () => {
  const hasher = createPasswordHasher(pepper);
  const [first, second] = await Promise.all([hasher.hash(password), hasher.hash(password)]);
  assert.deepEqual(Object.keys(first).sort(), ['hash', 'iterations', 'salt', 'version']);
  assert.equal(first.version, 1);
  assert.equal(first.iterations, 100_000);
  assert.match(first.salt, /^[a-f0-9]{32}$/);
  assert.match(first.hash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.ok(!JSON.stringify(first).includes(password));
  assert.equal(await hasher.verify(password, JSON.parse(JSON.stringify(first))), true);
  assert.equal(await hasher.verify(password.trim(), first), false);
});

test('invalid peppers, missing and malformed records, and mismatched peppers fail closed', async () => {
  assert.equal(createPasswordHasher(undefined), undefined);
  assert.equal(createPasswordHasher('a'.repeat(63)), undefined);
  assert.equal(createPasswordHasher('s'.repeat(64)), undefined);
  assert.equal(createPasswordHasher(' ' + pepper), undefined);

  const hasher = createPasswordHasher(pepper);
  const record = await hasher.hash(password);
  const invalid = [
    undefined,
    { ...record, version: 2 },
    { ...record, salt: 'x'.repeat(32) },
    { ...record, iterations: 1 },
    { ...record, hash: record.hash + '00' },
  ];
  assert.deepEqual(await Promise.all(invalid.map(candidate => hasher.verify(password, candidate))), [false, false, false, false, false]);
  assert.equal(await createPasswordHasher(alternativePepper).verify(password, record), false);
  assert.equal(await hasher.verify(null, record), false);
  await assert.rejects(hasher.hash('short'), TypeError);
});
