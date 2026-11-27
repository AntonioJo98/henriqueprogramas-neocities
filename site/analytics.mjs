export const ANALYTICS_URL = 'https://henriquemaulaz-analytics.ajontosenio.workers.dev';
export const TESTER_KEY = 'henrique_analytics_tester';
export const SESSION_KEY = 'henrique_analytics_session';

function safeStorage(storage) {
  return storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function' ? storage : null;
}

export function getVisitorClass(location = globalThis.location, localStorage = globalThis.localStorage) {
  const params = new URL(location.href).searchParams;
  const requested = params.get('visitor');
  if (requested === 'owner' || requested === 'hermes') return requested;
  const store = safeStorage(localStorage);
  if (requested === 'tester') {
    try { store?.setItem(TESTER_KEY, '1'); } catch { /* storage is optional */ }
    return 'tester';
  }
  try { return store?.getItem(TESTER_KEY) === '1' ? 'tester' : 'visitor'; } catch { return 'visitor'; }
}

export function getOrCreateSessionId(sessionStorage = globalThis.sessionStorage) {
  const store = safeStorage(sessionStorage);
  try {
    const existing = store?.getItem(SESSION_KEY);
    if (existing) return existing;
    const id = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
    store?.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return `ephemeral-${Math.random().toString(16).slice(2)}`;
  }
}

export function buildEvent({ event, page, source, visitorClass, sessionId, action = undefined }) {
  const payload = { event, page, source, visitorClass, sessionId };
  if (action !== undefined) payload.action = action;
  return payload;
}

function endpoint() {
  return typeof globalThis.HENRIQUEMAULAZ_ANALYTICS_URL === 'string' ? globalThis.HENRIQUEMAULAZ_ANALYTICS_URL.replace(/\/$/, '') : ANALYTICS_URL;
}

function sourceName() {
  try {
    if (!document.referrer) return 'direct';
    const referrer = new URL(document.referrer);
    return referrer.origin === location.origin ? 'internal' : referrer.hostname.slice(0, 100);
  } catch { return 'direct'; }
}

export function sendAnalyticsEvent(payload) {
  const base = endpoint();
  if (!base) return;
  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon?.(`${base}/events`, new Blob([body], { type: 'application/json' }))) return;
  } catch { /* fall through to keepalive fetch */ }
  try { void fetch(`${base}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }); } catch { /* analytics never affects the page */ }
}

function init() {
  if (typeof document === 'undefined' || typeof location === 'undefined') return;
  const visitorClass = getVisitorClass(location, globalThis.localStorage);
  const sessionId = getOrCreateSessionId(globalThis.sessionStorage);
  const page = location.pathname || '/';
  sendAnalyticsEvent(buildEvent({ event: 'page_view', page, source: sourceName(), visitorClass, sessionId }));
  document.addEventListener('click', (event) => {
    const target = event.target?.closest?.('a,button,[data-analytics-action]');
    if (!target) return;
    const action = target.dataset.analyticsAction || target.getAttribute('aria-label') || target.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!action) return;
    sendAnalyticsEvent(buildEvent({ event: 'click', page, source: sourceName(), visitorClass, sessionId, action }));
  }, { passive: true });
}

init();
