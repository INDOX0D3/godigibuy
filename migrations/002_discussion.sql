CREATE TABLE IF NOT EXISTS discussion_seen(name TEXT PRIMARY KEY, message TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS discussion_time ON discussion(json_extract(data, '$.t'));
