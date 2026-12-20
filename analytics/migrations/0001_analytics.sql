-- OPay Wrapped aggregate, cookieless analytics. No raw IPs or personal data are stored.
-- Daily rollups stay indefinitely; temporary daily visitor hashes are purged.

CREATE TABLE IF NOT EXISTS daily_pageviews (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  source TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, source)
);

CREATE TABLE IF NOT EXISTS daily_uniques (
  day TEXT NOT NULL,
  visitor TEXT NOT NULL,
  PRIMARY KEY (day, visitor)
);

CREATE TABLE IF NOT EXISTS daily_unique_counts (
  day TEXT PRIMARY KEY,
  uniques INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wrapped_events (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  page TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, page)
);
