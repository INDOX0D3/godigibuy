import { request } from "node:http";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./database.mjs";
import { configuration } from "./config.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "silkport-deploy-"));
const env = {
  ...process.env,
  NODE_ENV: "production", SILKPORT_LOCAL_QRIS:"0", AUTOGOPAY_API_KEY:"",
  HOST: "127.0.0.1",
  PORT: String(40000 + Math.floor(Math.random() * 15000)),
  SILKPORT_DATA: root,
  SILKPORT_SITE_URL: "https://market.invalid",
  SILKPORT_ADMIN_NAME: "bootstrap",
  SILKPORT_ADMIN_PASSWORD: randomBytes(24).toString("hex"),
  SILKPORT_SMTP_URL: "smtps://mail.invalid",
  SILKPORT_MAIL_FROM: "test@market.invalid",
};
function run(...args) {
  execFileSync(process.execPath, args, {
    env,
    timeout: 10000,
    windowsHide: true,
  });
}
try {
  // Every module the server imports statically must be in the runtime image.
  const copied = new Set(fs.readFileSync("Dockerfile", "utf8")
    .split("\n").filter(line => /^COPY (?!--from)/.test(line))
    .flatMap(line => line.split(/\s+/)));
  const modules = ["server.mjs", "healthcheck.mjs"];
  for (const file of modules) {
    assert.ok(copied.has(file), "Dockerfile does not copy " + file);
    // .dockerignore is an allowlist; root .js files are covered by !/*.js.
    if (file.endsWith(".mjs"))
      assert.ok(fs.readFileSync(".dockerignore", "utf8").split(/\r?\n/).includes("!" + file),
        ".dockerignore excludes " + file);
    for (const [, name] of fs.readFileSync(file, "utf8").matchAll(/\bfrom\s+["']\.\/([^"']+)["']/g))
      if (!modules.includes(name)) modules.push(name);
  }
  assert.throws(() =>
    configuration({ ...env, SILKPORT_SITE_URL: "http://market.invalid" }),
  );
  assert.throws(() => configuration({ ...env, SILKPORT_DATA: process.cwd() }));
  for (const mode of ["production","staging"]) {
    const options = {...env,NODE_ENV:mode};
    assert.equal(configuration(options).simulation,false);
    assert.throws(()=>configuration({...options,SILKPORT_LOCAL_QRIS:"1"}));
  }
  assert.notEqual(configuration(env).dir,configuration({...env,NODE_ENV:"staging"}).dir);
  assert.throws(()=>configuration({...env,NODE_ENV:"prodution"}));
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE market(id INTEGER PRIMARY KEY, data TEXT NOT NULL); INSERT INTO market VALUES(1,'old')",
  );
  const folder = path.join(root, "scripts");
  fs.cpSync("migrations", folder, { recursive: true });
  const count = migrate(db, folder);
  assert.ok(count > 0);
  assert.equal(migrate(db, folder), 0);
  assert.equal(db.prepare("SELECT data FROM market").get().data, "old");
  fs.writeFileSync(
    path.join(folder, String(count + 1).padStart(3, "0") + "_fail.sql"),
    "DELETE FROM market; INSERT INTO missing VALUES(1);",
  );
  assert.throws(() => migrate(db, folder), /missing/);
  assert.equal(db.prepare("SELECT data FROM market").get().data, "old");
  fs.appendFileSync(path.join(folder, "001_market.sql"), "\n-- changed");
  assert.throws(() => migrate(db, folder), /changed/);
  db.close();
  run("server.mjs", "--migrate");
  const check = new DatabaseSync(path.join(root, "market.sqlite"));
  assert.equal(check.prepare("SELECT count(*) AS n FROM users").get().n, 0);
  check.close();
  run("server.mjs", "--init");
  const bootstrapPassword = env.SILKPORT_ADMIN_PASSWORD;
  const seed = new DatabaseSync(path.join(root, "market.sqlite"));
  seed.exec(
    "INSERT INTO users SELECT 'buyer_test',null,'buyer',salt,hash FROM users WHERE role='admin'",
  );
  seed.close();
  delete env.SILKPORT_ADMIN_PASSWORD;
  delete env.SILKPORT_ADMIN_NAME;
  const server = spawn(process.execPath, ["server.mjs"], {
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exit = once(server, "exit");
  try {
    await Promise.race([
      once(server.stdout, "data", { signal: AbortSignal.timeout(10000) }),
      exit.then(() => {
        throw Error("Server failed to start");
      }),
    ]);
    run("healthcheck.mjs");
    let cookie = "";
    async function api(path, body) {
      return new Promise((resolve, reject) => {
        const req = request(
          {
            hostname: env.HOST,
            port: env.PORT,
            path,
            method: body ? "POST" : "GET",
            headers: {
              Host: "market.invalid",
              Origin: env.SILKPORT_SITE_URL,
              "Content-Type": "application/json",
              Cookie: cookie,
            },
          },
          (res) => {
            let text = "";
            res.on("data", (chunk) => (text += chunk));
            res.on("end", () =>
              resolve({
                status: res.statusCode,
                headers: res.headers,
                body: JSON.parse(text),
              }),
            );
          },
        );
        req.on("error", reject);
        req.end(body ? JSON.stringify(body) : undefined);
      });
    }
    const login = await api("/api/login", {
      name: "buyer_test",
      password: bootstrapPassword,
    });
    assert.equal(login.status, 200);
    cookie = login.headers["set-cookie"][0].split(";")[0];
    assert.match(login.headers["set-cookie"][0], /Secure/);
    const header = login.headers["set-cookie"][0];
    assert.match(header,/HttpOnly/);
    assert.match(header,/SameSite=Strict/);
    assert.equal(login.headers["x-frame-options"],"DENY");
    assert.equal(login.headers["x-content-type-options"],"nosniff");
    assert.match(login.headers["content-security-policy"],/frame-ancestors 'none'/);
    assert.equal(login.headers["cache-control"],"no-store");
    const before = (await api("/api")).body;
    assert.equal(before.simulation, false);
    assert.equal(before.products.length, 0);
    for (const [action, payload] of [
      ["topup", { amount: 5000 }],
      ["order", { method: "QRIS" }],
      ["order", { method: "Saldo", custom: true }],
    ]) {
      const result = await api("/api", {
        action,
        payload,
        version: before.version,
      });
      assert.equal(result.status, 503);
    }
    const after = (await api("/api")).body;
    assert.equal(after.version, before.version);
    assert.equal(after.topups.length + after.rooms.length, 0);
    console.log("Production rejects simulated payments and top ups");
  } finally {
    server.kill();
    await exit;
  }
  console.log("Migration, rollback, production restart and health probe OK");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
