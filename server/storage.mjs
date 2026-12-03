import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { initialState } from './api.mjs';

async function writeSnapshot(path, state) {
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, JSON.stringify(state), { encoding: 'utf8', mode: 0o600, flag: 'wx', flush: true });
    await rename(temporaryPath, path);
  } finally {
    await rm(temporaryPath, { force: true });
  }
}

export async function createFileStore(path, { demo, now } = {}) {
  await mkdir(dirname(path), { recursive: true });
  let state;
  try {
    state = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    state = initialState({ demo, now });
    await writeSnapshot(path, state);
  }
  if (typeof state?.demo !== 'boolean' || !Array.isArray(state.listings) || !Array.isArray(state.threads)) {
    throw new Error('The data file must contain a board and its conversations. Restore a valid backup before starting.');
  }

  let queue = Promise.resolve();
  return {
    async read() {
      return state;
    },
    update(mutator) {
      const update = queue.then(async () => {
        const draft = structuredClone(state);
        const result = mutator(draft);
        await writeSnapshot(path, draft);
        state = draft;
        return result;
      });
      queue = update.catch(() => {});
      return update;
    },
  };
}
