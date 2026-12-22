CREATE TABLE IF NOT EXISTS email_state (
  name TEXT PRIMARY KEY, verified INTEGER, alerts INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS email_links (
  token TEXT PRIMARY KEY, name TEXT, purpose TEXT, expires INTEGER, created INTEGER
);
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY, recipient TEXT, subject TEXT, body TEXT, purpose TEXT,
  created INTEGER, expires INTEGER, attempts INTEGER DEFAULT 0, nextTry INTEGER DEFAULT 0,
  local INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS email_limits (name TEXT PRIMARY KEY, attempts INTEGER, untilTime INTEGER);
CREATE INDEX IF NOT EXISTS email_target ON email_links(name,purpose,created);
CREATE INDEX IF NOT EXISTS queued_mail ON outbox(local,nextTry);
