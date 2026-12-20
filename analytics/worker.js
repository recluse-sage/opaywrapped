// OPay Wrapped aggregate, cookieless analytics Worker.
//
// - POST /api/track records page_view and wrapped_created events in D1.
// - GET /api/stats/opaywrapped?window=7d returns aggregate stats to a bearer token.
// - No cookies, no raw IP storage, no statement data, no file names.
// - Daily unique visitors use a salted HMAC of IP + user agent + day; hashes
//   older than the current UTC day are deleted.

const STATS_PATH = "/api/stats/opaywrapped";
const WINDOW_DAYS = { "1d": 1, "7d": 7, "30d": 30, all: null };
const VALID_WINDOWS = ["1d", "7d", "30d", "all"];
const VALID_PATHS = new Set(["/", "/support/"]);
const MAX_BODY_BYTES = 2048;

const BOT_PATTERN = /bot\b|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|pinterest|vkshare|w3c_validator|headlesschrome|headless|phantomjs|playwright|puppeteer|lighthouse|pagespeed|curl\/|wget\/|python-requests|python-urllib|httpx|go-http-client|okhttp|node-fetch|undici|axios\/|libwww|httpclient|ahrefs|semrush|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|amazonbot|applebot|yandex|uptime|pingdom|statuscake|betteruptime/i;

function json(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function utf8(value) {
  return new TextEncoder().encode(String(value));
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const left = utf8(a);
  const right = utf8(b);
  let diff = left.length ^ right.length;
  const size = Math.max(left.length, right.length);
  for (let i = 0; i < size; i += 1) {
    diff |= (left[i] || 0) ^ (right[i] || 0);
  }
  return diff === 0;
}

function allowedOrigins(env) {
  const raw = (env.ALLOWED_ORIGINS || "https://opaywrapped.selimabdulsalam.com").trim();
  return raw.split(",").map((item) => item.trim()).filter(Boolean);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("origin") || "";
  const allowed = allowedOrigins(env);
  if (!origin) return {};
  if (!allowed.includes(origin)) return { vary: "origin" };
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}

function isAutomated(request) {
  const ua = request.headers.get("user-agent") || "";
  if (!ua || BOT_PATTERN.test(ua)) return true;
  const purpose = [request.headers.get("purpose") || "", request.headers.get("sec-purpose") || "", request.headers.get("x-moz") || ""]
    .join(" ")
    .toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("prerender")) return true;
  const cf = request.cf;
  if (cf?.verifiedBot === true) return true;
  if (cf?.botManagement?.verifiedBot === true) return true;
  if (typeof cf?.botManagement?.score === "number" && cf.botManagement.score <= 1) return true;
  return false;
}

