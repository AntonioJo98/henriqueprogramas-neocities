export const SITE_ORIGIN = 'https://henriquemaulaz.neocities.org';
export const VISITOR_CLASSES = new Set(['visitor', 'tester', 'owner', 'hermes']);
export const EVENTS = new Set(['page_view', 'click']);
const SESSION_ID = /^[a-zA-Z0-9-]{32,128}$/;
const PAGE = /^\/[\w\-./~%?#=&]*$/;
const SAFE_TEXT = /^[^\u0000-\u001f\u007f]{1,120}$/u;

export function isAllowedOrigin(origin) {
  return origin === SITE_ORIGIN;
}

export function normaliseEvent(value) {
  if (!value || typeof value !== 'object') return null;
  const event = value.event;
  const page = typeof value.page === 'string' ? value.page.trim() : '';
  const source = value.source == null ? 'direct' : String(value.source).trim();
  const visitorClass = value.visitorClass;
  const action = value.action == null ? null : String(value.action).trim();
  const sessionId = value.sessionId;
  if (!EVENTS.has(event) || !VISITOR_CLASSES.has(visitorClass)) return null;
  if (!PAGE.test(page) || page.length > 200) return null;
  if (source !== 'direct' && (!SAFE_TEXT.test(source) || source.length > 100)) return null;
  if (!SESSION_ID.test(sessionId)) return null;
  if (event === 'click' && (action === null || !SAFE_TEXT.test(action) || action.length > 80)) return null;
  if (event === 'page_view' && action !== null) return null;
  return { event, page, source, visitorClass, action, sessionId };
}

export function publicSummaryQueries() {
  const where = "WHERE visitor_class = 'visitor'";
  return [
    `SELECT COUNT(*) AS events, SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END) AS pageViews, SUM(CASE WHEN event = 'click' THEN 1 ELSE 0 END) AS clicks, COUNT(DISTINCT CASE WHEN expires_at > datetime('now') THEN session_hash END) AS uniqueSessions FROM events ${where}`,
    `SELECT page, COUNT(*) AS count FROM events ${where} GROUP BY page ORDER BY count DESC, page ASC LIMIT 10`,
    `SELECT action, COUNT(*) AS count FROM events ${where} AND event = 'click' AND action IS NOT NULL GROUP BY action ORDER BY count DESC, action ASC LIMIT 10`,
    `SELECT source, COUNT(*) AS count FROM events ${where} GROUP BY source ORDER BY count DESC, source ASC LIMIT 10`,
    `SELECT strftime('%Y-%m-%d', occurred_at) AS day, COUNT(*) AS count FROM events ${where} GROUP BY day ORDER BY day DESC LIMIT 30`,
  ];
}

async function hashSessionId(sessionId) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sessionId));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const corsHeaders = (origin) => ({
  'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin : SITE_ORIGIN,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  Vary: 'Origin',
});

const json = (body, status = 200, origin = SITE_ORIGIN) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(origin) },
});

async function handle(request, env) {
  const origin = request.headers.get('Origin') || '';
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return isAllowedOrigin(origin) ? new Response(null, { headers: corsHeaders(origin) }) : new Response(null, { status: 403 });

  if (request.method === 'GET' && url.pathname === '/summary') {
    const [totals, topPages, topActions, referrers, dailyCounts] = await Promise.all(
      publicSummaryQueries().map((query) => env.ANALYTICS_DB.prepare(query).all()),
    );
    return json({
      totals: { events: totals.results[0]?.events || 0, pageViews: totals.results[0]?.pageViews || 0, clicks: totals.results[0]?.clicks || 0, uniqueSessions: totals.results[0]?.uniqueSessions || 0 },
      topPages: topPages.results,
      topActions: topActions.results,
      referrers: referrers.results,
      dailyCounts: dailyCounts.results,
    }, 200, origin);
  }

  if (url.pathname !== '/events' || request.method !== 'POST') return json({ error: 'Not found.' }, 404, origin);
  if (!isAllowedOrigin(origin)) return json({ error: 'Origin not allowed.' }, 403, origin);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON.' }, 400, origin); }
  const event = normaliseEvent(body);
  if (!event) return json({ error: 'Invalid event.' }, 400, origin);
  const rate = await env.ANALYTICS_RATE_LIMITER?.limit({ key: event.sessionId });
  if (rate && !rate.success) return json({ error: 'Please wait before sending more events.' }, 429, origin);
  const sessionHash = await hashSessionId(event.sessionId);
  await env.ANALYTICS_DB.prepare(
    "INSERT INTO events (event, page, action, source, visitor_class, session_hash, expires_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+30 minutes'))",
  ).bind(event.event, event.page, event.action, event.source, event.visitorClass, sessionHash).run();
  return json({ accepted: true }, 202, origin);
}

export default { fetch: handle };
