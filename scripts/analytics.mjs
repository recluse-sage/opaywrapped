#!/usr/bin/env node
// Read OPay Wrapped analytics from the Worker.
// Token lives in ~/.config/opaywrapped/analytics.env (STATS_TOKEN=...).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const window = process.argv[2] || '7d';
const envFile = path.join(os.homedir(), '.config', 'opaywrapped', 'analytics.env');
let token = process.env.STATS_TOKEN || '';
if (!token && fs.existsSync(envFile)) {
  const match = fs.readFileSync(envFile, 'utf8').match(/^STATS_TOKEN=(.+)$/m);
  if (match) token = match[1].trim();
}
if (!token) {
  console.error('Missing STATS_TOKEN. Set it or create ~/.config/opaywrapped/analytics.env.');
  process.exit(1);
}
const url = `https://opaywrapped-analytics.oasishub.workers.dev/api/stats/opaywrapped?window=${encodeURIComponent(window)}`;
const response = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' } });
const payload = await response.json().catch(() => null);
if (!response.ok || !payload?.ok) {
  console.error(payload?.error || `Stats request failed (${response.status}).`);
  process.exit(1);
}
console.log(JSON.stringify(payload, null, 2));
