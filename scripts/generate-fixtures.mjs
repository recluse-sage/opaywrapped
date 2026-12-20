import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmpOut = path.join(os.tmpdir(), `opay-wrapped-fixtures-${Date.now()}.mjs`);

await build({
  entryPoints: [path.join(root, 'scripts', 'fixtures-src.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile: tmpOut,
  logLevel: 'warning',
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});

process.chdir(root);
process.env.FIXTURE_ROOT = root;
await import(pathToFileURL(tmpOut).href);
fs.rmSync(tmpOut, { force: true });
