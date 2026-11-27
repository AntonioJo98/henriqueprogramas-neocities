import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getVisitorClass,
  getOrCreateSessionId,
  buildEvent,
} from '../site/analytics.mjs';

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('visitor query marks owner and hermes traffic', () => {
  assert.equal(getVisitorClass(new URL('https://henriquemaulaz.neocities.org/?visitor=owner'), storage()), 'owner');
  assert.equal(getVisitorClass(new URL('https://henriquemaulaz.neocities.org/?visitor=hermes'), storage()), 'hermes');
});

test('tester mode persists locally without affecting ordinary visitors', () => {
  const local = storage();
  assert.equal(getVisitorClass(new URL('https://example.test/?visitor=tester'), local), 'tester');
  assert.equal(local.getItem('henrique_analytics_tester'), '1');
  assert.equal(getVisitorClass(new URL('https://example.test/'), local), 'tester');
  assert.equal(getVisitorClass(new URL('https://example.test/'), storage()), 'visitor');
});

test('session ID is stable in session storage and event payload has no IP fields', () => {
  const session = storage();
  const first = getOrCreateSessionId(session);
  assert.match(first, /^[a-f0-9-]{32,36}$/);
  assert.equal(getOrCreateSessionId(session), first);
  assert.deepEqual(buildEvent({ event: 'page_view', page: '/', source: 'direct', visitorClass: 'visitor', sessionId: first }), {
    event: 'page_view', page: '/', source: 'direct', visitorClass: 'visitor', sessionId: first,
  });
});
