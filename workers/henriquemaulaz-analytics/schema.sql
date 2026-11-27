CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event TEXT NOT NULL CHECK (event IN ('page_view', 'click')),
  page TEXT NOT NULL,
  action TEXT,
  source TEXT NOT NULL,
  visitor_class TEXT NOT NULL CHECK (visitor_class IN ('visitor', 'tester', 'owner', 'hermes')),
  session_hash TEXT NOT NULL,
  occurred_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS events_public_page_idx ON events(visitor_class, page, occurred_at);
CREATE INDEX IF NOT EXISTS events_public_action_idx ON events(visitor_class, event, action, occurred_at);
CREATE INDEX IF NOT EXISTS events_session_expiry_idx ON events(visitor_class, expires_at, session_hash);
