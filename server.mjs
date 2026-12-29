import { marketReader } from "./read-model.mjs";
import { validMedia } from "./media.mjs";
import { createHash } from "node:crypto";
import { defaults } from "./limits.js";
import { validInfo, shopStatus, warnShops, reputation } from "./shopHours.js";
import { due, settleDeliveries } from "./orders.js";
import express from "express";
import { openDatabase } from "./database.mjs";
import { configuration } from "./config.mjs";
import {
  randomBytes,
  randomInt,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { initial } from "./seed.js";
import { setupMail } from "./account-mail.mjs";
import { activity, orderNotice } from "./activity.mjs";
import {
  buyers as legacyBuyers,
  sellers as stores,
  me as legacyBuyer,
  username,
} from "./accounts.js";
import { bankNames } from "./bankDirectory.js";
import { payoutError, sellerFunds, withdrawalQuote, minimumWithdrawal, withdrawalFee, transferAmount } from "./payout.js";
import { applyAction, availableFunds, check, clean } from "./transactions.js";

const { port, host, dir, production, site, origins, liveQris, simulation } = configuration();
if (liveQris && (production || host !== "127.0.0.1" || (site && site !== "http://127.0.0.1:" + port) || !process.env.AUTOGOPAY_API_KEY?.trim()))
  throw Error("QRIS lokal memerlukan loopback dan API key.");

const root = import.meta.dirname;
const db = openDatabase(liveQris ? path.join(dir, "qris-live") : dir);
const gateway = liveQris ? await import("./local-qris.mjs") : null;
if (process.argv.includes("--migrate")) {
  console.log("Schema version:", db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get().v);
  db.close();
  process.exit(0);
}
const query = (sql) => db.prepare(sql);
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const load = () =>
  JSON.parse(query("SELECT data FROM market WHERE id=1").get().data);
function persist(d) {
  d.version++;
  query("INSERT OR REPLACE INTO market VALUES(1,?)").run(JSON.stringify(d));
}
const accounts = () =>
  query("SELECT name,role FROM users ORDER BY rowid").all();
const addUser = (name, email, role, salt, hash) =>
  query("INSERT INTO users VALUES(?,?,?,?,?)").run(
    name,
    email,
    role,
    salt,
    hash,
  );
function passwordHash(password, salt) {
  return scryptSync(password, salt, 64).toString("hex");
}
function credentials(password) {
  check(
    typeof password === "string" &&
      password.trim().length >= 8 &&
      password.length <= 128,
    "Password harus 8–128 karakter.",
  );
  const salt = randomBytes(16).toString("hex");
  return [salt, passwordHash(password, salt)];
}
function validateRegistration(input, role, ignoreEmail = null) {
  const existing = role === "seller" && stores.includes(input.store);
  const name = existing ? input.store : clean(input.name, 32),
    email = clean(input.email, 254).toLowerCase();
  check(
    existing || /^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,31}$/.test(name),
    "Username harus 3–32 karakter, diawali huruf atau angka.",
  );
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Email tidak valid.");
  const pendingNames = ignoreEmail
    ? query("SELECT name FROM pending_registrations WHERE email<>? AND expires>?").all(ignoreEmail, Date.now()).map(r => r.name)
    : query("SELECT name FROM pending_registrations WHERE expires>?").all(Date.now()).map(r => r.name);
  check(
    ![
      ...accounts().map((a) => a.name),
      ...pendingNames,
      ...(existing ? [] : stores),
      ...legacyBuyers,
      "admin",
      ...Object.getOwnPropertyNames(Object.prototype),
    ].some((s) => username(s) === username(name)),
    "Username sudah digunakan.",
  );
  check(
    !query("SELECT 1 FROM users WHERE email=?").get(email),
    "Email sudah digunakan.",
  );
  return { name, email };
}
function register(input, role) {
  const { name, email } = validateRegistration(input, role);
  addUser(name, email, role, ...credentials(input.password));
  return { name, role };
}
const otpHash = (email, code) => createHash("sha256").update(email + ":" + code).digest("hex");
const generateOtp = () => String(randomInt(0, 1000000)).padStart(6, "0");
transaction(() => {
  if (!query("SELECT 1 FROM market").get()) {
    const file = path.join(root, ".market.json");
    const d =
      !liveQris && !production && fs.existsSync(file) && !process.env.SILKPORT_EMPTY
        ? JSON.parse(fs.readFileSync(file))
        : structuredClone(initial);
    
    for (const r of d.rooms) {
      r.buyer ??= legacyBuyer;
      if (r.status === "Sengketa") r.status = "Dispute";
    }
    for (const a of d.sellerRecords || [])
      addUser(a.name, a.email, "seller", a.salt, a.hash);
    delete d.sellerRecords;
    delete d.addedSellers;
    delete d.payouts;
    d.topups ??= [];
    d.bankRecords ??= {};
    d.sellerActivity ??= {};
    d.version = 0;
    d.platformPercent ??= defaults.platformPercent;
    d.esc ??= defaults.esc;
    d.simulation = simulation;
    if (!simulation) d.products = [];
    if (liveQris) gateway.importLocal(db, dir, d);
    const history = path.join(root, ".discussion.jsonl");
    if (!liveQris && !production && !process.env.SILKPORT_EMPTY && fs.existsSync(history))
      for (const line of fs
        .readFileSync(history, "utf8")
        .split(/\r?\n/)
        .filter(Boolean))
        query("INSERT INTO discussion VALUES(?,?)").run(randomUUID(), line);
    persist(d);
  }
  const stored = load();
  if (stored.simulation != null && stored.simulation !== simulation)
    throw Error("Use separate databases for production and simulation");
  if (stored.simulation == null) {
    if (!simulation && (stored.topups?.length || stored.rooms.some(r=>r.price) || stored.adjustments?.length || stored.withdraw?.length))
      throw Error("Use a clean production database. Reconcile legacy payments separately.");
    stored.simulation = simulation;
    persist(stored);
  }
  if (!query("SELECT 1 FROM users WHERE role='admin'").get()) {
    const secret = process.env.SILKPORT_ADMIN_PASSWORD;
    if (production && secret && secret.trim().length < 16) throw Error("Bootstrap password requires 16 characters");
    if (!secret)
      throw Error("Set SILKPORT_ADMIN_PASSWORD untuk inisialisasi pertama.");
    const adminName = process.env.SILKPORT_ADMIN_NAME || (production ? "" : "cawlye");
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,31}$/.test(adminName))
      throw Error("Set SILKPORT_ADMIN_NAME to a valid username");
    addUser(adminName, null, "admin", ...credentials(secret));
  }
});
delete process.env.SILKPORT_ADMIN_PASSWORD;
if (process.argv.includes("--init")) {
  db.close();
  process.exit(0);
}
const publicMessageLifetime = 7 * 24 * 60 * 60 * 1000;
function pendingDiscussion(name) {
  if (!name) return null;
  const last = query(`SELECT id FROM discussion WHERE json_extract(data,'$.who') != ?
    AND json_extract(data,'$.t') > ? ORDER BY rowid DESC LIMIT 1`).get(name, Date.now() - publicMessageLifetime);
  if (!last || query("SELECT 1 FROM discussion_seen WHERE name=? AND message=?").get(name, last.id)) return null;
  return last.id;
}
const deleteExpired = query(
  "DELETE FROM discussion WHERE json_extract(data, '$.t') <= ?",
);
const oldestDiscussion = query(
  "SELECT min(json_extract(data, '$.t')) AS t FROM discussion",
);
function purgeDiscussion() {
  const cutoff = Date.now() - publicMessageLifetime;
  const oldest = oldestDiscussion.get().t;
  if (oldest != null && oldest <= cutoff) deleteExpired.run(cutoff);
}
purgeDiscussion();
setInterval(() => {
  try {
    purgeDiscussion();
  } catch (err) {
    console.error("Discussion cleanup failed", err.message);
  }
}, 60000).unref();
const sessions = new Map();
function session(req, res, user) {
  if (req.sid) sessions.delete(req.sid);
  const sid = randomBytes(32).toString("hex");
  sessions.set(sid, { user, expires: Date.now() + 43200000 });
  res.cookie("sp_session", sid, {
    secure: production,
    httpOnly: true,
    sameSite: "strict",
    maxAge: 43200000,
    path: "/",
  });
}
setInterval(() => {
  for (const [key, value] of sessions) if (value.expires < Date.now()) sessions.delete(key);
  try { query("DELETE FROM login_limits WHERE expires < ?").run(Date.now()); }
  catch { console.warn("Penjadwalan ulang pembersihan batas login."); }
}, 60000).unref();
const generalLifetime = 14 * 86400000;
function expiredGeneral(r, cutoff) {
  return !r.price && r.status === "Chat" &&
    (r.messages.length ? r.messages.some(m => m.t <= cutoff) : r.id <= cutoff);
}
function pruneGeneral(state, cutoff) {
  let changed = false;
  const attachments = new Set();
  state.rooms = state.rooms.filter(r => {
    if (!expiredGeneral(r, cutoff)) return true;
    changed = true;
    r.messages = r.messages.filter(m => {
      if (!(m.t <= cutoff)) return true;
      if (m.url) attachments.add(m.url);
      return false;
    });
    return r.messages.length > 0;
  });
  if (attachments.size) {
    for (const url of Object.values(state.shopPhotos || {})) attachments.delete(url);
    for (const p of state.products) attachments.delete(p.photo);
    for (const r of state.rooms) {
      attachments.delete(r.delivery?.url);
      for (const m of r.messages) attachments.delete(m.url);
    }
    const remove = query("DELETE FROM files WHERE id=?");
    for (const url of attachments) {
      if (url.startsWith("/api/file/")) remove.run(url.slice("/api/file/".length));
    }
  }
  return changed;
}
const readMarket = marketReader(db);
function currentMarket(readOnly = false) {
  const snapshot = readOnly ? readMarket() : load(),
    now = Date.now(), cutoff = now - generalLifetime;
  if (!snapshot.rooms.some((r) => due(r, now) || expiredGeneral(r, cutoff))) return snapshot;
  return transaction(() => {
    const state = load();
    const pruned = pruneGeneral(state, cutoff);
    const settling = state.rooms.filter(r => due(r, now));
    if (settleDeliveries(state, now) || pruned) persist(state);
    for (const r of settling) orderNotice(mail, r, "Pesanan selesai otomatis");
    return state;
  });
}
setInterval(() => {
  try {
    const market = currentMarket();
    transaction(() => {
      if (warnShops(market, mail)) query("UPDATE market SET data=? WHERE id=1").run(JSON.stringify(market));
    });
  } catch (err) {
    console.error("Market maintenance failed", err.message);
  }
}, 30000).unref();
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  const name = req.headers.host?.toLowerCase() || "";
  // Cloudflare quick tunnel: alamat acak. Ditutup saat QRIS asli aktif.
  const origin =
    origins.get(name) ||
    (!liveQris && /^[a-z0-9-]+\.trycloudflare\.com$/.test(name)
      ? "https://" + name
      : undefined);
  if (
    !origin ||
    (!["GET", "HEAD"].includes(req.method) &&
      (req.headers.origin !== origin ||
        !req.is("application/json")))
  )
    return res.sendStatus(403);
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "no-referrer");
  res.set("X-Frame-Options", "DENY");
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  next();
});
app.get("/healthz", (req, res) => {
  if (!query("SELECT 1 FROM market WHERE id=1").get()) return res.sendStatus(503);
  res.set("Cache-Control", "no-store").json({ ok: true });
});
app.use(
  "/api",
  express.json({ limit: "8mb", strict: false }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    req.sid = req.headers.cookie?.match(
      /(?:^|;\s*)sp_session=([0-9a-f]{64})/,
    )?.[1];
    const current = sessions.get(req.sid);
    req.data = currentMarket(req.method === "GET" && req.originalUrl === "/api");
    if (
      current?.expires > Date.now() &&
      !req.data.blocked.includes(current.user.name)
    )
      req.user = current.user;
    next();
  },
);
const mail = setupMail({ app, db, query, port, sessions, transaction, credentials, passwordHash, persist });
function touchSeller(name) {
  transaction(() => {
    const d = load();
    d.sellerActivity[name] = Date.now();
    // Presence alone must not invalidate another user's pending checkout.
    query("UPDATE market SET data=? WHERE id=1").run(JSON.stringify(d));
  });
}
app.post("/api/login", (req, res) => {
  const name = clean(req.body.name, 254).replace(/^@/, "");
  const row = query("SELECT * FROM users WHERE name=? OR email=?").get(
    stores.find((s) => username(s) === username(name)) || name, name);
  const key = createHash("sha256").update((row?.name || name).toLowerCase()).digest("hex");
  const fail = query("SELECT attempts AS count,expires FROM login_limits WHERE identity_hash=?").get(key);
  check(!fail || fail.count < 8 || fail.expires < Date.now(),
    "Terlalu banyak percobaan. Coba lagi dalam satu menit.",429);
  const digest = passwordHash(
    String(req.body.password || "").slice(0, 128),
    row?.salt || "missing",
  );
  if (
    !row ||
    !timingSafeEqual(Buffer.from(digest), Buffer.from(row.hash)) ||
    req.data.blocked.includes(row.name)
  ) {
    const now = Date.now();
    query(`INSERT INTO login_limits VALUES(?,1,?)
      ON CONFLICT(identity_hash) DO UPDATE SET
        attempts=CASE WHEN expires > ? THEN attempts+1 ELSE 1 END,
        expires=excluded.expires`).run(key,now+60000,now);
    return res.status(401).json({
      error: "Akun atau password tidak sesuai, atau akun dinonaktifkan.",
    });
  }
  const user = { name: row.name, role: row.role };
  if (row.role === "seller") touchSeller(row.name);
  if (fail) query("DELETE FROM login_limits WHERE identity_hash=?").run(key);
  session(req, res, user);
  res.json(user);
});
app.post("/api/register", (req, res) => {
  const result = transaction(() => {
    const now = Date.now();
    query("DELETE FROM pending_registrations WHERE expires<=?").run(now);
    const email = clean(req.body.email, 254).toLowerCase();
    const { name } = validateRegistration(req.body, "buyer", email);
    const [salt, hash] = credentials(req.body.password);
    const existing = query("SELECT sent_count, last_sent FROM pending_registrations WHERE email=?").get(email);
    check(
      !existing || existing.last_sent <= now - 60_000,
      "Tunggu satu menit sebelum meminta kode OTP baru.",
      429,
    );
    check(!existing || existing.sent_count < 5, "Terlalu banyak permintaan kode OTP. Coba lagi nanti.", 429);
    const code = generateOtp();
    const expires = now + 10 * 60_000;
    query(`INSERT OR REPLACE INTO pending_registrations(email,name,salt,hash,code_hash,attempts,sent_count,last_sent,expires)
      VALUES(?,?,?,?,?,?,?,?,?)`)
      .run(email, name, salt, hash, otpHash(email, code), 0, (existing?.sent_count || 0) + 1, now, expires);
    mail.sendOtp({ email, name, code, expiresMinutes: 10 });
    return { pending: true, email, expiresIn: 600, resendIn: 60, local: !!mail.local };
  });
  res.json(result);
});
app.post("/api/register/resend", (req, res) => {
  const result = transaction(() => {
    const now = Date.now();
    query("DELETE FROM pending_registrations WHERE expires<=?").run(now);
    const email = clean(req.body.email, 254).toLowerCase();
    const row = query("SELECT * FROM pending_registrations WHERE email=?").get(email);
    check(row, "Sesi pendaftaran sudah kedaluwarsa. Silakan daftar ulang.", 404);
    check(row.last_sent <= now - 60_000, "Tunggu satu menit sebelum mengirim ulang kode OTP.", 429);
    check(row.sent_count < 5, "Batas kirim ulang kode OTP tercapai. Silakan daftar ulang.", 429);
    const code = generateOtp();
    const expires = now + 10 * 60_000;
    query("UPDATE pending_registrations SET code_hash=?, attempts=0, sent_count=sent_count+1, last_sent=?, expires=? WHERE email=?")
      .run(otpHash(email, code), now, expires, email);
    mail.sendOtp({ email, name: row.name, code, expiresMinutes: 10 });
    return { ok: true, email, expiresIn: 600, resendIn: 60, local: !!mail.local };
  });
  res.json(result);
});
app.post("/api/register/verify", (req, res) => {
  const email = clean(req.body.email, 254).toLowerCase();
  const code = clean(req.body.code, 6);
  check(/^\d{6}$/.test(code), "Masukkan 6 digit angka kode OTP.");
  const outcome = transaction(() => {
    const now = Date.now();
    query("DELETE FROM pending_registrations WHERE expires<=?").run(now);
    const row = query("SELECT * FROM pending_registrations WHERE email=?").get(email);
    if (!row) return { status: 400, error: "Pendaftaran tidak ditemukan atau kode OTP kedaluwarsa. Silakan daftar ulang." };
    const matched = timingSafeEqual(Buffer.from(otpHash(email, code)), Buffer.from(row.code_hash));
    if (!matched) {
      const nextAttempts = row.attempts + 1;
      if (nextAttempts >= 5) {
        query("DELETE FROM pending_registrations WHERE email=?").run(email);
        query("DELETE FROM outbox WHERE recipient=? AND purpose='register_otp'").run(email);
        return { status: 429, error: "Terlalu banyak percobaan salah. Silakan daftar ulang untuk kode OTP baru." };
      }
      query("UPDATE pending_registrations SET attempts=? WHERE email=?").run(nextAttempts, email);
      return { status: 400, error: "Kode OTP salah. Sisa percobaan: " + (5 - nextAttempts) + "." };
    }
    check(!query("SELECT 1 FROM users WHERE email=?").get(email), "Email sudah digunakan.");
    check(!accounts().some(a => username(a.name) === username(row.name)), "Username sudah digunakan.");
    addUser(row.name, row.email, "buyer", row.salt, row.hash);
    query("INSERT INTO email_state(name,verified,alerts) VALUES(?,?,1) ON CONFLICT(name) DO UPDATE SET verified=excluded.verified")
      .run(row.name, now);
    query("DELETE FROM pending_registrations WHERE email=?").run(email);
    query("DELETE FROM outbox WHERE recipient=? AND purpose='register_otp'").run(email);
    persist(req.data);
    return { user: { name: row.name, role: "buyer" } };
  });
  check(!outcome.error, outcome.error, outcome.status);
  session(req, res, outcome.user);
  res.json(outcome.user);
});
app.post("/api/logout", (req, res) => {
  sessions.delete(req.sid);
  res.clearCookie("sp_session", { path: "/", secure: production });
  res.json({ ok: true });
});
function withdrawalAccount(d, w) {
  const account = d.bankRecords[w.s];
  if (
    !account ||
    !account.id ||
    account.id !== w.accountId ||
    account.bank !== w.bank ||
    account.number.slice(-4) !== w.last4
  )
    return null;
  return { number: account.number, holder: account.holder };
}
function maskedReviewer(buyer) {
  if (!buyer) return "Pembeli";
  const chars = Array.from(username(buyer).slice(1));
  if (chars.length < 2) return "@***";
  return "@" + chars[0] + "***" + (chars.length > 3 ? chars.at(-1) : "");
}
function presence(d, all) {
  const shops = new Set([...stores, ...all.filter(u=>u.role==="seller").map(u=>u.name)]);
  const now = Date.now();
  return {
    shopStatus:Object.fromEntries([...shops].map(s=>[s,shopStatus(d,s,now)])),
    onlineStores:[...new Set(Array.from(sessions.values())
      .filter(({user:u,expires}) => u.role==="seller" && expires>now &&
        now-d.sellerActivity[u.name]<120000 && !d.blocked.includes(u.name))
      .map(({user:u}) => u.name))]
  };
}
function view(d, user, reloadPreview = false, all = accounts(), live = presence(d,all)) {
  const name = user?.name,
    admin = user?.role === "admin",
    bank = d.bankRecords[name];
  return {
    user: user ? { ...user, ...mail.account(name) } : null,
    localMail: !!mail.local,
    simulation,
    liveQris,
    automaticQris: liveQris,
    withdrawalRules: { minimum:minimumWithdrawal, fee:withdrawalFee },
    qrisCode: liveQris && user?.role === "buyer" ? gateway.previewCode(d, name, 0, reloadPreview) : null,
    payment: liveQris && user?.role === "buyer" ? gateway.visible(d, name) : null,
    promo: admin || (d.promo?.enabled && d.products.some(p => p.id === d.promo.pid && p.status === "Approved" && !d.blocked.includes(p.s))) ? d.promo : undefined,
    verifiedStores: d.verifiedStores || [],
    sellerBadges: d.sellerBadges || {},
    joined: d.joined || {},
    reputation: reputation(d, new Set([...stores,...all.filter(u=>u.role==="seller").map(u=>u.name)])),
    unreadDiscussion: pendingDiscussion(name),
    tickets: user ? (d.tickets || []).filter(ticket => admin || ticket.owner === name) : [],
    version: d.version,
    platformPercent: d.platformPercent,
    esc: d.esc,
    baseSellers: simulation ? stores : stores.filter(s=>all.some(u=>u.role==="seller" && u.name===s)),
    addedSellers: all
      .filter((u) => u.role === "seller" && !stores.includes(u.name))
      .map((u) => u.name),
    unlinkedStores: admin && simulation
      ? stores.filter((s) => !all.some((u) => u.name === s))
      : [],
    directory: admin
      ? query("SELECT u.name,u.role,u.email,e.verified FROM users u LEFT JOIN email_state e ON e.name=u.name WHERE u.role IN ('seller','buyer') ORDER BY u.rowid DESC").all()
          .map(u => ({ ...u, available: availableFunds(d, u) }))
      : undefined,
    adjustments: user && !admin
      ? (d.adjustments || []).filter(x => x.account === name).map(({ account, amount, t }) => ({ account, amount, t }))
      : [],
    buyers: user?.role === "buyer" ? [name] : [],
    shopInfo: d.shopInfo || {},
    ...live,
    shopPhotos: d.shopPhotos || {},
    sellerActivity: d.sellerActivity,
    blocked: admin ? d.blocked : d.blocked.filter(n => !all.some(u => u.role === "buyer" && u.name === n)),
    products: d.products.filter(
      (p) =>
        admin ||
        p.s === name ||
        (p.status === "Approved" && !d.blocked.includes(p.s)),
    ),
    rooms: d.rooms
      .filter((r) => user && (admin ? !!r.price : r.buyer === name || r.s === name))
      .map((r) =>
        admin && r.delivery
          ? { ...r, delivery: { t: r.delivery.t } }
          : r.s === name
            ? { ...r, refundDenial: undefined }
            : r,
      ),
    completed: d.rooms
      .filter((r) => r.status === "Selesai" && r.price > 0 && !r.custom && r.pid)
      .map(({ pid, s, buyer, rating, review, reviewedAt, name, v, completedAt }) => ({
        completedAt,
        pid,
        s,
        rating,
        buyerAlias: maskedReviewer(buyer),
        reviewer: rating ? maskedReviewer(buyer) : undefined,
        review,
        reviewedAt,
        name,
        v,
      })),
    logs: admin ? d.logs : [],
    qrisHistory: admin && liveQris ? (d.qris || []).map(p => ({
      ref:p.ref, transactionId:p.id, orderId:p.order, buyer:p.name,
      type:p.action === "topup" ? "Top up" : p.x.esc ? "Rekber" : "Langsung bayar",
      created:p.time, paidAt:p.paidAt, status:p.status, reason:p.reason,
      base:p.invoice?.base ?? p.x.amount ?? p.x.price, code:p.code, total:p.amount,
    })) : undefined,
    topups: d.topups.filter((x) => x.buyer === name),
    withdraw: admin
      ? d.withdraw.map((w) => ({ ...w, destination: withdrawalAccount(d, w) }))
      : d.withdraw.filter((w) => w.s === name),
    payouts: bank
      ? {
          [name]: {
            bank: bank.bank,
            last4: bank.number.slice(-4),
            holder: bank.holder[0] + "•••",
            id: bank.id,
          },
        }
      : {},
  };
}
const syncIndex = process.argv.indexOf("--sync-qris");
const payments = gateway?.setup({ transaction, load, persist, accounts, mail, port, background:syncIndex < 0 });
if (syncIndex >= 0) {
  try {
    if (!payments) throw Error("QRIS lokal belum aktif.");
    console.log(await payments.sync(process.argv[syncIndex + 1]));
  } finally { db.close(); }
  process.exit(0);
}
// Only skip unchanged projections. Never cache a response body across users.
const revisions = new WeakMap();
app.get("/api", (req, res) => {
  const previous = req.get("X-SilkPort-State");
  const reload = req.get("X-SilkPort-Reload") === "1";
  if (!previous || reload || (liveQris && req.user?.role === "buyer"))
    return res.json(view(req.data, req.user, reload));
  const all = accounts(), live = presence(req.data, all);
  if (!revisions.has(req.data)) revisions.set(req.data, randomUUID());
  const stamp = createHash("sha256").update(JSON.stringify([
    revisions.get(req.data), req.user, live
  ])).digest("base64url");
  res.set("X-SilkPort-State", stamp);
  if (previous === stamp) return res.status(204).end();
  res.json(view(req.data, req.user, false, all, live));
});
app.get("/api/file/:id", (req, res) => {
  const url = "/api/file/" + req.params.id;
  const f = query("SELECT * FROM files WHERE id=?").get(req.params.id);
  const viewer = req.user?.name;
  const state = req.data;
  check(
    f &&
      (f.owner === req.user?.name ||
        Object.values(state.shopPhotos || {}).includes(url) ||
        state.products.some(p => p.photo===url && (req.user?.role==="admin" || p.s===viewer ||
          (p.status==="Approved" && !state.blocked.includes(p.s)))) ||
        (viewer && state.rooms.some(r => {
          const participant = r.s===viewer || r.buyer===viewer;
          return (participant && r.delivery?.url===url) ||
            ((participant || (req.user.role==="admin" && r.price)) && r.messages.some(m=>m.url===url));
        }))),
    "File tidak tersedia.",
    404,
  );
  if (f.mime === "application/pdf") res.attachment("lampiran.pdf");
  res.type(f.mime).send(Buffer.from(f.bytes));
});
app.use("/api", (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: "Silakan masuk kembali." }),
);
if (payments) app.post("/api/qris", async (req,res) => {
  if (req.body?.operation === "reconcile") await payments.retry(req.user, req.body.ref);
  else await payments.manage(req.user, req.body?.ref, req.body?.operation);
  res.json(view(load(), req.user));
});
app.post("/api/recipient", (req,res) => {
  check(req.user.role === "buyer", "Khusus buyer.",403);
  const session = sessions.get(req.sid);
  const now = Date.now();
  if (!session.lookup || session.lookup.until <= now) session.lookup = {until:now+60000,count:0};
  check(++session.lookup.count <= 40, "Tunggu sebentar sebelum mencari lagi.",429);
  const handle = clean(req.body.handle,33).replace(/^@/,"").toLowerCase();
  const u = query("SELECT name,role FROM users WHERE name=?").get(
    stores.find(s => username(s) === "@"+handle) || handle);
  res.json(u && u.name !== req.user.name && ["seller","buyer"].includes(u.role) && !req.data.blocked.includes(u.name)
    ? {name:u.name,role:u.role} : null);
});
app.post("/api/activity", (req, res) => {
  check(req.user.role === "seller");
  touchSeller(req.user.name);
  res.sendStatus(204);
});
app.get("/api/discussion", (req, res) => {
  purgeDiscussion();
  res.json(
    query("SELECT data FROM discussion ORDER BY rowid")
      .all()
      .map((r) => JSON.parse(r.data)),
  );
});
app.post("/api/discussion/seen", (req, res) => {
  if (req.body.id && pendingDiscussion(req.user.name) === req.body.id)
    query("INSERT OR REPLACE INTO discussion_seen VALUES(?,?)").run(req.user.name, req.body.id);
  res.json({ ok: true });
});
app.post("/api/discussion", (req, res) => {
  const m = {
    id: randomUUID(),
    who: req.user.name,
    role: { admin: "Admin", buyer: "Buyer", seller: "Seller" }[req.user.role],
    text: clean(req.body.text, 1000),
    t: Date.now(),
  };
  query("INSERT INTO discussion VALUES(?,?)").run(m.id, JSON.stringify(m));
  res.json(m);
});
app.post("/api/upload", (req, res) => {
  const match =
    typeof req.body === "string" &&
    req.body.match(
      /^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/,
    );
  check(match, "Format tidak didukung.");
  const bytes = Buffer.from(match[2], "base64"),
    id = randomUUID();
  check(validMedia(bytes, match[1]), "Periksa format dan ukuran berkas. Maksimal 5 MB dan 40 megapiksel untuk gambar.");
  query("INSERT INTO files VALUES(?,?,?,?)").run(
    id,
    req.user.name,
    match[1],
    bytes,
  );
  res.json("/api/file/" + id);
});

