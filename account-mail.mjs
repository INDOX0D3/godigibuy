import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { check, clean } from "./transactions.js";
import { renderActionEmail, renderOtpEmail } from "./mail-templates.mjs";

const digest = token => createHash("sha256").update(token).digest("hex");
const minute = 60000;

export function setupMail({ app, db, query, port, sessions, transaction, credentials, passwordHash, persist }) {
  const smtp = process.env.SILKPORT_SMTP_URL;
  const from = process.env.SILKPORT_MAIL_FROM;
  const site = process.env.SILKPORT_SITE_URL;
  const mailUrl = process.env.NODE_ENV === "production" && smtp?.startsWith("smtp://")
    ? smtp + "?requireTLS=true" : smtp;
  const transport = smtp && from && site ? nodemailer.createTransport(mailUrl) : null;
  const local = transport ? 0 : 1;
  function account(name) {
    return query(`SELECT u.name, u.email, u.role, e.verified, coalesce(e.alerts,1) AS alerts
      FROM users u LEFT JOIN email_state e ON e.name=u.name WHERE u.name=?`).get(name);
  }
  function queueRow(recipient, subject, text, html, purpose, expires) {
    query("INSERT INTO outbox(recipient,subject,body,html,purpose,created,expires,local) VALUES(?,?,?,?,?,?,?,?)")
      .run(recipient, subject, text, html, purpose, Date.now(), expires, local);
  }
  function enqueue(recipient, purpose, subject, message, path, origin, expires, meta = {}) {
    const base = transport ? site : origin;
    const ctaUrl = new URL("/#" + path, base).href;
    const { text, html } = renderActionEmail({
      badge: meta.badge,
      title: meta.title || subject,
      message,
      details: meta.details || [],
      ctaLabel: meta.ctaLabel || "Buka SilkPort Market",
      ctaUrl,
      footnote: meta.footnote,
    });
    queueRow(recipient, subject, text, html, purpose, expires);
  }
  function sendOtp({ email, name, code, expiresMinutes = 10 }) {
    const now = Date.now();
    const { subject, text, html } = renderOtpEmail({ name, code, expiresMinutes });
    query("DELETE FROM outbox WHERE recipient=? AND purpose='register_otp'").run(email);
    queueRow(email, subject, text, html, "register_otp", now + expiresMinutes * minute);
    if (transport) setImmediate(deliver);
  }
  function issue(name, purpose, origin) {
    const row = account(name);
    if (!row?.email || (purpose === "verify" && row.verified)) return false;
    const now = Date.now();
    const recent = query("SELECT count(*) AS n, max(created) AS last FROM email_links WHERE name=? AND purpose=? AND created>?")
      .get(name, purpose, now - 60 * minute);
    if (recent.n >= 5 || recent.last > now - minute) return false;
    const verify = purpose === "verify";
    const expires = now + (verify ? 1440 : 30) * minute;
    const token = randomBytes(32).toString("hex");
    query("INSERT INTO email_links VALUES(?,?,?,?,?)").run(digest(token), name, purpose, expires, now);
    enqueue(
      row.email,
      purpose,
      verify ? "Verifikasi email SilkPort Market" : "Atur ulang password SilkPort Market",
      verify
        ? "Halo " + name + ", verifikasi email bersifat opsional. Akunmu sudah bisa digunakan. Klik tombol di bawah untuk memverifikasi alamat email ini."
        : "Halo " + name + ", gunakan tombol di bawah dalam 30 menit untuk mengatur ulang kata sandi akun SilkPort Market kamu.",
      purpose + "/" + token,
      origin || "http://127.0.0.1:" + port,
      expires,
      verify
        ? {
            badge: "Verifikasi Email",
            title: "Konfirmasi alamat emailmu",
            ctaLabel: "Verifikasi Email",
            footnote: "Tautan ini berlaku selama 24 jam. Abaikan jika kamu tidak merasa memintanya.",
          }
        : {
            badge: "Keamanan Akun",
            title: "Atur ulang kata sandi",
            ctaLabel: "Atur Ulang Kata Sandi",
            footnote: "Tautan ini berlaku selama 30 menit dan hanya bisa dipakai sekali. Abaikan jika kamu tidak memintanya.",
          },
    );
    return true;
  }
  function consume(name, purpose) {
    query("DELETE FROM email_links WHERE name=? AND purpose=?").run(name, purpose);
    query("DELETE FROM outbox WHERE recipient=(SELECT email FROM users WHERE name=?) AND purpose=?")
      .run(name, purpose);
  }
  function updatePassword(name, password) {
    const [salt, hash] = credentials(password);
    query("UPDATE users SET salt=?, hash=? WHERE name=?").run(salt, hash, name);
    consume(name, "reset");
    query("DELETE FROM email_limits WHERE name=?").run(name);
  }
  function revoke(name) {
    for (const [key, session] of sessions)
      if (session.user.name === name) sessions.delete(key);
  }
  function link(body, purpose) {
    const token = clean(body.token, 64);
    const row = query("SELECT name FROM email_links WHERE token=? AND purpose=? AND expires>?")
      .get(digest(token), purpose, Date.now());
    check(row, "Tautan sudah dipakai atau kedaluwarsa. Minta tautan baru.");
    return row.name;
  }
  function requireUser(req, res, next) {
    check(req.user, "Silakan masuk kembali.", 401);
    next();
  }
  app.post("/api/verify", (req, res) => {
    transaction(() => {
      const name = link(req.body, "verify");
      query("INSERT INTO email_state(name,verified) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET verified=excluded.verified")
        .run(name, Date.now());
      consume(name, "verify");
      persist(req.data);
    });
    res.json({ ok: true });
  });
  app.post("/api/resend", requireUser, (req, res) => {
    check(transaction(() => issue(req.user.name, "verify", req.headers.origin)),
      "Periksa status email atau tunggu satu menit sebelum mengirim ulang.", 429);
    res.json({ local });
  });
  app.post("/api/forgot", (req, res) => {
    const email = clean(req.body.email, 254).toLowerCase();
    const row = query("SELECT name FROM users WHERE email=?").get(email);
    if (row) transaction(() => issue(row.name, "reset", req.headers.origin));
    res.json({ local });
  });
  app.post("/api/reset", (req, res) => {
    const name = transaction(() => {
      const target = link(req.body, "reset");
      updatePassword(target, req.body.password);
      return target;
    });
    revoke(name);
    res.json({ ok: true });
  });
  app.post("/api/password", requireUser, (req, res) => {
    const name = req.user.name;
    const row = query("SELECT salt,hash FROM users WHERE name=?").get(name);
    const now = Date.now();
    const rate = query("SELECT * FROM email_limits WHERE name=? AND untilTime>?").get(name, now);
    check(!rate || rate.attempts < 5, "Coba lagi dalam satu menit.", 429);
    if (!timingSafeEqual(Buffer.from(passwordHash(String(req.body.current || "").slice(0,128), row.salt)), Buffer.from(row.hash))) {
      query("INSERT OR REPLACE INTO email_limits VALUES(?,?,?)")
        .run(name, (rate?.attempts || 0) + 1, rate?.untilTime || now + minute);
      check(false, "Password saat ini salah.");
    }
    check(req.body.current !== req.body.password, "Pilih password baru yang berbeda.");
    transaction(() => updatePassword(name, req.body.password));
    revoke(name);
    res.json({ ok: true });
  });
  app.post("/api/alerts", requireUser, (req, res) => {
    check(typeof req.body.enabled === "boolean");
    query("INSERT INTO email_state(name,alerts) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET alerts=excluded.alerts")
      .run(req.user.name, Number(req.body.enabled));
    res.json({ ok: true });
  });
  function alert(name, subject, text, path, origin, meta = {}) {
    const row = account(name);
    if (!row?.email || !row.alerts) return;
    // Keep details out of unverified inboxes. The destination still requires login.
    const body = row.verified ? text : "Ada aktivitas baru di SilkPort Market. Masuk untuk memeriksanya.";
    const safeMeta = row.verified ? meta : { badge: "Notifikasi", title: subject, ctaLabel: "Masuk ke SilkPort" };
    enqueue(row.email, "notice", subject, body, row.verified ? path : "login",
      origin || "http://127.0.0.1:" + port, Date.now() + 1440 * minute, safeMeta);
  }
  let sending = false;
  async function deliver() {
    if (sending) return;
    sending = true;
    try {
      const now = Date.now();
      query("DELETE FROM email_links WHERE expires<=?").run(now);
      query("DELETE FROM pending_registrations WHERE expires<=?").run(now);
      query("DELETE FROM outbox WHERE expires<=?").run(now);
      if (!transport) return;
      const rows = query("SELECT * FROM outbox WHERE local=0 AND nextTry<=? ORDER BY id LIMIT 10").all(now);
      for (const row of rows) {
        if (!query("SELECT id FROM outbox WHERE id=? AND expires>?").get(row.id, Date.now())) continue;
        if (row.purpose === "notice" && !query(`SELECT 1 FROM users u
          LEFT JOIN email_state e ON u.name=e.name WHERE u.email=? AND coalesce(e.alerts,1)=1`).get(row.recipient)) {
          query("DELETE FROM outbox WHERE id=?").run(row.id);
          continue;
        }
        try {
          await transport.sendMail({
            from,
            to: row.recipient,
            subject: row.subject,
            text: row.body,
            ...(row.html ? { html: row.html } : {}),
          });
          query("DELETE FROM outbox WHERE id=?").run(row.id);
        } catch {
          query("UPDATE outbox SET attempts=attempts+1,nextTry=? WHERE id=?")
            .run(Date.now() + Math.min(60, 2 ** row.attempts) * minute, row.id);
          console.error("Pengiriman email tertunda", row.id);
        }
      }
    } catch (err) {
      console.error("Antrean email gagal diproses", err.message);
    } finally { sending = false; }
  }
  deliver();
  setInterval(deliver, transport ? 5000 : minute).unref();
  return { issue, sendOtp, alert, account, local };
}
