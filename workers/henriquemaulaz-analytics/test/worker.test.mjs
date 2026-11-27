import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {
  SITE_ORIGIN,
  normaliseEvent,
  isAllowedOrigin,
  publicSummaryQueries,
} from '../src/index.mjs';

const SITE = 'https://henriquemaulaz.neocities.org';

test('normaliseEvent accepts page views and trims bounded fields', () => {
  assert.deepEqual(normaliseEvent({
    event: 'page_view',
    page: '  /projects/snake/  ',
    source: '  google.com  ',
    visitorClass: 'visitor',
    sessionId: 'a'.repeat(32),
  }), {
    event: 'page_view',
    page: '/projects/snake/',
    source: 'google.com',
    visitorClass: 'visitor',
    action: null,
    sessionId: 'a'.repeat(32),
  });
});

test('normaliseEvent accepts click actions and rejects unsafe values', () => {
  assert.equal(normaliseEvent({ event: 'click', page: '/', action: 'Play Snake', visitorClass: 'visitor', sessionId: 'a'.repeat(32) }).action, 'Play Snake');
  assert.equal(normaliseEvent({ event: 'page_view', page: 'javascript:alert(1)', visitorClass: 'visitor', sessionId: 'a'.repeat(32) }), null);
  assert.equal(normaliseEvent({ event: 'click', page: '/', visitorClass: 'visitor', sessionId: 'a'.repeat(32) }), null);
  assert.equal(normaliseEvent({ event: 'page_view', page: '/', visitorClass: 'owner', sessionId: 'a'.repeat(31) }), null);
  assert.equal(normaliseEvent({ event: 'page_view', page: '/', visitorClass: 'unknown', sessionId: 'a'.repeat(32) }), null);
});

test('analytics allows only the exact portfolio origin', () => {
  assert.equal(SITE_ORIGIN, SITE);
  assert.equal(isAllowedOrigin(SITE), true);
  assert.equal(isAllowedOrigin('https://evil.example'), false);
});

test('summary queries exclude non-public visitor classes', () => {
  const queries = publicSummaryQueries();
  assert.ok(queries.every((query) => query.includes("visitor_class = 'visitor'")));
  assert.ok(queries.some((query) => query.includes('COUNT(DISTINCT') && query.includes('session_hash')));
});

function fakeEnv({ results = [] } = {}) {
  const calls = [];
  const statement = {
    bind(...values) { calls.push(values); return this; },
    async all() { return { results }; },
    async run() { return { success: true }; },
  };
  return {
    calls,
    env: {
      ANALYTICS_DB: { prepare() { return statement; } },
      ANALYTICS_RATE_LIMITER: { async limit() { return { success: true }; } },
    },
  };
}

test('POST stores a validated event without an IP and returns accepted', async () => {
  const { env, calls } = fakeEnv();
  const response = await worker.fetch(new Request('https://api.example/events', {
    method: 'POST', headers: { Origin: SITE, 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'click', page: '/', action: 'Open projects', source: 'direct', visitorClass: 'visitor', sessionId: 'b'.repeat(32) }),
  }), env);
  assert.equal(response.status, 202);
  assert.equal(calls[0][0], 'click');
  assert.equal(calls[0][1], '/');
  assert.equal(calls[0][2], 'Open projects');
  assert.equal(calls[0][3], 'direct');
  assert.equal(calls[0][4], 'visitor');
  assert.match(calls[0][5], /^[a-f0-9]{64}$/);
});

test('POST rejects another origin and does not write', async () => {
  const { env, calls } = fakeEnv();
  const response = await worker.fetch(new Request('https://api.example/events', {
    method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'page_view', page: '/', visitorClass: 'visitor', sessionId: 'a'.repeat(32) }),
  }), env);
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test('GET summary returns aggregate sections and excludes raw events', async () => {
  const results = [
    [{ events: 4, pageViews: 3, clicks: 1, uniqueSessions: 2 }],
    [{ page: '/', count: 3 }], [{ action: 'Open projects', count: 1 }],
    [{ source: 'direct', count: 3 }], [{ day: '2026-11-25', count: 4 }],
  ];
  let index = 0;
  const env = { ANALYTICS_DB: { prepare() { return { async all() { return { results: results[index++] }; } }; } } };
  const response = await worker.fetch(new Request('https://api.example/summary', { headers: { Origin: SITE } }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { totals: results[0][0], topPages: results[1], topActions: results[2], referrers: results[3], dailyCounts: results[4] });
});
