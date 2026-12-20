/**
 * Cookieless aggregate analytics for OPay Wrapped.
 *
 * Only runs on the production hostname. Sends page views and wrapped_created
 * counts. No cookies, no local identifiers, no statement data, no file names.
 */

export const ANALYTICS_ENDPOINT = 'https://opaywrapped-analytics.oasishub.workers.dev/api/track';

export type WrappedEventKind = 'file' | 'demo';

interface PageViewPayload {
  event: 'page_view';
  path: '/' | '/support/';
  source?: string;
}

interface WrappedPayload {
  event: 'wrapped_created';
  kind: WrappedEventKind;
  page: '/';
}

type AnalyticsPayload = PageViewPayload | WrappedPayload;

const PRODUCTION_HOST = 'opaywrapped.selimabdulsalam.com';
let pageViewSent: string | null = null;

export function normalizeAnalyticsPath(pathname: string): '/' | '/support/' {
  const clean = String(pathname || '/').split('?')[0].split('#')[0];
  if (clean === '/support' || clean === '/support/' || clean === '/support/index.html') return '/support/';
  return '/';
}

export function analyticsSourceFrom(search: string, referrer: string, host: string): string | undefined {
  try {
    const utm = new URLSearchParams(search).get('utm_source');
    if (utm && utm.trim()) return utm.trim().toLowerCase().slice(0, 48);
  } catch {
    // ignore malformed query strings
  }
  if (!referrer) return undefined;
  try {
    const refHost = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
    const ownHost = host.toLowerCase().replace(/^www\./, '');
    if (!refHost || refHost === ownHost) return undefined;
    return refHost.slice(0, 48);
  } catch {
    return undefined;
  }
}

function isEnabled(): boolean {
  return typeof window !== 'undefined' && window.location.hostname === PRODUCTION_HOST;
}

function send(payload: AnalyticsPayload): void {
  if (!isEnabled()) return;
  try {
    void fetch(ANALYTICS_ENDPOINT, {
      method: 'POST',
      mode: 'cors',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'omit',
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).catch(() => undefined);
  } catch {
    // Analytics must never interrupt the app.
  }
}

export function trackPageView(path?: '/' | '/support/'): void {
  if (!isEnabled()) return;
  const page = path ?? normalizeAnalyticsPath(window.location.pathname);
  if (pageViewSent === page) return;
  pageViewSent = page;
  const source = analyticsSourceFrom(window.location.search, document.referrer, window.location.host);
  send({ event: 'page_view', path: page, ...(source ? { source } : {}) });
}

export function trackWrappedCreated(kind: WrappedEventKind): void {
  send({ event: 'wrapped_created', kind, page: '/' });
}

/* Exposed for tests without touching the network. */
export function resetAnalyticsGuardForTest(): void {
  pageViewSent = null;
}
