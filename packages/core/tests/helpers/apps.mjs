// Finds the app folders these shared tests can see: every apps/<app> in the grouped repo, or the
// one app at the root of a per-app repo.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const core = fileURLToPath(new URL('../..', import.meta.url));
const grouped = path.resolve(core, '..', '..', 'apps');
const single = path.resolve(core, '..', '..');

/** @returns {string[]} absolute app folders */
export function appDirs() {
  if (existsSync(grouped))
    return readdirSync(grouped)
      .map((d) => path.join(grouped, d))
      .filter((d) => existsSync(path.join(d, 'lib', 'app.js')));
  return existsSync(path.join(single, 'lib', 'app.js')) ? [single] : [];
}
