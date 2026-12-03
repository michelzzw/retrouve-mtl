import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetContentTypes } from '../server/http-headers.mjs';

const root = new URL('../', import.meta.url);
const source = new URL('public/', root);
const destination = new URL('dist/', root);
const runtime = new URL('server/', destination);

const modules = [
  'public/domain/catalog.mjs',
  'public/domain/geo.mjs',
  'public/domain/model.mjs',
  'public/domain/contact.mjs',
  'server/passwords.mjs',
  'server/identity.mjs',
  'server/mail.mjs',
  'server/api.mjs',
  'server/http-headers.mjs',
  'worker/d1-store.mjs',
  'worker/site.mjs',
];

// The hosted Worker has one entry module. Keep ordinary ESM in source and give
// each module a private scope in the deployment file. This graph uses only
// named imports and declaration exports. Reject other forms during the build.
async function embedRuntime() {
  const bundled = new Map();
  const output = [];
  for (const path of modules) {
    const url = new URL(path, root);
    const symbol = `workerModule${bundled.size}`;
    const exported = new Set();
    const input = (await readFile(url, 'utf8')).replaceAll('\r\n', '\n');
    const source = input
      .replace(/^import\s*\{([\w$,\s]+)\}\s*from\s*(['"])([^'"\n]+)\2;[ \t]*$/gm, (_, bindings, _quote, specifier) => {
        const dependency = bundled.get(new URL(specifier, url).href);
        const names = bindings.split(',').map(name => name.trim()).filter(Boolean);
        if (!dependency || names.some(name => !dependency.exported.has(name))) {
          throw new Error(`Unsupported Worker import in ${path}: ${specifier}`);
        }
        return `const { ${names.join(', ')} } = ${dependency.symbol};`;
      })
      .replace(/^export ((?:async )?function|const|let|class) ([\w$]+)/gm, (_, declaration, name) => {
        exported.add(name);
        return `${declaration} ${name}`;
      });
    if (/^[ \t]*(?:import|export)\b/m.test(source) || /\bimport\s*[.(]/.test(source)) {
      throw new Error(`Unsupported Worker module syntax in ${path}`);
    }
    output.push(`// ${path}\nconst ${symbol} = (() => {\n${source}\nreturn { ${[...exported].join(', ')} };\n})();`);
    bundled.set(url.href, { symbol, exported });
  }
  const entry = bundled.get(new URL('worker/site.mjs', root).href);
  return { runtimeCode: output.join('\n\n'), entry: entry.symbol };
}

async function copy(sourceFile, destinationFile) {
  await mkdir(new URL('./', destinationFile), { recursive: true });
  await copyFile(sourceFile, destinationFile);
}

async function embedAssets() {
  const files = await readdir(source, { recursive: true, withFileTypes: true });
  const assets = Object.create(null);
  for (const file of files) {
    if (!file.isFile() || !Object.hasOwn(assetContentTypes, extname(file.name))) continue;
    const filename = join(file.parentPath, file.name);
    const path = relative(fileURLToPath(source), filename).split(sep).join('/');
    assets[`/${path}`] = (await readFile(filename)).toString('base64');
  }
  for (const path of ['/index.html', '/app.mjs', '/styles.css']) {
    if (!Object.hasOwn(assets, path)) throw new Error(`Missing hosted asset ${path}`);
  }
  return Object.fromEntries(Object.entries(assets).sort(([left], [right]) => left.localeCompare(right)));
}

const manifest = new URL('.openai/hosting.json', root);
const config = JSON.parse(await readFile(manifest, 'utf8'));
if (!config.project_id || config.static != null || config.d1 !== 'DB') {
  throw new Error('A hosted build requires a Sites project ID and a D1 binding named DB.');
}
const [assets, { runtimeCode, entry }] = await Promise.all([embedAssets(), embedRuntime()]);
const workerSource = `${runtimeCode}\n\nexport default ${entry}.createWorker(${JSON.stringify(assets)});\n`;
// Loading through a data URL fails if an external runtime import survives.
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(workerSource).toString('base64')}`);
const smoke = await worker.fetch(new Request('https://build-check.invalid/'));
assert.equal(smoke.status, 200);
assert.match(smoke.headers.get('content-type') ?? '', /^text\/html/);

await mkdir(runtime, { recursive: true });
const realRuntime = await realpath(runtime);
assert.equal(realRuntime, join(await realpath(root), 'dist', 'server'), 'The generated Worker directory must stay in the project.');
await rm(realRuntime, { recursive: true });
await mkdir(runtime);
await Promise.all([
  copy(manifest, new URL('.openai/hosting.json', destination)),
  writeFile(new URL('index.js', runtime), workerSource),
]);
console.log(`Built one hosted Worker with ${Object.keys(assets).length} embedded assets.`);
