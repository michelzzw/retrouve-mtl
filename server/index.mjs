import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createApi } from './api.mjs';
import { createResendMailer } from './mail.mjs';
import { createPasswordHasher } from './passwords.mjs';
import { assetContentTypes, securityHeaders } from './http-headers.mjs';
import { createFileStore } from './storage.mjs';

const DEFAULT_PUBLIC_DIRECTORY = fileURLToPath(new URL('../public/', import.meta.url));
const DEFAULT_DATA_FILE = fileURLToPath(new URL('../data/board.json', import.meta.url));

const WRITE_LIMIT = 60;
const WRITE_WINDOW_MS = 60_000;

function createWriteLimiter() {
  let buckets = new Map();
  let bucketWindow;
  return function allow(address) {
    const currentWindow = Math.floor(Date.now() / WRITE_WINDOW_MS);
    if (bucketWindow !== currentWindow) {
      bucketWindow = currentWindow;
      buckets = new Map();
    }
    const previousRequests = buckets.get(address) ?? 0;
    if (previousRequests >= WRITE_LIMIT) return false;
    buckets.set(address, previousRequests + 1);
    return true;
  };
}

function writeText(res, status, text, headers) {
  res.writeHead(status, { ...securityHeaders, 'content-type': 'text/plain; charset=utf-8', ...headers });
  res.end(text);
}

function safeAssetPath(root, pathname) {
  const decoded = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  if (decoded.includes('\\') || decoded.includes('\0')) return undefined;
  const path = resolve(root, `.${decoded}`);
  const parts = relative(root, path).split(sep);
  if (parts.some(part => part.startsWith('.'))) return undefined;
  return path;
}

async function serveAsset(req, res, url, publicDirectory) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    writeText(res, 405, 'Method not allowed', { allow: 'GET, HEAD' });
    return;
  }
  const path = safeAssetPath(publicDirectory, url.pathname);
  const mime = path && assetContentTypes[extname(path).toLowerCase()];
  if (!mime) {
    writeText(res, 404, 'Not found');
    return;
  }
  try {
    const content = await readFile(path);
    res.writeHead(200, { ...securityHeaders, 'cache-control': 'no-cache', 'content-length': content.length, 'content-type': mime });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) {
      writeText(res, 404, 'Not found');
      return;
    }
    throw error;
  }
}

function toRequest(req, url) {
  const options = { headers: req.headers, method: req.method };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    options.body = Readable.toWeb(req);
    options.duplex = 'half';
  }
  return new Request(url, options);
}

export async function createAppServer({
  dataFile = DEFAULT_DATA_FILE,
  demo = true,
  now = () => new Date(),
  onError = console.error,
  publicDirectory = DEFAULT_PUBLIC_DIRECTORY,
  publicOrigin,
  secureCookies = false,
  mail,
  demoAuth = demo,
  passwordHasher,
  allowPasswordSignup = false,
} = {}) {
  const store = await createFileStore(dataFile, { demo, now: now() });
  const api = createApi({
    store, now, publicOrigin, secureCookies, onError, mail, demoAuth, passwordHasher, allowPasswordSignup,
  });
  const allowWrite = createWriteLimiter();

  return createServer(async (req, res) => {
    try {
      const target = req.url;
      const host = req.headers.host;
      if (!target?.startsWith('/') || target.startsWith('//') || !/^[\w.\-:[\]]+$/.test(host ?? '')) {
        writeText(res, 400, 'Bad request');
        return;
      }
      const url = new URL(`http://${host}${target}`);
      if (!url.pathname.startsWith('/api/')) {
        await serveAsset(req, res, url, publicDirectory);
        return;
      }
      if (['POST', 'PATCH'].includes(req.method) && !allowWrite(req.socket.remoteAddress)) {
        res.writeHead(429, { ...securityHeaders, 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' });
        res.end(JSON.stringify({ error: 'rate_limited' }));
        return;
      }
      const response = await api(toRequest(req, url));
      const body = await response.text();
      res.writeHead(response.status, { ...securityHeaders, ...Object.fromEntries(response.headers) });
      res.end(body);
      req.resume();
    } catch (error) {
      if (error instanceof URIError || error.code === 'ERR_INVALID_URL') {
        writeText(res, 400, 'Bad request');
        return;
      }
      onError(error);
      if (!res.headersSent) writeText(res, 500, 'Server error');
      else res.destroy();
    }
  });
}

async function loadDemoPepper(dataFile) {
  const path = dataFile + '.password-pepper';
  try {
    return (await readFile(path, 'utf8')).trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await mkdir(dirname(path), { recursive: true });
  const pepper = randomBytes(32).toString('hex');
  try {
    await writeFile(path, pepper, { mode: 0o600, flag: 'wx', flush: true });
    return pepper;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return (await readFile(path, 'utf8')).trim();
  }
}

async function main() {
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? '4173');
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('PORT must be between 1 and 65535.');
  const publicOrigin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : undefined;
  const mail = createResendMailer({ apiKey: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM, publicOrigin });
  const dataFile = process.env.DATA_FILE ?? DEFAULT_DATA_FILE;
  const localDemo = process.env.DEMO_MODE !== '0' && ['127.0.0.1', '::1', 'localhost'].includes(host);
  const allowPasswordSignup = process.env.PASSWORD_SIGNUP === '1' || (localDemo && process.env.PASSWORD_SIGNUP !== '0');
  const pepper = process.env.PASSWORD_PEPPER ?? (localDemo ? await loadDemoPepper(dataFile) : undefined);
  const passwordHasher = createPasswordHasher(pepper);
  if (allowPasswordSignup && !passwordHasher) throw new Error('Configure a password pepper before enabling registration.');
  if (passwordHasher && !localDemo && !publicOrigin?.startsWith('https:')) {
    throw new Error('Password accounts require an HTTPS public origin outside localhost.');
  }
  const server = await createAppServer({
    mail,
    passwordHasher,
    allowPasswordSignup,
    demoAuth: process.env.DEMO_AUTH !== '0' && process.env.DEMO_MODE !== '0',
    dataFile,
    demo: process.env.DEMO_MODE !== '0',
    publicOrigin,
    secureCookies: process.env.SECURE_COOKIES === '1' || Boolean(publicOrigin?.startsWith('https://')),
  });
  server.once('error', error => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log(`Retrouve listening at ${publicOrigin ?? `http://${host.includes(':') ? `[${host}]` : host}:${port}`}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