app.post("/api", async (req, res) => {
  const { name, role } = req.user;
  const { version, action, payload: x } = req.body;
  if (payments && (action === "topup" || (action === "order" && x?.method === "QRIS"))) {
    await payments.create(req.user, version, action, x, req.body.retryRef);
    return res.json(view(load(), req.user));
  }
  const d = transaction(() => {
    const state = load();
    check(
      version === state.version,
      "Data berubah. Coba lagi setelah halaman diperbarui.",
      409,
    );
    const admin = role === "admin",
      seller = role === "seller";
    const users = accounts();

    check(x && typeof x === "object", "Data tidak lengkap.");
    if (!simulation && !liveQris && (action === "topup" || (action === "order" && (x.method || x.custom))))
      check(false, "Pembayaran belum aktif. Simulasi hanya tersedia di lingkungan uji.",503);
    let log;
    if (action === "promo" && admin) {
      if (x.enabled) {
        check(state.products.some(p => p.id === x.pid && p.status === "Approved" && !state.blocked.includes(p.s)), "Pilih produk aktif.");
        state.promo = {enabled:true,pid:x.pid,title:clean(x.title,80)};
      } else state.promo = null;
      log = x.enabled ? "Aktifkan promosi " + x.pid : "Nonaktifkan promosi";
    } else if (action === "verifyStore" && admin) {
      const badge = x.badge ?? (typeof x.verified === "boolean" ? (x.verified ? "verified" : "none") : null);
      check(users.some(u => u.name === x.s && u.role === "seller"), "Seller tidak ditemukan.");
      check(["new", "trusted", "verified", "none"].includes(badge), "Badge tidak valid.");
      check(!state.blocked.includes(x.s) || badge === "none", "Akun seller ditangguhkan.");
      const before = state.verifiedStores?.includes(x.s) ? "verified" : state.sellerBadges?.[x.s] || "none";
      check(before !== badge, "Badge tidak berubah.");
      state.verifiedStores = (state.verifiedStores || []).filter(n => n !== x.s);
      state.sellerBadges ??= {};
      delete state.sellerBadges[x.s];
      if (badge === "verified") state.verifiedStores.push(x.s);
      else if (badge !== "none") state.sellerBadges[x.s] = badge;
      log = "Badge toko " + username(x.s) + " · " + before + " → " + badge;
    } else if (action === "createSeller" && admin) {
      check(simulation || !x.store,"Toko contoh hanya tersedia untuk simulasi.");
      const u = register(x, "seller");
      (state.joined ??= {})[u.name] = Date.now();
      if (!state.verifiedStores?.includes(u.name)) (state.sellerBadges ??= {})[u.name] = "new";
      mail.issue(u.name, "verify", req.headers.origin);
      log = "Tambah seller " + u.name;
    } else if (action === "ticket") {
      state.tickets ??= [];
      const t = Date.now();
      let ticket;
      if (x.id) {
        ticket = state.tickets.find(item => item.id === x.id);
        check(ticket && (admin || ticket.owner === name), "Tiket tidak tersedia.", 403);
        check(!ticket.closed, "Tiket sudah ditutup.");
      } else {
        check(!admin, "Tiket dibuat oleh pengguna.");
        ticket = { id: randomUUID(), owner: name, subject: clean(x.subject, 100), messages: [] };
        state.tickets.unshift(ticket);
      }
      if (x.close) {
        check(admin && ticket.messages.length, "Hanya admin yang bisa menutup tiket.", 403);
        ticket.closed = true;
      } else {
        ticket.messages.push({ admin, text: clean(x.text, 2000), t });
      }
      ticket.updated = t;
      if (admin)
        mail.alert(ticket.owner, "Pembaruan tiket bantuan", "Tiket bantuanmu diperbarui oleh admin.", "support", req.headers.origin);
      log = (ticket.closed ? "Tutup tiket " : "Pesan tiket ") + ticket.id;
    } else if (action === "registerBank" && seller) {
      const reason = payoutError(x);
      check(
        !reason && !state.bankRecords[name] && bankNames.has(x.bank),
        reason || "Rekening sudah dikunci atau bank tidak valid.",
      );
      state.bankRecords[name] = {
        id: randomUUID(),
        bank: x.bank,
        holder: x.holder,
        number: x.number,
      };
      log = "Kunci rekening";
    } else if (action === "requestWithdrawal" && seller) {
      const bank = state.bankRecords[name];
      const quote = withdrawalQuote(x.amount);
      check(quote, "Minimal penarikan Rp" + minimumWithdrawal.toLocaleString("id-ID") + ".");
      check(x.fee === quote.fee && x.netAmount === quote.netAmount,
        "Rincian penarikan berubah. Muat ulang dan cek jumlah bersih.");
      check(
        bank && quote.amount <= sellerFunds(state, name).withdrawable,
        "Rekening atau saldo tidak sesuai.",
      );
      state.withdraw.unshift({
        id: randomUUID(),
        status: "Menunggu",
        s: name,
        ...quote,
        t: Date.now(),
        accountId: bank.id,
        bank: bank.bank,
        last4: bank.number.slice(-4),
      });
      log = "Ajukan withdraw " + quote.amount + " · biaya " + quote.fee + " · transfer " + quote.netAmount;
    } else if (action === "reviewWithdrawal" && admin) {
      const w = state.withdraw.find((w) => w.id === x.id);
      check(
        w &&
          w.status === "Menunggu" &&
          ["Disetujui", "Ditolak"].includes(x.status),
        "Pengajuan tidak tersedia.",
      );
      if (x.status === "Disetujui") {
        check(withdrawalAccount(state, w), "Rekening tujuan tidak sesuai.");
        check(w.netAmount == null || x.netAmount === transferAmount(w), "Periksa ulang nominal transfer bersih.");
      }
      w.status = x.status;
      w.reviewedAt = Date.now();
      w.reason = clean(x.reason || "", 500, true);
      log = "Withdraw " + w.s + " " + w.amount + " " + x.status;
    } else {
      const file = (url, image = false) => {
        const id = String(url).match(/^\/api\/file\/([\da-f-]+)$/)?.[1];
        const row =
          id &&
          query("SELECT mime FROM files WHERE id=? AND owner=?").get(id, name);
        check(
          row && (!image || row.mime.startsWith("image/")),
          "Lampiran tidak valid.",
        );
        return url;
      };
      if (action === "shopPause" && seller) {
        check(typeof x.paused === "boolean");
        state.shopPaused = { ...state.shopPaused, [name]: x.paused };
        log = x.paused ? "Tutup toko" : "Aktifkan toko sesuai jadwal";
      } else if (action === "shopInfo" && seller) {
        check(validInfo(x), "Periksa deskripsi dan jam operasional toko.");
        state.shopInfo = {
          ...state.shopInfo,
          [name]: {
            bio: x.bio.trim(),
            hours: x.hours.map(({ mode, start, end }) => ({
              mode,
              start,
              end,
            })),
          },
        };
        log = "Ubah informasi toko";
      } else if (action === "shopPhoto" && seller) {
        const photos = new Map(Object.entries(state.shopPhotos || {}));
        if (x.photo === null) photos.delete(name);
        else photos.set(name, file(x.photo, true));
        state.shopPhotos = Object.fromEntries(photos);
        log = x.photo ? "Ganti foto toko" : "Hapus foto toko";
      } else log = applyAction(state, req.user, action, x, users, file);
    }
    activity(mail, state, req.user, action, x, req.headers.origin);
    if (seller) state.sellerActivity[name] = Date.now();
    state.logs.unshift({ t: Date.now(), action: name + " · " + log });
    persist(state);
    return state;
  });
  if (action === "buyerStatus" || action === "block") {
    for (const [sid, session] of sessions)
      if (d.blocked.includes(session.user.name)) sessions.delete(sid);
  }
  res.json(view(d, req.user));
});
app.use("/api", (req, res) => res.sendStatus(404));
app.use(express.static(path.join(root, "dist"), { dotfiles: "deny" }));
app.use((err, req, res, next) => {
  if (!err.publicMessage) console.error(err.message);
  res.status(err.status || 500).json({
    error: err.publicMessage || "Permintaan gagal. Periksa data dan coba lagi.",
  });
});
export const server = app.listen(port, host, () =>
  console.log("GoDigiBuy " + (site || "http://" + host + ":" + port)),
);
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
});
