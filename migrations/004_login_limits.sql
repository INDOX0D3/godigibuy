CREATE TABLE login_limits (
  identity_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL CHECK(attempts > 0),
  expires INTEGER NOT NULL
);
CREATE INDEX login_limit_expiry ON login_limits(expires);
