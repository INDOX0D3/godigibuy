import { mkdtempSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (!process.stdout.isTTY || process.env.NODE_ENV === "production")
  throw Error("Jalankan demo di terminal lokal interaktif.");

const dir = mkdtempSync(join(tmpdir(), "silkport-beta-"));
const password = randomBytes(18).toString("base64url");
Object.assign(process.env, {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: "3012",
  SILKPORT_DATA: dir,
  SILKPORT_EMPTY: "1",
  SILKPORT_ADMIN_NAME: "beta_admin",
  SILKPORT_ADMIN_PASSWORD: password,
  SILKPORT_SMTP_URL: "",
  SILKPORT_MAIL_FROM: "",
  SILKPORT_SITE_URL: "",
});
await import("./server.mjs");
console.log("Sesi uji lokal. Gunakan data fiktif. Ctrl+C untuk berhenti.");
console.log("Folder data uji", dir);
console.log("Admin demo", process.env.SILKPORT_ADMIN_NAME);
console.log("Password acak sesi ini", password);
