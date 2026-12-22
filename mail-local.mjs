import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import path from "node:path";
const dir = process.env.SILKPORT_DATA ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), "SilkPortMarket");
const db = new DatabaseSync(path.join(dir, "market.sqlite"), { readOnly: true });
const address = process.argv[2]?.toLowerCase();
if (!address) {
  console.log("Gunakan npm run mail:local -- alamat@email.test untuk melihat email uji milikmu.");
} else {
  const rows = db.prepare("SELECT subject,body,created FROM outbox WHERE local=1 AND recipient=? AND expires>? ORDER BY id DESC LIMIT 10").all(address, Date.now());
  for (const row of rows)
    console.log(new Date(row.created).toLocaleString("id-ID"), row.subject, "\n" + row.body + "\n");
  if (!rows.length) console.log("Tidak ada email uji aktif untuk alamat ini.");
}
db.close();
