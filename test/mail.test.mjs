import assert from 'node:assert/strict';
import test from 'node:test';
import { createResendMailer } from '../server/mail.mjs';

test('mailer is disabled without configuration and retries with a stable idempotency key', async () => {
  assert.equal(createResendMailer({ from: 'app@example.test' }), undefined);
  const requests = [];
  const mail = createResendMailer({
    apiKey: 'fake-test-token', from: 'Retrouve <noreply@example.test>', publicOrigin: 'https://retrouve.example/',
    async fetchImpl(url, init) {
      requests.push({ url, init });
      return new Response('{}', { status: requests.length === 1 ? 503 : 200 });
    },
  });
  await mail({ kind: 'message', to: 'recipient@example.test', locale: 'fr', threadId: 'thread-1', idempotencyKey: 'message-1' });
  assert.equal(requests.length, 2);
  for (const { url, init } of requests) {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(init.headers['idempotency-key'], 'message-1');
    assert.equal(init.redirect, 'error');
    const body = JSON.parse(init.body);
    assert.deepEqual(body.to, ['recipient@example.test']);
    assert.match(body.text, /https:\/\/retrouve\.example\/#inbox\/thread-1/);
  }
});
