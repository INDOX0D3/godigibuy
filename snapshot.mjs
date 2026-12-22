// Read-only source. Never overwrite an existing snapshot or a live database.
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const [source, target] = process.argv.slice(2);
assert(source && target, "node snapshot.mjs <source.sqlite> <new-directory>");
const folder = path.resolve(target);
const relative = path.relative(import.meta.dirname, folder);
assert(relative.startsWith(".." + path.sep) || path.isAbsolute(relative), "Use a private directory outside the project");
assert(!existsSync(folder), "Destination must be new");
const input = new DatabaseSync(source,{readOnly:true});
const start = performance.now();
try {
  assert.equal(input.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
  assert(input.prepare("SELECT id FROM market WHERE id=1").get());
  mkdirSync(folder,{mode:0o700});
  const file = path.join(folder,"market.sqlite");
  input.prepare("VACUUM INTO ?").run(file);
  chmodSync(file,0o600);
  const copy=new DatabaseSync(file,{readOnly:true});
  try {
    assert.equal(copy.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
    assert.equal(copy.prepare("PRAGMA foreign_key_check").all().length,0);
    const data=JSON.parse(copy.prepare("SELECT data FROM market WHERE id=1").get().data);
    for (const table of ["rooms","products","logs"]) assert(Array.isArray(data[table]));
    console.log("Snapshot verified",Math.round(performance.now()-start),"ms");
  } finally {copy.close()}
} finally {input.close()}
