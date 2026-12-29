import http from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdtempSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const test = process.argv.includes("--test");
const password = randomBytes(12).toString("base64url");
const token = Buffer.from(
  "Basic " + Buffer.from("teman:" + password).toString("base64"),
);
let tunnel,
  backend,
  site,
  ready = false;
const gate = http.createServer((req, res) => {
  const auth = Buffer.from(req.headers.authorization || "");
  if (!ready || req.headers.host !== site.host) return res.writeHead(503).end();
  if (auth.length !== token.length || !timingSafeEqual(auth, token))
    return res
      .writeHead(401, {
        "WWW-Authenticate": 'Basic realm="GoDigiBuy Demo"',
        "Cache-Control": "no-store",
      })
      .end();
  const headers = { ...req.headers };
  delete headers.authorization;
  const upstream = http.request(
    { hostname: "127.0.0.1", port, method: req.method, path: req.url, headers },
    (response) => {
      res.writeHead(response.statusCode, {
        ...response.headers,
        "cache-control": "private, no-store",
      });
      response.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.pipe(upstream);
});
function stop(code = 0) {
  ready = false;
  gate.close();
  gate.closeAllConnections();
  tunnel?.kill();
  backend?.kill();
  process.exit(code);
}
for (const event of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.once(event, () => stop());
function watch(child) {
  child.once("error", (err) => {
    console.error(err.message);
    stop(1);
  });
  child.once("exit", () => {
    console.error("Sesi berhenti.");
    stop(1);
  });
  return child;
}
const listen = async (server) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
};
const local = "http://127.0.0.1:" + (await listen(gate));
const reserve = http.createServer();
const port = await listen(reserve);
const timeout = setTimeout(() => {
  console.error("Gagal memulai sesi.");
  stop(1);
}, 60000);
try {
  if (test) site = new URL("https://preview.invalid");
  else {
    const exe = path.join(os.homedir(), "Downloads", "cloudflared.exe");
    tunnel = watch(
      spawn(
        existsSync(exe) ? exe : "cloudflared",
        ["tunnel", "--no-autoupdate", "--protocol", "http2", "--url", local],
        { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
      ),
    );
    site = await new Promise((resolve) => {
      let log = "";
      tunnel.stderr.on("data", (chunk) => {
        log = (log + chunk).slice(-4096);
        const link = log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/);
        if (link) resolve(new URL(link[0]));
      });
    });
  }
  const dir = mkdtempSync(path.join(os.tmpdir(), "silkport-demo-"));
  reserve.close();
  backend = watch(
    spawn(process.execPath, ["server.mjs"], {
      windowsHide: true,
      cwd: import.meta.dirname,
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: String(port),
        NODE_ENV: "preview",
        SILKPORT_DATA: dir,
        SILKPORT_EMPTY: "1",
        SILKPORT_SITE_URL: site.origin,
        SILKPORT_SMTP_URL: "",
        SILKPORT_MAIL_FROM: "",
        SILKPORT_ADMIN_NAME: "demo_admin",
        SILKPORT_ADMIN_PASSWORD: randomBytes(32).toString("hex"),
      },
    }),
  );
  await once(backend.stdout, "data");
  ready = true;
  function check(auth) {
    return new Promise((resolve, reject) => {
      http
        .get(
          local + "/healthz",
          { headers: { Host: site.host, Authorization: auth } },
          (response) => {
            response.resume();
            resolve(response.statusCode);
          },
        )
        .on("error", reject);
    });
  }
  if ((await check("")) !== 401 || (await check(token.toString())) !== 200)
    throw Error("Pemeriksaan akses gagal");
  clearTimeout(timeout);
  if (test) {
    console.log("Local preview gate OK (401 / 200)");
    stop();
  }
  console.log(
    "Link:",
    site.origin,
    "\nUsername: teman\nPassword:",
    password,
    "\nGunakan data fiktif. Ctrl+C untuk berhenti. Otomatis berhenti dalam 2 jam.\nData demo:",
    dir,
  );
  setTimeout(() => stop(), 7200000);
} catch (error) {
  console.error(error.message);
  stop(1);
}
