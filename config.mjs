import path from "node:path";
import os from "node:os";

export function configuration(env = process.env) {
  const mode = env.NODE_ENV || "development";
  if (!["development","test","preview","staging","production"].includes(mode))
    throw Error("Unknown NODE_ENV");
  const production = ["production","preview","staging"].includes(mode);
  const liveQris = env.SILKPORT_LOCAL_QRIS === "1";
  if (liveQris && mode !== "development") throw Error("Local QRIS requires development mode");
  const simulation = !liveQris && !["production","staging"].includes(mode);
  const port = Number(env.PORT || 3001);
  const host = env.HOST || "127.0.0.1";
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Invalid PORT");
  if (!["127.0.0.1", "0.0.0.0", "localhost"].includes(host))
    throw Error("HOST must be 127.0.0.1, localhost or 0.0.0.0");
  const dir = path.resolve(
    env.SILKPORT_DATA ||
      path.join(env.LOCALAPPDATA || os.homedir(), "SilkPortMarket"),
  );
  const relative = path.relative(import.meta.dirname, dir);
  if (
    production &&
    (!env.SILKPORT_DATA ||
      !path.isAbsolute(env.SILKPORT_DATA) ||
      !(relative.startsWith(".." + path.sep) || path.isAbsolute(relative)))
  )
    throw Error(
      "Production requires SILKPORT_DATA on persistent storage outside the project",
    );
  const configured = env.SILKPORT_SITE_URL?.trim();
  let site;
  if (configured) {
    let url;
    try {
      url = new URL(configured);
    } catch {
      throw Error("Invalid SILKPORT_SITE_URL");
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    )
      throw Error(
        "SILKPORT_SITE_URL must be an origin without credentials or path",
      );
    site = url.origin;
  }
  if (production && !site?.startsWith("https://"))
    throw Error("Production requires an HTTPS SILKPORT_SITE_URL");
  if (
    Boolean(env.SILKPORT_SMTP_URL) !== Boolean(env.SILKPORT_MAIL_FROM) ||
    (env.SILKPORT_SMTP_URL && !site)
  )
    throw Error(
      "Configure SILKPORT_SMTP_URL, SILKPORT_MAIL_FROM and SILKPORT_SITE_URL together",
    );
  if (env.SILKPORT_SMTP_URL && !/^smtps?:\/\//.test(env.SILKPORT_SMTP_URL))
    throw Error("Invalid SILKPORT_SMTP_URL");
  if (production && env.SILKPORT_SMTP_URL) {
    let smtp;
    try {
      smtp = new URL(env.SILKPORT_SMTP_URL);
    } catch {
      throw Error("Invalid SMTP URL");
    }
    if (
      !smtp.hostname ||
      smtp.search ||
      smtp.hash ||
      !["", "/"].includes(smtp.pathname)
    )
      throw Error(
        "Use an SMTP host and port without paths or query parameters",
      );
  }
  const origins = new Map();
  if (!production)
    for (const local of ["127.0.0.1", "localhost"])
      origins.set(local + ":" + port, "http://" + local + ":" + port);
  if (site) origins.set(new URL(site).host, site);
  return { mode, production, port, host, dir: mode === "staging" ? path.join(dir,"staging") : dir, site, origins, simulation, liveQris };
}