function cleanSource(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function sourceFor(request, payload) {
  const fromPayload = cleanSource(payload?.source);
  if (fromPayload) return fromPayload;
  const referer = request.headers.get("referer");
  if (!referer) return "direct";
  try {
    const host = new URL(referer).hostname.toLowerCase().replace(/^www\./, "");
    if (!host) return "direct";
    if (host === "opaywrapped.selimabdulsalam.com") return "internal";
    return cleanSource(host) || "referral";
  } catch {
    return "direct";
  }
}

function normalizedPath(value) {
  let path = String(value || "/").split("?")[0].split("#")[0].trim();
  if (!path.startsWith("/")) path = `/${path}`;
  if (path === "/index.html") return "/";
  if (path === "/support" || path === "/support/index.html") return "/support/";
  return VALID_PATHS.has(path) ? path : "/";
}

async function visitorToken(request, day, env) {
  if (!env.STATS_HASH_SECRET || !env.ANALYTICS_DB) return null;
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip) return null;
  const key = await crypto.subtle.importKey("raw", utf8(env.STATS_HASH_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const ua = request.headers.get("user-agent") || "";
  const signature = await crypto.subtle.sign("HMAC", key, utf8(`${day}\n${ip}\n${ua}`));
  const bytes = new Uint8Array(signature).slice(0, 16);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function recordPageView(request, env, payload) {
  const day = new Date().toISOString().slice(0, 10);
  const path = normalizedPath(payload.path);
  const source = sourceFor(request, payload);
  const statements = [
    env.ANALYTICS_DB.prepare(
      `INSERT INTO daily_pageviews (day, path, source, count)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(day, path, source)
       DO UPDATE SET count = count + 1`,
    ).bind(day, path, source),
  ];
  let visitor = null;
  try {
    visitor = await visitorToken(request, day, env);
  } catch (error) {
    console.error("analytics_visitor_hash_failed", error);
  }
  let visitorIndex = -1;
  if (visitor) {
    visitorIndex = statements.length;
    statements.push(
      env.ANALYTICS_DB.prepare("INSERT OR IGNORE INTO daily_uniques (day, visitor) VALUES (?, ?)").bind(day, visitor),
    );
  }
  statements.push(env.ANALYTICS_DB.prepare("DELETE FROM daily_uniques WHERE day < ?").bind(day));
  const results = await env.ANALYTICS_DB.batch(statements);
  if (visitorIndex >= 0 && results[visitorIndex]?.meta?.changes === 1) {
    await env.ANALYTICS_DB.prepare(
      `INSERT INTO daily_unique_counts (day, uniques) VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET uniques = uniques + 1`,
    )
      .bind(day)
      .run();
  }
}

async function recordWrapped(request, env, payload) {
  const day = new Date().toISOString().slice(0, 10);
  const kind = payload?.kind === "demo" ? "demo" : "file";
  const page = normalizedPath(payload?.page || "/");
  await env.ANALYTICS_DB.prepare(
    `INSERT INTO wrapped_events (day, kind, page, count)
     VALUES (?, ?, ?, 1)
     ON CONFLICT(day, kind, page)
     DO UPDATE SET count = count + 1`,
  )
    .bind(day, kind, page)
    .run();
}

async function handleTrack(request, env) {
  const cors = corsHeaders(request, env);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== "POST") {
    return json(405, { ok: false, error: "Use POST." }, { ...cors, allow: "POST, OPTIONS" });
  }
  const origin = request.headers.get("origin") || "";
  if (origin && !allowedOrigins(env).includes(origin)) {
    return json(403, { ok: false, error: "Origin not allowed." }, cors);
  }
  if (!env.ANALYTICS_DB) {
    return json(503, { ok: false, error: "Analytics storage is not configured." }, cors);
  }
  if (isAutomated(request)) {
    return json(200, { ok: true, ignored: true }, cors);
  }
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) {
    return json(413, { ok: false, error: "Payload too large." }, cors);
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json(400, { ok: false, error: "Invalid JSON." }, cors);
  }
  const event = typeof payload?.event === "string" ? payload.event : "";
  try {
    if (event === "page_view") {
      await recordPageView(request, env, payload);
    } else if (event === "wrapped_created") {
      await recordWrapped(request, env, payload);
    } else {
      return json(400, { ok: false, error: "Unknown event." }, cors);
    }
  } catch (error) {
    console.error("analytics_track_failed", error);
    return json(503, { ok: false, error: "Analytics temporarily unavailable." }, cors);
  }
  return json(200, { ok: true }, cors);
}

function dayRange(days) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const dates = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

async function handleStats(request, env) {
  if (request.method !== "GET") {
    return json(405, { ok: false, error: "Method not allowed." }, { allow: "GET" });
  }
  const token = env.STATS_TOKEN;
  if (!token) return json(503, { ok: false, error: "Stats endpoint is not configured." });
  const authorization = request.headers.get("authorization") || "";
  if (!constantTimeEqual(authorization, `Bearer ${token}`)) return json(401, { ok: false, error: "Unauthorized." });
  if (!env.ANALYTICS_DB) return json(503, { ok: false, error: "Analytics storage is not configured." });

  const url = new URL(request.url);
  const windowKey = url.searchParams.get("window") || "7d";
  if (!VALID_WINDOWS.includes(windowKey)) {
    return json(400, { ok: false, error: "window must be 1d, 7d, 30d, or all." });
  }
  const allTime = windowKey === "all";
  const days = allTime ? null : WINDOW_DAYS[windowKey];
  const today = new Date().toISOString().slice(0, 10);
  let dates = allTime ? [] : dayRange(days);
  const fixedStart = allTime ? null : dates[0];
  const where = allTime ? "1=1" : "day >= ?";
  const q = (sql) => {
    const statement = env.ANALYTICS_DB.prepare(sql);
    return allTime ? statement : statement.bind(fixedStart);
  };

  let results;
  try {
    results = await env.ANALYTICS_DB.batch([
      q(`SELECT COALESCE(SUM(count), 0) AS n FROM daily_pageviews WHERE ${where}`),
      q(`SELECT day, uniques AS n FROM daily_unique_counts WHERE ${where} ORDER BY day`),
      q(`SELECT day, SUM(count) AS n FROM daily_pageviews WHERE ${where} GROUP BY day ORDER BY day`),
      q(`SELECT path, SUM(count) AS n FROM daily_pageviews WHERE ${where} GROUP BY path ORDER BY n DESC, path`),
      q(`SELECT source, SUM(count) AS n FROM daily_pageviews WHERE ${where} GROUP BY source ORDER BY n DESC, source LIMIT 12`),
      q(`SELECT COALESCE(SUM(count), 0) AS n FROM wrapped_events WHERE ${where}`),
      q(`SELECT day, SUM(count) AS n FROM wrapped_events WHERE ${where} GROUP BY day ORDER BY day`),
      q(`SELECT kind, SUM(count) AS n FROM wrapped_events WHERE ${where} GROUP BY kind ORDER BY n DESC`),
    ]);
  } catch (error) {
    console.error("analytics_stats_query_failed", error);
    return json(503, { ok: false, error: "Stats are temporarily unavailable." });
  }

  const rows = (index) => (Array.isArray(results[index]?.results) ? results[index].results : []);
  if (allTime) {
    const daySet = new Set();
    for (const index of [1, 2, 6]) {
      for (const row of rows(index)) {
        if (typeof row.day === "string" && row.day) daySet.add(row.day);
      }
    }
    dates = Array.from(daySet).sort();
  }
  const rangeFrom = allTime ? dates[0] ?? today : fixedStart;
  const byDay = new Map(dates.map((date) => [date, { date, pageviews: 0, uniqueVisitors: 0, wrappedCreated: 0 }]));
  for (const row of rows(1)) {
    const bucket = byDay.get(row.day);
    if (bucket) bucket.uniqueVisitors = num(row.n);
  }
  for (const row of rows(2)) {
    const bucket = byDay.get(row.day);
    if (bucket) bucket.pageviews = num(row.n);
  }
  for (const row of rows(6)) {
    const bucket = byDay.get(row.day);
    if (bucket) bucket.wrappedCreated = num(row.n);
  }
  const series = dates.map((date) => byDay.get(date));
  const pageviews = num(rows(0)[0]?.n);
  const uniqueVisitors = series.reduce((sum, item) => sum + item.uniqueVisitors, 0);
  const wrappedTotal = num(rows(5)[0]?.n);
  const byKind = Object.fromEntries(rows(7).map((row) => [row.kind, num(row.n)]));
  let lastEventDay = null;
  for (let i = series.length - 1; i >= 0; i -= 1) {
    const item = series[i];
    if (item.pageviews > 0 || item.uniqueVisitors > 0 || item.wrappedCreated > 0) {
      lastEventDay = item.date;
      break;
    }
  }
  return json(200, {
    ok: true,
    property: "opaywrapped",
    generatedAt: new Date().toISOString(),
    window: windowKey,
    days: allTime ? null : days,
    range: { from: rangeFrom, to: today },
    visits: {
      pageviews,
      uniqueVisitors,
      uniqueMethod: "daily-salted-hash",
      byDay: series,
      topPages: rows(3).map((row) => ({ path: row.path, pageviews: num(row.n) })),
      topSources: rows(4).map((row) => ({ source: row.source, pageviews: num(row.n) })),
    },
    wrapped: {
      total: wrappedTotal,
      file: byKind.file ?? 0,
      demo: byKind.demo ?? 0,
      byDay: series.map((item) => ({ date: item.date, wrappedCreated: item.wrappedCreated })),
    },
    health: {
      status: "up",
      lastEventDay,
      lastReportAt: new Date().toISOString(),
    },
  });
}

async function purgeTemporaryVisitorHashes(env) {
  if (!env.ANALYTICS_DB) return;
  const today = new Date().toISOString().slice(0, 10);
  try {
    await env.ANALYTICS_DB.prepare("DELETE FROM daily_uniques WHERE day < ?").bind(today).run();
  } catch (error) {
    console.error("analytics_purge_failed", error);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === STATS_PATH) return handleStats(request, env);
    if (url.pathname === "/api/track") return handleTrack(request, env);
    if (url.pathname === "/api/health") return json(200, { ok: true, property: "opaywrapped" });
    return json(404, { ok: false, error: "Not found." });
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(purgeTemporaryVisitorHashes(env));
  },
};
