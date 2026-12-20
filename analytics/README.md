# OPay Wrapped analytics Worker

Small Cloudflare Worker + D1 analytics service for `opaywrapped.selimabdulsalam.com`.

- `POST /api/track` receives `page_view` and `wrapped_created` events from the production site.
- `GET /api/stats/opaywrapped?window=1d|7d|30d|all` returns aggregate stats with `Authorization: Bearer <STATS_TOKEN>`.
- No cookies, no raw IP addresses, no statement data, no file names. Unique visitors use a daily salted HMAC of IP + user agent; old visitor hashes are deleted.

## Deploy

```bash
cd analytics
npx wrangler d1 migrations apply opaywrapped-analytics --remote --profile personal
npx wrangler secret put STATS_HASH_SECRET --profile personal
npx wrangler secret put STATS_TOKEN --profile personal
npx wrangler deploy --profile personal
```

The Worker URL is `https://opaywrapped-analytics.oasishub.workers.dev`. `ALLOWED_ORIGINS` in `wrangler.jsonc` must contain `https://opaywrapped.selimabdulsalam.com`.

## Read stats

```bash
curl -s "https://opaywrapped-analytics.oasishub.workers.dev/api/stats/opaywrapped?window=7d" \
  -H "Authorization: Bearer $STATS_TOKEN"
```

Or via the local helper: `node scripts/analytics.mjs 7d` (reads `~/.config/opaywrapped/analytics.env`).
