// Only for synchronous readers. Writers must always load a fresh copy inside BEGIN IMMEDIATE.
export function marketReader(db) {
  const version = db.prepare("PRAGMA data_version");
  const changes = db.prepare("SELECT total_changes() AS n");
  const query = db.prepare("SELECT data FROM market WHERE id=1");
  let last, snapshot;
  return () => {
    const stamp = version.get().data_version + ":" + changes.get().n;
    if (last !== stamp) {
      snapshot = JSON.parse(query.get().data);
      last = stamp;
    }
    return snapshot;
  };
}
