const MIN_PASSWORD_LENGTH = 15;
const MAX_PASSWORD_LENGTH = 128;
const SALT_LENGTH = 16;
const HASH_LENGTH = 32;
const VERSION = 1;
const ITERATIONS = 100_000;
const HEX_16_BYTES = /^[0-9a-f]{32}$/i;
const HEX_32_BYTES = /^[0-9a-f]{64}$/i;
const DUMMY_SALT = 'a40f91d6bdbf2472d95b5170ea5de95e';
const DUMMY_HASH = '44295c6a2ecb7f09d0042e870017e89b97641d644e94bd78976d0c883b001843';
const encoder = new TextEncoder();

export function passwordPolicy(value) {
  if (value == null || value === '') return 'required';
  if (typeof value !== 'string') return 'invalid';
  if (value.length > MAX_PASSWORD_LENGTH * 2) return 'tooLong';
  if (/\p{Surrogate}/u.test(value)) return 'invalid';

  const length = Array.from(value).length;
  if (length > MAX_PASSWORD_LENGTH) return 'tooLong';
  if (length < MIN_PASSWORD_LENGTH) return 'passwordTooShort';
  return null;
}

function fromHex(value) {
  return Uint8Array.from(value.match(/../g), pair => Number.parseInt(pair, 16));
}

function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function validRecord(record) {
  return record != null && record.version === VERSION && record.iterations === ITERATIONS
    && typeof record.salt === 'string' && HEX_16_BYTES.test(record.salt)
    && typeof record.hash === 'string' && HEX_32_BYTES.test(record.hash);
}

function sameBytes(left, right) {
  let difference = left.length ^ right.length;
  for (let index = 0; index < left.length; index++) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

export function createPasswordHasher(pepper) {
  if (typeof pepper !== 'string' || !HEX_32_BYTES.test(pepper)) return undefined;

  const hmacKey = crypto.subtle.importKey('raw', fromHex(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);

  async function derive(password, salt) {
    // Prehash with the deployment secret, then apply the Worker-supported PBKDF2 cost.
    const prehash = await crypto.subtle.sign('HMAC', await hmacKey, encoder.encode(password));
    const key = await crypto.subtle.importKey('raw', prehash, 'PBKDF2', false, ['deriveBits']);
    const result = await crypto.subtle.deriveBits({
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: ITERATIONS,
      salt,
    }, key, HASH_LENGTH * 8);
    return new Uint8Array(result);
  }

  return {
    async hash(password) {
      if (passwordPolicy(password)) throw new TypeError('Invalid password');
      const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
      const hash = await derive(password, salt);
      return { version: VERSION, iterations: ITERATIONS, salt: toHex(salt), hash: toHex(hash) };
    },

    async verify(password, record) {
      const supported = validRecord(record);
      const allowed = passwordPolicy(password) === null;
      const salt = fromHex(supported ? record.salt : DUMMY_SALT);
      const expected = fromHex(supported ? record.hash : DUMMY_HASH);
      // Missing accounts and corrupted records still take a complete derivation.
      const actual = await derive(allowed ? password : '', salt);
      const matched = sameBytes(actual, expected);
      return supported && allowed && matched;
    },
  };
}
