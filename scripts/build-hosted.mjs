import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetContentTypes } from '../server/http-headers.mjs';

const root = new URL('../', import.meta.url);
const source = new URL('public/', root);
const destination = new URL('dist/', root);
const runtime = new URL('server/', destination);

const modules = [
  'public/domain/catalog.mjs',
  'public/domain/model.mjs',
  'server/api.mjs',
  'server/http-headers.mjs',
  'worker/d1-store.mjs',
  'worker/site.mjs',
];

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
const assets = await embedAssets();
await Promise.all([
  copy(manifest, new URL('.openai/hosting.json', destination)),
  ...modules.map(path => copy(new URL(path, root), new URL(path, runtime))),
]);
await writeFile(new URL('index.js', runtime), `import { createWorker } from './worker/site.mjs';\nexport default createWorker(${JSON.stringify(assets)});\n`);
console.log(`Built ${Object.keys(assets).length} hosted assets and ${modules.length} runtime modules.`);
