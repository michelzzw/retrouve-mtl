import { createApi } from '../server/api.mjs';
import { createResendMailer } from '../server/mail.mjs';
import { createPasswordHasher } from '../server/passwords.mjs';
import { assetContentTypes, securityHeaders } from '../server/http-headers.mjs';
import { createD1Store } from './d1-store.mjs';

function serveAsset(request, url, files) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD', ...securityHeaders } });
  }
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!Object.hasOwn(files, pathname)) return new Response('Not found', { status: 404, headers: securityHeaders });
  const content = files[pathname];
  const extension = pathname.slice(pathname.lastIndexOf('.'));
  const headers = { ...securityHeaders, 'content-type': assetContentTypes[extension], 'cache-control': 'no-cache' };
  const body = request.method === 'HEAD' ? null : Uint8Array.from(atob(content), character => character.charCodeAt(0));
  return new Response(body, { headers });
}

export function createWorker(files) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) return serveAsset(request, url, files);
      if (!env?.DB) return Response.json({ error: 'server_error' }, { status: 503, headers: securityHeaders });
      const store = createD1Store(env.DB, { demo: env.DEMO_MODE !== '0' });
      const publicOrigin = env.PUBLIC_ORIGIN || undefined;
      const mail = createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM, publicOrigin });
      const response = await createApi({
        store, secureCookies: true, publicOrigin, mail, demoAuth: env.DEMO_AUTH === '1',
        passwordHasher: createPasswordHasher(env.PASSWORD_PEPPER),
        allowPasswordSignup: env.PASSWORD_SIGNUP === '1',
      })(request);
      for (const [header, value] of Object.entries(securityHeaders)) response.headers.set(header, value);
      return response;
    },
  };
}
