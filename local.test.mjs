import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { shopStatus } from "./shopHours.js";
import { applyAction } from "./transactions.js";
{
  const now = Date.now(), name = "seller_test";
  const d = { sellerActivity: { [name]: now - 86400000 }, blocked: [], rooms: [], products: [] };
  assert.equal(shopStatus(d, name, now - 1), "open");
  assert.equal(shopStatus(d, name, now), "inactive");
  assert.throws(() => applyAction(d, { role: "buyer", name: "buyer_test" }, "order",
    { id: now, custom: true, name: "Jasa", note: "Test", s: name, price: 5000, method: "QRIS" },
    [{ name, role: "seller" }]), /Toko sedang tutup/);
  d.sellerActivity[name] = now;
  assert.equal(shopStatus(d, name, now), "open");
  d.shopInfo = { [name]: { hours: Array(7).fill({ mode: "closed" }) } };
  assert.equal(shopStatus(d, name, now), "schedule");
  d.shopPaused = { [name]: true };
  assert.equal(shopStatus(d, name, now), "manual");
}
const dir = mkdtempSync(path.join(os.tmpdir(), "silkport-check-"));
const port = 39000 + Math.floor(Math.random() * 10000),
  base = "http://127.0.0.1:" + port + "/";
const password = randomUUID();
const server = spawn(process.execPath, ["server.mjs"], {
  windowsHide: true,
  env: {
    ...process.env,
    SILKPORT_DATA: dir,
    SILKPORT_LOCAL_QRIS:"0", AUTOGOPAY_API_KEY:"", NODE_ENV: "test", HOST: "127.0.0.1", SILKPORT_SITE_URL: "", SILKPORT_ADMIN_NAME: "cawlye", SILKPORT_MAIL_FROM: "", SILKPORT_SMTP_URL: "",
    SILKPORT_EMPTY: "1",
    PORT: String(port),
    SILKPORT_ADMIN_PASSWORD: password,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Server stopped");
    }),
  ]);
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      [
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "/usr/bin/chromium",
        "/usr/bin/google-chrome",
      ].find(existsSync),
  });
  const errors = [];
  async function login(name, screen = "login") {
    const p = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    p.setDefaultTimeout(5000);
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (err) => {
      errors.push(err);
      console.log(err.message);
    });
    p.on("response", async (r) => {
      if (r.status() >= 400 && r.url().includes("/api"))
        console.log(r.url(), r.status(), await r.text().catch(() => ""));
    });
    await p.goto(base + "#" + screen);
    await p.fill("[name=name]", name);
    if (screen === "register")
      await p.fill("[name=email]", name + "@example.test");
    await p.fill("[name=password]", password);
    await p.locator(".auth-screen .active").click();
    if (screen === "register") {
      await p.waitForSelector(".otp-card");
      const mailDb = new DatabaseSync(path.join(dir, "market.sqlite"), { readOnly: true });
      const code = mailDb.prepare("SELECT body FROM outbox WHERE purpose='register_otp' AND recipient=? ORDER BY id DESC")
        .get((name + "@example.test").toLowerCase())?.body?.match(/\b\d{6}\b/)?.[0];
      mailDb.close();
      await p.fill("input[name=code]", code);
      await p.locator(".otp-card .active").click();
    }
    await p.waitForSelector(".auth-screen", { state: "hidden" });
    return p;
  }
  const state = async (p) =>
    p.evaluate(async () => await (await fetch("/api")).json());
  const button = (p, name) =>
    p.getByRole("button", { name, exact: true }).click();
  const a = await login("cawlye", "admin");
  await button(a, "Tambah seller");
  for (const [k, v] of Object.entries({
    name: "toko_uji",
    email: "seller@example.test",
    password,
  }))
    await a.fill("dialog [name=" + k + "]", v);
  await button(a, "Simpan seller");
  await a.waitForSelector("dialog", { state: "hidden" });
  const s = await login("toko_uji");
  assert.equal((await state(s)).shopStatus.toko_uji, "open");
  await button(s, "Menu seller");
  await s.getByRole("link", { name: "Profil Toko", exact: true }).click();
  await s.setInputFiles(".shop-editor input", "public/jett.webp");
  await button(s, "Simpan foto");
  await s.getByRole("button", { name: "Hapus foto" }).waitFor();
  await s.fill(".info-editor textarea", "Pesanan dilayani setiap hari");
  await s.locator(".info-editor input[type=checkbox]").check();
  await s.getByLabel("Tutup Senin").fill("08:00");
  await button(s, "Simpan informasi toko");
  await s.locator(".info-editor [role=alert]").waitFor();
  await s.getByLabel("Jadwal Senin").selectOption("all");
  await button(s, "Terapkan jadwal Senin ke semua hari");
  await button(s, "Simpan informasi toko");
  await s.getByText("Informasi toko disimpan").waitFor();
  await button(s, "Menu seller");
  await s.getByRole("link", { name: "Tambah produk", exact: true }).click();
  for (const [k, v] of Object.entries({
    name: "Produk uji",
    v: "Reguler",
    price: "10000",
    stock: "3",
    desc: "Pengiriman via chat",
  }))
    await s.fill(".product-editor [name=" + k + "]", v);
  const warrantyToggle = s.getByRole("switch", {name:"Garansi produk"});
  const warrantyDays = s.locator("[name=warrantyDays]");
  assert.equal(await warrantyToggle.getAttribute("aria-checked"),"false");
  assert.equal(await warrantyDays.count(),0);
  await warrantyToggle.click();
  for (const value of ["0","-1","1.5"]) {
    await warrantyDays.fill(value);
    assert.equal(await warrantyDays.evaluate(el=>el.validity.valid),false);
  }
  await warrantyDays.fill("7");
  await warrantyToggle.click();
  assert.equal(await warrantyDays.count(),0);
  await warrantyToggle.click();
  assert.equal(await warrantyDays.inputValue(),"");
  await warrantyDays.fill("7");
  await s.setInputFiles("[name=photo]", "public/jett.webp");
  await s.locator(".media-field img").waitFor();
  await button(s, "Hapus foto");
  await s.locator(".media-field img").waitFor({state:"detached"});
  assert.equal(await s.locator(".media-field img").count(), 0);
  await s.locator(".media-field").evaluate(async el => {
    const dataTransfer = new DataTransfer();
    const blob = await (await fetch("/jett.webp")).blob();
    dataTransfer.items.add(new File([blob], "drop.webp", { type:"image/webp" }));
    el.dispatchEvent(new DragEvent("drop", { bubbles:true, dataTransfer }));
  });
  await s.locator(".media-field img").waitFor();
  const toggle = s.getByRole("switch", { name: "Harga berbeda per variasi" });
  await toggle.click();
  await s.getByPlaceholder("Pro", { exact: true }).fill("Pro");
  await s.getByPlaceholder("100000", { exact: true }).fill("100000");
  await button(s, "Tambah variasi");
  await s.getByPlaceholder("Max", { exact: true }).fill("Pro");
  await s.getByPlaceholder("200000", { exact: true }).fill("200000");
  await button(s, "Ajukan Produk");
  await s.waitForSelector(".variant-editor [role=alert]");
  await s.getByPlaceholder("Max", { exact: true }).fill("Max");
  await toggle.click();
  assert.equal(await s.locator(".variant-row").count(), 1);
  await toggle.click();
  for (const width of [320,360,390,430,600,680,681,768,1024,1280,1440]) {
    await s.setViewportSize({width,height:800});
    const aligned = await s.locator(".product-editor").evaluate(form => {
      const box = selector => form.querySelector(selector).getBoundingClientRect();
      const name = box("[name=name]"), option = box("[name=v]");
      const change = box(".editor-file"), remove = box(".photo-actions button");
      return document.documentElement.scrollWidth <= innerWidth &&
        form.scrollWidth <= form.clientWidth &&
        Math.abs(change.width-remove.width) < 1 && change.top === remove.top &&
        (innerWidth > 680 || (name.left === option.left && name.right === option.right));
    });
    assert.ok(aligned, "Product form alignment at " + width);
  }

  await s.setViewportSize({ width: 1280, height: 860 });
  await button(s, "Ajukan Produk");
  await s.waitForSelector("[data-status=Pending]");
  const submitted = (await state(s)).products.find(item => item.name === "Produk uji");
  assert.equal(submitted.warrantyDays,7);
  assert.equal(submitted.warrantyEnabled,true);
  const liveHome = await browser.newPage();
  await liveHome.goto(base+"#home");
  await liveHome.waitForSelector(".listing-card");
  assert.equal(await liveHome.locator(".listing-card").filter({hasText:"Produk uji"}).count(),0);
  await a.goto(base + "#admin/approval");
  await a.reload();
  await a.locator("td select").selectOption("Approved");
  await a.waitForSelector(".ops-empty");
  await liveHome.locator(".listing-card h3").first().filter({hasText:"Produk uji"}).waitFor({timeout:8000});
  await liveHome.close();
  console.log("Admin, seller, upload, approval OK");
  await a.goto(base+"#admin/sellers");
  await a.route("**/api", async route => {
    const response = await route.fetch();
    const json = await response.json();
    delete json.sellerBadges;
    await route.fulfill({response,json});
  });
  await a.reload();
  await a.locator(".badge-version-note").waitFor();
  assert.equal(await a.locator(".badge-picker").count(),0);
  await a.unroute("**/api");
  await a.reload();
  const badges = a.getByLabel("Badge @toko_uji");
  assert.equal(await badges.inputValue(),"new");
  const badgePreview = await browser.newPage({viewport:{width:320,height:800}});
  const sellerProduct = (await state(a)).products.find(p=>p.s==="toko_uji");
  await badgePreview.goto(base+"#product/"+sellerProduct.id);
  await badgePreview.locator(".seller-compact .new-seller").waitFor();
  assert.equal(await badgePreview.evaluate(()=>document.documentElement.scrollWidth),320);
  const tryBadge = async (page,badge) => page.request.post(base+"api",{
    headers:{origin:new URL(base).origin},
    data:{action:"verifyStore",version:(await state(page)).version,payload:{s:"toko_uji",badge}},
  });
  assert.equal((await tryBadge(s,"trusted")).status(),403);
  assert.equal((await tryBadge(a,"unknown")).status(),422);
  const setBadge = async value => {
    await badges.selectOption(value);
    await a.waitForFunction(v=>document.querySelector(".badge-picker")?.value===v,value);
  };
  await setBadge("trusted");
  await badgePreview.locator(".seller-compact .trusted-store").waitFor({timeout:8000});
  await badgePreview.close();
  assert.equal((await state(a)).sellerBadges.toko_uji,"trusted");
  await setBadge("none");
  assert.equal((await state(a)).sellerBadges.toko_uji,undefined);
  await setBadge("verified");
  assert.ok((await state(a)).verifiedStores.includes("toko_uji"));
  await a.goto(base+"#admin/promo");
  await a.fill(".promo-editor input","Produk pilihan minggu ini");
  await a.selectOption(".promo-editor select",String((await state(a)).products.find(p=>p.s==="toko_uji").id));
  await button(a,"Tayangkan promosi");
  await a.getByRole("button",{name:"Hentikan promosi"}).waitFor();
  const p = await login("penguji", "register");
  await p.waitForSelector("article");
  assert.equal((await tryBadge(p,"trusted")).status(),403);
  assert.equal(new URL(p.url()).hash, "#home");
  assert.ok((await state(p)).user.verified);
  await p.locator(".home-promo").waitFor();
  await p.locator(".listing-card .verified-store").first().waitFor();
  const card = p.locator(".listing-card").filter({hasText:"Produk uji"});
  assert.equal(await card.locator("h3").innerText(),"Produk uji");
  assert.equal(await card.locator("strong").innerText(),"Rp10.000");
  assert.doesNotMatch(await card.innerText(),/variasi|mulai|Reguler/i);
  await p.locator(".cats").getByText("Produk Game").click();
  await p.locator(".game-chips").getByRole("button", {name:"Akun",exact:true}).click();
  assert.equal(await p.locator(".game-chips [aria-pressed=true]").innerText(),"Akun");
  assert.equal(await p.locator(".listing-card").count(),1);
  await p.locator(".cats").getByText("Semua").click();
  await p.goto(base+"#product/1/1");
  await p.locator(".split .product-price").getByText("Rp105.000").waitFor();
  await p.locator('.seller-presence[data-online="false"]').waitFor();
  assert.match(await p.locator(".product-copy").innerText(),/3 bulan/);
  assert.doesNotMatch(await p.locator(".product-copy").innerText(),/1 bulan/);
  await p.locator(".other-stores .listing-card").first().waitFor();
  assert.equal(await p.locator('.other-stores .listing-shop[href="#store/0"]').count(),0);
  await p.goto(base+"#home");
  await button(p, "Menu akun");
  assert.equal(await p.locator(".menu-name").innerText(), "@penguji");
  await p.keyboard.press("Escape");
  await p.route("**/api", route => route.fulfill({
    status: 503, json: { error: "Simulasi koneksi terputus" },
  }), { times: 1 });
  await p.getByText(/Koneksi gagal/).waitFor();
  assert.ok(await p.locator("article").count());
  const testDb = new DatabaseSync(path.join(dir, "market.sqlite"));
  try {
    const insert = testDb.prepare("INSERT INTO discussion VALUES(?,?)");
    const message = { who: "penguji", role: "Buyer", t: Date.now() };
    const expired = Date.now() - 7 * 86400000;
    insert.run("old", JSON.stringify({ ...message, id: "old", text: "Pesan lama", t: expired }));
    insert.run("recent", JSON.stringify({ ...message, id: "recent", text: "Pesan baru", t: expired + 60000 }));
    await p.goto(base + "#discussion");
    await p.getByText("Pesan baru", { exact: true }).waitFor();
    assert.equal(testDb.prepare("SELECT count(*) AS n FROM discussion").get().n, 1);
    testDb.prepare("UPDATE discussion SET data=json_set(data,'$.t',?)").run(expired);
    await p.getByText("Belum ada pesan dalam 7 hari terakhir").waitFor();
    assert.equal(testDb.prepare("SELECT count(*) AS n FROM discussion").get().n, 0);
  } finally {
    testDb.close();
  }
  await p.goto(base + "#home");
  await p.waitForSelector("article");
  const items = await state(p);
  assert.equal(items.user.role, "buyer");
  assert.equal(items.logs.length, 0);
  const id = items.products.find((x) => x.s === "toko_uji").id;
  await p.setViewportSize({ width: 320, height: 820 });
  await p.locator(".search input").fill("@toko_uji");
  await p.locator(".matching-shops a").click();
  await p.locator(".store-info summary").click();
  await p.getByText("Pesanan dilayani setiap hari").waitFor();
  assert.equal(
    await p.locator(".market-hours").getAttribute("data-open"),
    "true",
  );
  const shopURL = p.url();
  await s.reload();
  await button(s, "Tutup toko");
  await s.getByRole("button", { name: "Buka toko" }).waitFor();
  await s.reload();
  await p.locator('.market-hours[data-open="false"]').waitFor();
  await p.goto(base + "#product/" + id);
  await p.locator('.product-seller .market-hours[data-open="false"]').waitFor();
  await p.locator('.seller-presence[data-online="true"]').waitFor();
  await p.locator(".seller-link").click();
  await p.waitForURL(shopURL);
  await p.goto(base + "#checkout/" + id);
  await p.getByText("Toko tutup. Pembayaran belum tersedia.").waitFor();
  const closedState = await state(p);
  assert.equal(closedState.shopStatus.toko_uji, "manual");
  const denied = await p.evaluate(async ({ id, version }) => {
    const response = await fetch("/api", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version, action: "order",
        payload: { id: Date.now(), pid: id, v: "Reguler", method: "QRIS", total: 10300 } }),
    });
    return response.json();
  }, { id, version: closedState.version });
  assert.match(denied.error, /Toko sedang tutup/);
  assert.equal((await state(p)).version, closedState.version);
  await p.goto(shopURL);
  await button(s, "Buka toko");
  await p.locator('.market-hours[data-open="true"]').waitFor();
  await button(p, "Chat Seller");
  await p.locator(".quick-questions button").first().click();
  assert.ok(await p.locator("input[name=text]").inputValue());
  await button(p, "Kirim");
  await p.locator(".mine").waitFor();
  const shopRoom = p.url();
  await s.goto(shopRoom);
  await s.reload();
  await s.fill("input[name=text]", "Balasan dari toko");
  await button(s, "Kirim");
  await s.locator(".mine").waitFor();
  await p.locator(".conversation .chat-retention").getByText(/14 hari/).waitFor();
  await p.goto(shopURL);
  await button(p, "Chat Seller");
  await p.waitForURL(shopRoom);
  await p.goto(shopURL);
  await p.locator(".other-stores .listing-card").first().waitFor();
  assert.equal(await p.locator(".other-stores .listing-card").filter({hasText:"Produk uji"}).count(),0);
  await p.getByLabel("Cari produk di toko ini").fill("Produk uji");
  assert.equal(await p.locator(".other-stores").count(),0);
  await button(p, "Filter");
  await p.getByLabel("Harga minimum").fill("90000");
  await p.getByLabel("Harga maksimum").fill("80000");
  await button(p, "Terapkan filter");
  await p.locator(".market-filter [role=alert]").waitFor();
  await p.getByLabel("Harga maksimum").fill("110000");
  await p.getByLabel("Stok tersedia").check();
  await button(p, "Terapkan filter");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  assert.equal(await p.locator(".listing-card strong").innerText(),"Rp100.000");
  assert.equal(await p.locator(".listing-card h3").innerText(),"Produk uji");
  await p.locator(".listing-card h3").click();
  assert.equal(await p.locator(".split .product-price").innerText(), "Rp100.000");
  await button(p, "Perbesar foto produk");
  await p.locator(".photo-dialog[open]").waitFor();
  await p.keyboard.press("Escape");
  const variantURL = p.url();
  await button(p, "Chat Seller");
  await p.locator(".chat-buy").click();
  assert.equal(await p.locator(".checkout-meta strong").innerText(), "Pro");
  await p.goto(variantURL);
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await button(p, "Bagikan");
  await p.getByText("Tersalin", { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), p.url());
  await p.setViewportSize({ width: 1280, height: 860 });
  await p.goto(base + "#wallet");
  await p.locator(".deposit input").fill("1000000000001");
  await p.locator(".deposit [role=alert]").getByText(/Maksimal top up/).waitFor();
  assert.ok(await p.locator(".deposit button.active").isDisabled());
  await p.locator(".deposit input").fill("250000");
  await button(p, "Simulasi top up QRIS");
  await p.waitForSelector(".movement");
  await p.goto(base + "#product/" + id);
  await p.locator(".variant-choices button").nth(1).click();
  assert.equal(await p.locator(".split .product-price").innerText(), "Rp100.000");
  await p.locator(".variant-choices button").nth(2).click();
  await button(p, "Beli Sekarang");
  await p.waitForSelector(".checkout-item");
  await p.reload();
  assert.equal(await p.locator(".checkout-meta strong").innerText(), "Max");
  await s.goto(base + "#edit/" + id);
  await s.locator("input[name=stock]").fill("15");
  await s.locator("input[name=name]").fill("Draf seller");
  await button(p, "Terima");
  await p.locator(".payment label").last().click();
  await p.locator(".narrow > button.active").click();
  await p.waitForSelector(".room-title");
  await s.getByText(/Stok berubah dari 3 menjadi 2/).waitFor();
  assert.ok(await s.getByRole("button", { name: "Ajukan Produk" }).isDisabled());
  await button(s, "Gunakan stok terbaru");
  assert.equal(await s.locator("input[name=stock]").inputValue(), "2");
  assert.equal(await s.locator("input[name=name]").inputValue(), "Draf seller");
  await p.locator(".room-title a img").click();
  await p.locator(".seller-profile img").waitFor();
  await p.goto(base + "#orders");
  await p.setViewportSize({ width: 320, height: 820 });
  await p.locator(".order-slip").waitFor();
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await p.locator(".order-slip>a").click();
  let delayedChat = false;
  const delayChat = async route => {
    if (route.request().method() !== "POST" || delayedChat) return route.continue();
    const request = route.request().postDataJSON();
    delayedChat = true;
    await route.continue({ postData: JSON.stringify({ ...request, version: request.version - 1 }) });
  };
  await p.route("**/api", delayChat);
  await p.fill("input[name=text]", "Halo seller");
  await button(p, "Kirim");
  await p.waitForSelector(".mine");
  assert.equal((await state(p)).rooms[0].total, 211000);
  assert.equal((await state(p)).rooms[0].messages.filter(m => m.text === "Halo seller").length, 1);
  await p.unroute("**/api", delayChat);
  assert.ok(delayedChat);
  assert.equal((await state(p)).rooms[0].v, "Max");
  await a.goto(base + "#admin/escrow");
  await a.reload();
  await a.locator("td").getByText("Menunggu konfirmasi").waitFor();
  await s.goto(base + "#seller");
  await s.reload();
  await button(s, "Menu seller");
  await s.getByRole("link",{name:"Saldo",exact:true}).click();
  await s.locator(".balance-strip").getByText("Rp200.000",{exact:true}).waitFor();
  await s.getByLabel("Filter riwayat saldo").selectOption("held");
  const heldOrder = (await state(p)).rooms[0];
  await s.locator(".balance-entry").getByText("Pesanan #ORDER-"+heldOrder.id).waitFor();
  assert.equal(await s.locator(".balance-entry .held").count(),1);
  await s.goto(base + "#seller/incoming");
  await s.reload();
  await s.setViewportSize({ width: 320, height: 820 });
  let conflict = false;
  const stale = async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (conflict) return route.continue();
    conflict = true;
    const payload = route.request().postDataJSON();
    await route.continue({
      postData: JSON.stringify({ ...payload, version: payload.version - 1 }),
    });
  };
  await s.route("**/api", stale);
  await button(s, "Terima pesanan");
  await s.getByText("Kirim produk", { exact: true }).first().waitFor();
  await s.unroute("**/api", stale);
  assert.ok(conflict);
  await button(s, "Kirim produk");
  assert.equal(
    await s.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await button(s, "Kirim sekarang");
  await s.waitForSelector(".delivery-dialog [role=alert]");
  await s.fill(".delivery-dialog textarea", "Pengiriman uji");
  await s.setInputFiles(".delivery-dialog input", "public/jett.webp");
  await button(s, "Kirim sekarang");
  await s.locator(".sale-line").getByText("Dikirim").waitFor();
  assert.equal((await state(a)).rooms[0].delivery.text, undefined);
  await p.reload();
  await p.setViewportSize({ width: 320, height: 820 });
  await p.locator(".messages .delivery-link").click();
  assert.ok(
    await p.getByRole("button", { name: "Ajukan Dispute" }).isDisabled(),
  );
  const current = await state(p);
  const early = await p.request.post(base + "api", {
    headers: { origin: new URL(base).origin },
    data: {
      version: current.version,
      action: "room",
      payload: { id: current.rooms[0].id, status: "Dispute" },
    },
  });
  assert.equal(early.status(), 403);
  const attachmentUrl = base.slice(0,-1)+current.rooms[0].delivery.url;
  assert.equal((await a.request.get(attachmentUrl)).status(),404);
  const outsider = await browser.newContext();
  try {
    assert.equal((await outsider.request.get(attachmentUrl)).status(),404);
    const guest = await (await outsider.request.get(base+"api")).json();
    assert.equal(guest.rooms.length,0);
    assert.equal(guest.buyers.length,0);
  } finally {await outsider.close();}
  assert.match((await early.json()).error, /30 menit/);
  await p.getByText("Pengiriman uji", { exact: true }).waitFor();
  assert.equal(
    (
      await p.request.get(
        base.slice(0, -1) + (await state(p)).rooms[0].delivery.url,
      )
    ).status(),
    200,
  );
  assert.ok(
    await p
      .locator(".receipt")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await button(p, "Terima dan konfirmasi barang");
  await button(p, "Ya, terima");
  await p.setViewportSize({ width: 1280, height: 860 });
  await p.locator(".room-order").getByText("Menunggu rilis admin").waitFor();
  await a.reload();
  await a.locator("td").getByText("Menunggu rilis admin").waitFor();
  await a.goto(base + "#admin/orders");
  await a.reload();
  await a.locator(".ops-empty").waitFor();
  assert.equal(await a.getByRole("button", { name: "Rilis dana" }).count(), 0);
  await a.goto(base + "#admin/escrow");
  await button(a, "Rilis dana");
  await button(a, "Ya, rilis dana");
  await a.locator("td").getByText("Selesai").waitFor();
  await p.reload();
  await p.locator(".room-order").getByText("Selesai").waitFor();
  await p.setViewportSize({ width: 320, height: 820 });
  await button(p, "Beri ulasan");
  await p.getByRole("radio", { name: "4 bintang" }).check();
  await p.fill(".review-editor textarea", "Sesuai pesanan");
  assert.equal(await p.locator('.rating-scale .rating-star[data-filled="true"]').count(),4);
  assert.equal(await p.locator('.rating-scale .rating-star[data-filled="false"]').count(),1);
  assert.ok(
    await p
      .locator(".review-editor")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await button(p, "Kirim ulasan");
  await p.getByText("Ulasan terkirim").waitFor();
  await p.setViewportSize({ width: 1280, height: 860 });
  const guest = await (await fetch(base + "api")).json();
  assert.equal(guest.completed[0].rating, 4);
  assert.equal(guest.completed[0].review, "Sesuai pesanan");
  assert.equal(guest.completed[0].reviewer, "@p***i");
  assert.equal(guest.completed[0].buyerAlias, "@p***i");
  assert.equal(guest.completed[0].buyer, undefined);
  const visitor = await browser.newPage({
    viewport: { width: 320, height: 820 },
  });
  visitor.setDefaultTimeout(5000);
  await visitor.goto(base + "#home");
  const recent = visitor.locator(".recent-sales li");
  await recent.getByText("@p***i").waitFor();
  assert.equal(await recent.count(), 1);
  await visitor.getByRole("button", {name:"Lihat semua Produk Terlaris"}).click();
  assert.equal(await visitor.locator(".catalog-bar select").inputValue(), "Terpopuler");
  await visitor.goto(base + "#product/" + id);
  await visitor.locator(".product-facts").waitFor();
  assert.equal(await visitor.locator(".buyer-review, #product-reviews").count(),0);
  assert.doesNotMatch(await visitor.locator("main").innerText(),/Sesuai pesanan|@p\*\*\*i/);
  await visitor.locator(".product-facts button").click();
  await visitor.waitForURL(/#store\/\d+\/reviews$/);
  await visitor.locator(".buyer-review").getByText("@p***i").waitFor();
  await visitor.getByLabel("Filter bintang").selectOption("1");
  await visitor.getByText("Tidak ada ulasan yang cocok.").waitFor();
  await visitor.getByLabel("Filter bintang").selectOption("4");
  await visitor.getByLabel("Cari ulasan").fill("Sesuai");
  await visitor.locator(".buyer-review").getByText("@p***i").waitFor();
  assert.equal(
    await visitor.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await visitor.close();
  assert.equal(guest.rooms.length, 0);
  assert.equal(guest.user, null);
  assert.equal(guest.completed.length, 1);
  assert.equal(guest.completed[0].messages, undefined);
  for (const accept of [false, true, "send"]) {
    await p.reload();
    await p.waitForSelector(".room-title");
    await p.goto(base + "#checkout/" + id);
    await p
      .locator("strong")
      .filter({ hasText: /^Langsung Bayar$/ })
      .click();
    await button(p, "Terima");
    await p.locator(".narrow > button.active").click();
    await p.waitForSelector(".room-title");
    await s.reload();
    if (accept) {
      await button(s, "Terima pesanan");
      await s.getByText("Kirim produk", { exact: true }).first().waitFor();
      assert.equal((await state(s)).rooms[0].status, "Disetujui");
      if (accept === "send") {
        await button(s, "Kirim produk");
        await s.fill(".delivery-dialog textarea", "Pesanan langsung");
        await button(s, "Kirim sekarang");
        await s.locator(".sale-line").first().getByText("Dikirim").waitFor();
        await p.reload();
        await p.locator(".delivery-link").click();
        await button(p, "Ajukan Komplain");
        await p.fill(".report-note textarea", "Kendala uji");
        await button(p, "Ya, ajukan");
        await p
          .locator(".messages")
          .getByText("Komplain diajukan. Kendala uji")
          .waitFor();
        await a.goto(base + "#admin/complaints");
        await a.reload();
        await a.getByText("Buka chat").click();
        await button(a, "Tutup Komplain");
        await a.fill(".report-note textarea", "Sudah ditindaklanjuti");
        await button(a, "Kirim & tutup");
        await a.getByText("Komplain ditutup. Sudah ditindaklanjuti").waitFor();
        assert.equal((await state(p)).rooms[0].status, "Dikirim");
        continue;
      }
      await button(s, "Batalkan pesanan");
      await button(s, "Ya, batalkan");
    } else {
      await button(s, "Tolak pesanan");
      await button(s, "Ya, tolak");
    }
    await s.locator(".sale-line").first().getByText("Dibatalkan").waitFor();
    const cancelled = await state(p);
    assert.equal(cancelled.rooms[0].status, "Dibatalkan");
    assert.equal(cancelled.products.find((x) => x.id === id).stock, 2);
  }
  await p.goto(base + "#wallet");
  await p.reload();
  assert.equal(
    await p.locator(".wallet-summary strong").innerText(),
    "Rp59.600",
  );
  await s.setViewportSize({ width: 1280, height: 860 });
  await s.goto(base + "#seller/withdraw");
  await s.reload();
  await s.locator(".bank-picker input[role=combobox]").fill("BCA");
  await s.locator(".bank-picker [role=option]").first().click();
  await s.fill("[name=number]", "0001234567");
  await s.fill("[name=holder]", "Demo");
  await button(s, "Periksa rekening");
  await s.check("[type=checkbox]");
  await button(s, "Kunci rekening");
  await s.waitForSelector(".bank-withdraw");
  await s.fill("[name=amount]", "14999");
  assert.ok(await s.locator(".bank-withdraw button.active").isDisabled());
  for (const payload of [{amount:14999,fee:5000,netAmount:9999},{amount:15000,fee:0,netAmount:15000}]) {
    const invalid = await s.request.post(base+"api",{
      headers:{origin:new URL(base).origin},
      data:{version:(await state(s)).version,action:"requestWithdrawal",payload}
    });
    assert.equal(invalid.status(),422);
  }
  await s.fill("[name=amount]", "15.000");
  assert.equal(await s.locator(".wd-preview strong").innerText(),"Rp10.000");
  await button(s, "Ajukan penarikan");
  await s.waitForSelector("[data-status=Menunggu]");
  await a.goto(base + "#admin/withdraw");
  await a.reload();
  assert.equal((await state(s)).withdraw[0].destination, undefined);
  assert.equal((await state(p)).withdraw.length, 0);
  await a.locator("td").getByText("0001234567").waitFor();
  await a.locator("td").getByText("a.n. Demo").waitFor();
  await a.locator("td").getByText("Rp10.000",{exact:true}).waitFor();
  assert.match(await a.locator(".ops-summary").innerText(), /Rp10.000/);
  const wd = (await state(s)).withdraw[0];
  assert.deepEqual([wd.amount,wd.fee,wd.netAmount],[15000,5000,10000]);
  if (
    process.env.npm_lifecycle_event === "test:ui" ||
    process.env.SILKPORT_UI_AUDIT === "1"
  ) {
    const { inspect } = await import("./ui-audit.mjs");
    await inspect({ p, a, s, state, base, browser, id });
  }
  await button(a, "Konfirmasi transfer");
  await a.locator(".wd-confirm").getByText("0001234567").waitFor();
  assert.match(await a.locator(".wd-confirm .wd-total").innerText(),/Rp10.000/);
  await button(a, "Sudah ditransfer");
  await a.waitForSelector("[data-state=Disetujui]");
  assert.equal((await state(s)).withdraw[0].status, "Disetujui");
  await a.goto(base + "#admin/fees");
  await a.fill("input[name=platform]", "4");
  await a.locator(".ops-example").getByText("Rp109.000").waitFor();
  await p.goto(base + "#wallet");
  await button(p, "Keluar");
  assert.equal(await p.locator(".movement").count(), 1);
  await p.goto(base + "#rekber");
  await p.getByLabel("Status transaksi").selectOption("Selesai");
  await p.locator(".deal-list a").waitFor();
  await p.getByLabel("Cari transaksi Rekber").fill("zzz-none");
  await p.getByText("Transaksi tidak ditemukan").waitFor();
  await button(p, "Reset pencarian");
  await p.locator(".deal-list a").waitFor();
  await a.goto(base + "#admin");
  await button(a, "Tambah seller");
  await a.locator("dialog select").selectOption("Nusa Digital");
  await a.fill("dialog [name=email]", "old@example.test");
  await a.fill("dialog [name=password]", password);
  await button(a, "Simpan seller");
  await a.waitForSelector("dialog", { state: "hidden" });
  const old = await login("nusadigital");
  await old.waitForSelector(".seller-dash");
  assert.equal((await state(old)).user.name, "Nusa Digital");
  await a.goto(base + "#admin/users");
  const fresh = await login("buyer_baru", "register");
  const accountRow = name => a.locator("tbody tr").filter({ hasText: name });
  await accountRow("buyer_baru").waitFor();
  assert.equal((await state(fresh)).directory, undefined);
  await a.setViewportSize({ width: 320, height: 820 });
  const manage = async (name, action, amount, set = false) => {
    const row = accountRow(name);
    await row.getByRole("button", { name: action, exact: true }).click();
    const dialog = a.locator(".account-dialog");
    if (set) await dialog.locator("select").selectOption("set");
    if (amount != null) await dialog.locator("input").fill(String(amount));
    await dialog.locator("textarea").fill("Penyesuaian uji internal");
    await button(a, "Periksa");
    assert.equal(await dialog.evaluate(el => el.scrollWidth), await dialog.evaluate(el => el.clientWidth));
    await button(a, "Konfirmasi");
    await dialog.waitFor({ state: "hidden" });
  };
  await manage("buyer_baru", "Kelola saldo", 25000);
  await fresh.goto(base + "#wallet");
  await fresh.locator(".wallet-summary").getByText("Rp25.000").waitFor();
  await manage("buyer_baru", "Kelola saldo", 12000, true);
  await fresh.locator(".wallet-summary").getByText("Rp12.000").waitFor();
  assert.equal((await state(fresh)).adjustments[0].reason, undefined);
  await manage("buyer_baru", "Suspend");
  assert.equal((await state(fresh)).user, null);
  await manage("buyer_baru", "Aktifkan");
  assert.equal((await state(fresh)).user, null);
  const restored = await login("buyer_baru");
  assert.equal((await state(restored)).adjustments.length, 2);
  await manage("toko_uji", "Kelola saldo", 5000);
  assert.equal((await state(s)).adjustments[0].amount, 5000);
  await s.goto(base+"#seller/balance");
  await s.reload();
  await s.getByLabel("Filter riwayat saldo").selectOption("adjust");
  await s.locator(".balance-entry").getByText("+Rp5.000",{exact:true}).waitFor();
  await s.getByLabel("Filter riwayat saldo").selectOption("withdraw");
  await s.locator(".balance-entry").getByText("Penarikan saldo",{exact:true}).first().waitFor();
  assert.ok((await state(a)).logs[0].action.includes("Penyesuaian uji internal"));
  await restored.goto(base + "#rekber/buat");
  await restored.reload();
  await restored.locator("#new-deal [list=recipients]").fill("@penguji");
  await restored.locator("#new-deal [name=product]").fill("Jasa uji antar buyer");
  await restored.locator("#new-deal [name=note]").fill("Cek pengembalian dana");
  await restored.locator("#new-deal [name=amount]").fill("1000000000001");
  await restored.getByText(/Harga maksimal Rp/).waitFor();
  assert.equal(await restored.locator(".checkout-qr").count(), 0);
  await restored.locator("#new-deal [name=amount]").fill("5000");
  await restored.locator("#new-deal input[type=radio]").last().check();
  await restored.locator("#new-deal [name=agreed]").check();
  await button(restored, "Simulasi bayar & buat Rekber");
  await restored.waitForSelector(".room-title");
  const deal = (await state(restored)).rooms[0];
  assert.equal(deal.s, "penguji");
  assert.equal(deal.method, "Saldo");
  assert.equal(deal.total, 10150);
  await p.goto(restored.url());
  await p.reload();
  await button(p, "Tolak pesanan");
  await button(p, "Ya, tolak");
  await p.locator(".room-order").getByText("Dibatalkan").waitFor();
  await restored.goto(base + "#wallet");
  await restored.reload();
  await restored.locator(".wallet-summary").getByText("Rp12.000").waitFor();
  const payment = restored.getByRole("link",{name:"Pembayaran #ORDER-"+deal.id,exact:true});
  assert.equal(await payment.getAttribute("href"),"#room/"+deal.id);
  await restored.close();
  await fresh.close();
  await a.setViewportSize({ width: 1280, height: 860 });
  await a.goto(base + "#admin");
  await button(a, "Keluar");
  await a.waitForSelector(".auth-screen");
  assert.equal((await state(a)).user, null);
  const historyDb = new DatabaseSync(path.join(dir, "market.sqlite"));
  try {
    const recipients = subject => historyDb.prepare("SELECT recipient FROM outbox WHERE subject=? ORDER BY id")
      .all(subject).map(row => row.recipient);
    assert.deepEqual(recipients("Pesan baru di chat umum"), ["seller@example.test", "penguji@example.test"]);
    assert.ok(recipients("Pesan baru di chat pesanan").includes("seller@example.test"));
    assert.ok(recipients("Pesanan baru di SilkPort").includes("seller@example.test"));
    assert.ok(recipients("Pesanan berhasil dibuat").includes("penguji@example.test"));
    assert.equal(historyDb.prepare("SELECT count(*) n FROM outbox WHERE body LIKE '%Balasan dari toko%'").get().n, 0);
    const market = JSON.parse(historyDb.prepare("SELECT data FROM market WHERE id=1").get().data);
    const general = market.rooms.find(r => r.shopChat);
    const order = market.rooms.find(r => r.price && r.buyer === general.buyer);
    const expired = { t: Date.now() - 14 * 86400000, who: general.buyer, text: "Pesan uji lama" };
    general.messages.unshift(expired);
    order.messages.unshift(expired);
    const staleId = expired.t - 1;
    market.rooms.push({ ...general, id: staleId, messages: [expired] });
    historyDb.prepare("UPDATE market SET data=? WHERE id=1").run(JSON.stringify(market));
    const after = await state(p);
    assert.ok(!after.rooms.some(r => r.id === staleId));
    assert.equal(after.rooms.find(r => r.id === general.id).messages.length, general.messages.length - 1);
    assert.equal(after.rooms.find(r => r.id === order.id).messages[0].text, expired.text);
  } finally {
    historyDb.close();
  }
  assert.deepEqual(errors, []);
  // Exercise a consistent snapshot while the disposable server is running.
  const source = new DatabaseSync(path.join(dir, "market.sqlite"), { readOnly: true });
  const restoredPath = path.join(dir, "recovery.sqlite");
  try {
    source.prepare("VACUUM INTO ?").run(restoredPath);
    const snapshot = new DatabaseSync(restoredPath, { readOnly: true });
    try {
      assert.equal(snapshot.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
      for (const table of ["schema_migrations", "market", "users", "files", "discussion", "discussion_seen", "email_links", "email_state", "outbox", "email_limits"]) {
        const sql = "SELECT * FROM " + table + " ORDER BY rowid";
        assert.ok(JSON.stringify(snapshot.prepare(sql).all()) === JSON.stringify(source.prepare(sql).all()),
          "Recovery mismatch in " + table);
      }
    } finally {
      snapshot.close();
    }
  } finally {
    source.close();
  }
  console.log("Temporary SQLite snapshot and recovery comparison OK");
  console.log("Buyer, checkout, messaging, delivery, withdrawal, logout OK");
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  rmSync(dir, { recursive: true, force: true });
}
