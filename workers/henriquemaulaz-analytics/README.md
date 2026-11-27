# Privacy-first analytics worker

Separate Cloudflare Worker and D1 database for the portfolio at `https://henriquemaulaz.neocities.org`.

## Data contract

- `POST /events` accepts only requests with the exact portfolio `Origin`.
- Events are limited to `page_view` and `click`; pages, sources, actions, visitor classes, and session IDs are validated.
- No IP address, user-agent, full referrer URL, cookies, or raw session ID is stored. The Worker stores a SHA-256 session hash with a 30-minute expiry for aggregate unique-session counts.
- Public `/summary` returns only aggregate totals, top pages/actions/referrers, and recent daily counts. It filters to `visitor`; tester, owner, and Hermes traffic is never public.
- The browser client persists tester mode only in local storage and keeps the session ID in session storage. Analytics failures never block navigation or controls.

The Wrangler file intentionally contains placeholders for the D1 and rate-limit namespace IDs. Create those resources and replace the placeholders only as part of an approved deployment; this repository change does not deploy anything.

Apply the schema with `npx wrangler d1 execute henriquemaulaz-analytics --local --file schema.sql` during local development. Before publishing the site, define `window.HENRIQUEMAULAZ_ANALYTICS_URL` before `/analytics.mjs` with the verified Worker URL. It is intentionally unset in this source tree so the static site does not send requests to an unverified endpoint.
