import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(os.tmpdir(), "silkport-mail-"));
const port = 36000 + Math.floor(Math.random() * 2000);
const base = "http://127.0.0.1:" + port + "/";
const password = randomUUID();
const email = "buyer@example.test";
const server = spawn(process.execPath, ["server.mjs"], {
  windowsHide: true,
  env: { ...process.env, SILKPORT_DATA: dir, SILKPORT_EMPTY: "1", PORT: String(port),
    SILKPORT_ADMIN_PASSWORD: password, SILKPORT_LOCAL_QRIS:"0", AUTOGOPAY_API_KEY:"", NODE_ENV: "test", HOST: "127.0.0.1", SILKPORT_SITE_URL: "", SILKPORT_ADMIN_NAME: "cawlye", SILKPORT_MAIL_FROM: "", SILKPORT_SMTP_URL: "" },
  stdio: ["ignore","pipe","inherit"],
});
let db, browser;
try {
  await Promise.race([once(server.stdout,"data"), once(server,"exit").then(() => { throw Error("Server failed"); })]);
  db = new DatabaseSync(path.join(dir, "market.sqlite"));
  const mailRow = (purpose, to = email) => db.prepare("SELECT subject,body,html FROM outbox WHERE purpose=? AND recipient=? ORDER BY id DESC").get(purpose, to);
  const mail = (purpose, to = email) => mailRow(purpose, to)?.body;
  const otp = (to = email) => mail("register_otp", to)?.match(/\b\d{6}\b/)?.[0];
  const link = (purpose, to = email) => mail(purpose, to)?.match(/https?:\/\/\S+/)?.[0];
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ||
    (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "/usr/bin/chromium") });
  const p = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const a = await browser.newPage();
  const errors = [];
  for (const page of [p,a]) {
    page.setDefaultTimeout(6500);
    page.on("pageerror", e => errors.push(e.message));
  }
  const click = (page,name) => page.getByRole("button", { name, exact: true }).click();
  async function login(page, name, pass) {
    await page.goto(base + "#login");
    await page.fill("input[name=name]",name);
    await page.fill("input[name=password]",pass);
    await click(page,"Masuk");
    await page.waitForSelector(".auth-screen",{state:"hidden"});
  }
  await p.goto(base + "#register");
  await p.fill("input[name=name]","buyer_test");
  await p.fill("input[name=email]",email);
  await p.fill("input[name=password]",password);
  await click(p,"Daftar");
  await p.waitForSelector(".otp-card");
  const firstOtp = mailRow("register_otp");
  assert.ok(firstOtp.html.includes("GoDigiBuy") && firstOtp.html.includes(otp()));
  assert.equal((await p.request.post(base + "api/login", {
    headers: { origin: new URL(base).origin },
    data: { name: "buyer_test", password },
  })).status(), 401);
  const wrongOtp = otp() === "000000" ? "111111" : "000000";
  await p.fill("input[name=code]", wrongOtp);
  await click(p, "Verifikasi & Aktifkan Akun");
  await p.getByText(/Kode OTP salah/).waitFor();
  await p.fill("input[name=code]", otp());
  await click(p, "Verifikasi & Aktifkan Akun");
  await p.waitForSelector("article");
  assert.equal(new URL(p.url()).hash,"#home");
  await p.goto(base + "#account");
  await p.waitForSelector(".verified");
  assert.equal(mail("register_otp"), undefined);
  await p.goto(base + "#support");
  await p.fill("[name=subject]", "Kendala pesanan");
  await p.fill("[name=text]", "Butuh bantuan");
  await click(p, "Buat tiket");
  await p.waitForSelector(".help-page summary");
  await login(a, "cawlye", password);
  const other = await browser.newPage();
  const registration = await other.request.post(base + "api/register", {
    headers: { origin: new URL(base).origin },
    data: { name: "other_buyer", email: "other@example.test", password },
  });
  assert.ok(registration.ok());
  const verifyOther = await other.request.post(base + "api/register/verify", {
    headers: { origin: new URL(base).origin },
    data: { email: "other@example.test", code: otp("other@example.test") },
  });
  assert.ok(verifyOther.ok());
  const notices = () => db.prepare("SELECT count(*) n FROM outbox WHERE purpose='notice' AND recipient=?").get(email).n;
  const before = db.prepare("SELECT count(*) n FROM outbox").get().n;
  const discussion = await other.request.post(base + "api/discussion", {
    headers: { origin: new URL(base).origin },
    data: { text: "Halo @buyer_test" },
  });
  assert.ok(discussion.ok());
  await p.goto(base + "#account");
  await p.waitForSelector(".mobile-dock .discussion-dot");
  await p.locator(".account-menu .discussion-new").click();
  await p.getByText("Halo @buyer_test").waitFor();
  await p.waitForSelector(".discussion-dot", { state: "hidden" });
  assert.equal(db.prepare("SELECT count(*) n FROM outbox").get().n, before);
  await p.goto(base + "#support");
  const createOrder = async () => {
    const { version } = await (await other.request.get(base + "api")).json();
    const result = await other.request.post(base + "api", {
      headers: { origin: new URL(base).origin },
      data: { version, action: "order", payload: { id: Date.now(), s: "buyer_test", custom: true, agreed:true,
        name: "Uji notifikasi", note: "Uji email", method: "QRIS", price: 10000, total: 15300 } },
    });
    assert.ok(result.ok());
  };
  await createOrder();
  assert.ok(mail("notice").includes("#room/"));
  await p.goto(base + "#account");
  await p.locator(".alert-toggle input").uncheck();
  await p.getByText("Preferensi email disimpan.").waitFor();
  await createOrder();
  assert.equal(notices(), 1);
  await p.locator(".alert-toggle input").check();
  await p.waitForFunction(() => document.querySelector(".alert-toggle input:checked:enabled"));
  await p.goto(base + "#support");
  await other.close();
  await a.goto(base + "#admin/support");
  await a.reload();
  await a.locator(".help-page summary").click();
  await a.fill(".help-page textarea","Kami periksa.");
  await click(a,"Kirim balasan");
  await a.getByText("Kami periksa.").waitFor();
  assert.ok(mail("notice").includes("#support"));
  await p.locator(".help-page summary").click();
  await p.getByText("Kami periksa.").waitFor();
  a.once("dialog", d => d.accept());
  await click(a,"Tutup tiket");
  await a.getByText("Ditutup").waitFor();
  await p.goto(base + "#account");
  const next = randomUUID();
  await p.fill("[name=current]",password);
  await p.fill("[name=password]",next);
  await p.fill("[name=repeat]",next);
  await click(p,"Simpan kata sandi baru");
  await p.waitForSelector(".auth-screen");
  await login(p,"buyer_test",next);
  await p.goto(base + "#forgot");
  await p.fill("[name=email]",email);
  await click(p,"Kirim tautan reset");
  await p.getByText(/Jika email terdaftar/).waitFor();
  const reset = link("reset");
  await p.goto(reset);
  const final = randomUUID();
  await p.fill("[name=password]",final);
  await p.fill("[name=repeat]",final);
  await click(p,"Simpan kata sandi baru");
  await p.waitForSelector(".auth-screen");
  await login(p,"buyer_test",final);
  assert.equal(mail("reset"),undefined);
  const seen = await Promise.all(Array.from({length: 10}, async () => {
    const response = await fetch(base + "api");
    assert.ok(response.ok);
    const snapshot = await response.json();
    assert.equal(snapshot.user, null);
    assert.equal(snapshot.tickets.length, 0);
    return snapshot.version;
  }));
  assert.equal(new Set(seen).size, 1);
  assert.deepEqual(errors,[]);
  console.log("Optional email verification, single-use link, tickets, notifications, password change and reset OK");
} finally {
  await browser?.close();
  db?.close();
  if (server.exitCode === null) { server.kill(); await once(server,"exit"); }
  rmSync(dir,{recursive:true,force:true});
}
