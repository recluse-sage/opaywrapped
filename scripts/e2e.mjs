/**
 * End-to-end test runner: `npm run test:e2e`.
 *
 * Starts a private Vite dev server on an ephemeral port (unless QA_BASE points at
 * an already-running server / preview), then runs scripts/qa-uploads.mjs against it.
 * Requires the dedicated Agent Chromium binary (see scripts/qa-uploads.mjs).
 */
import { createServer } from 'vite';

let server = null;
let base = process.env.QA_BASE;

if (!base) {
  server = await createServer({
    server: { host: '127.0.0.1', port: 5199, strictPort: false },
    logLevel: 'error',
  });
  await server.listen();
  const urls = server.resolvedUrls?.local ?? [];
  base = urls[0] || `http://127.0.0.1:${server.config.server.port}/`;
  process.env.QA_BASE = base;
  console.log(`[e2e] Vite test server: ${base}`);
}

try {
  await import('./qa-uploads.mjs');
} finally {
  if (server) await server.close();
}
