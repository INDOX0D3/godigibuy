import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";

export function migrate(
  db,
  folder = path.join(import.meta.dirname, "migrations"),
) {
  const names = fs
    .readdirSync(folder)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  if (!names.length) throw Error("Missing database migrations");
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at INTEGER NOT NULL
    )`);
    const history = db
      .prepare("SELECT * FROM schema_migrations ORDER BY version")
      .all();
    if (history.length > names.length)
      throw Error("Database newer than application");
    for (const [index, name] of names.entries()) {
      const version = index + 1;
      if (!name.startsWith(String(version).padStart(3, "0") + "_"))
        throw Error("Migration sequence invalid at " + name);
      const sql = fs
        .readFileSync(path.join(folder, name), "utf8")
        .replace(/\r\n/g, "\n");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const previous = history[index];
      if (previous) {
        if (
          previous.version !== version ||
          previous.name !== name ||
          previous.checksum !== checksum
        )
          throw Error("Applied migration changed: " + name);
        continue;
      }
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations VALUES (?,?,?,?)").run(
        version,
        name,
        checksum,
        Date.now(),
      );
    }
    db.exec("COMMIT");
    return names.length - history.length;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

export function openDatabase(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(dir, "market.sqlite"));
  try {
    db.exec("PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL;");
    const count = migrate(db);
    if (count) console.error("SQLite migrations applied:", count);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
