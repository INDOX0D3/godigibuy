import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { randomInt, randomUUID } from "node:crypto";
import { applyAction, check } from "./transactions.js";
import { activity } from "./activity.mjs";

// Import identities and catalog once. No wallet, orders or demo payments.
export function importLocal(db, dir, market) {
  const file = join(dir, "market.sqlite");
  if (!existsSync(file)) return;
  const source = new DatabaseSync(file, { readOnly: true });
  try {
    source.exec("BEGIN");
    const old = JSON.parse(source.prepare("SELECT data FROM market WHERE id=1").get().data);
    const sellers = new Set();
    for (const u of source.prepare("SELECT * FROM users").all()) {
      db.prepare("INSERT INTO users VALUES(?,?,?,?,?)").run(u.name,u.email,u.role,u.salt,u.hash);
      if (u.role === "seller") sellers.add(u.name);
    }
    for (const k of ["blocked","shopInfo","shopPhotos","sellerActivity","shopPaused",
      "sellerBadges","verifiedStores","joined","platformPercent","esc"])
      if (old[k] != null) market[k] = old[k];
    market.products = old.products.filter(p => sellers.has(p.s));
    for (const url of new Set([...market.products.map(p => p.photo), ...Object.values(market.shopPhotos || {})])) {
      const id = url?.match?.(/^\/api\/file\/([\da-f-]+)$/)?.[1];
      if (!id) continue;
      const f = source.prepare("SELECT * FROM files WHERE id=?").get(id);
      if (f?.mime.startsWith("image/")) db.prepare("INSERT INTO files VALUES(?,?,?,?)").run(id,f.owner,f.mime,f.bytes);
    }
  } finally { source.close(); }
}

const key = process.env.AUTOGOPAY_API_KEY.trim();
async function api(endpoint, body) {
  const path = endpoint === "transactions" ? endpoint : "qris/" + endpoint;
  const response = await fetch("https://v1-gateway.autogopay.site/" + path, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error("Gateway HTTP " + response.status);
  const result = await response.json();
  // AutoGoPay also returns success:false for a cancelled, unpaid QRIS.
  // Only accept a terminal non-payment for the exact invoice we queried.
  if (endpoint === "status" && result.success === false &&
      typeof body.transaction_id === "string" && body.transaction_id &&
      result.data?.transaction_id === body.transaction_id &&
      ["cancel", "expire"].includes(result.data.transaction_status)) {
    return result.data;
  }
  if (result.success !== true || (!result.data && endpoint !== "cancel")) throw Error("Gateway gagal");
  return result.data;
}

const active = p => ["creating","pending","verifying","review"].includes(p.status);
const deadline = p => p.time + 10 * 60_000;
const previews = new Map();
export function previewCode(d, name, subtotal = 0, reload = false) {
  const rows = d.qris || [];
  const last = rows.find(p => p.name === name);
  const saved = previews.get(name);
  // An expired QR may still await gateway reconciliation. Only its invoice
  // stays locked, not the preview for the next payment.
  const locked = last?.status === "pending" && last.qr && Date.now() < deadline(last);
  const rotate = reload && saved && !locked;
  if (!rotate && saved && saved.ref === last?.ref && saved.version === d.version && !subtotal) return saved.code;
  const current = rows.filter(active);
  const used = new Set(current.map(p => p.code));
  used.add(last?.code);
  if (rotate) used.add(saved.code);
  const totals = new Set(current.map(p => p.amount));
  const valid = code => !used.has(code) && !totals.has(subtotal + code) && subtotal + code <= 10000000;
  if (saved && saved.ref === last?.ref && valid(saved.code)) {
    saved.version = d.version;
    return saved.code;
  }
  const available = Array.from({length:900}, (_, i) => i + 100)
    .filter(valid);
  if (!available.length) return rotate ? previewCode(d, name, subtotal) : null;
  const code = available[randomInt(available.length)];
  previews.set(name, {code, ref:last?.ref, version:d.version});
  return code;
}
const label = p => p.code ? "QRIS #" + p.code : "QRIS";
export function visible(d, name) {
  const p = d.qris?.find(p => p.name === name);
  if (!p) return null;
  const { ref, status, amount, action } = p;
  const serverTime = Date.now();
  const expiresAt = deadline(p);
  const qr = status === "pending" && serverTime < expiresAt ? p.qr : undefined;
  const invoice = p.invoice ?? (action === "topup"
    ? {base:p.x.amount, fee:amount - p.x.amount}
    : {base:p.x.price, platformFee:p.x.platformFee, escFee:p.x.escFee});
  const qrisFee = invoice.fee ?? (amount - invoice.base - invoice.platformFee - invoice.escFee - (p.code ?? 0));
  const recovering = status === "review" && p.id && !p.reason;
  return { ref, code:p.code, invoice:{...invoice, qrisFee}, status:recovering ? "verifying" : status,
    paidAt:p.paidAt, amount, action, qr, expiresAt, serverTime, room: p.x?.id };
}

export function setup({ transaction, load, persist, accounts, mail, port, background = true }) {
  const timers = new Map();
  const closing = new Map();
  function cancelPending(row) {
    if (!closing.has(row.ref)) {
      const task = (async () => {
        try { await api("cancel", { transaction_id:row.id }); }
        catch { console.warn("Pembatalan QRIS belum terkonfirmasi", row.ref); }
        await reconcile(row);
      })();
      closing.set(row.ref, task.finally(() => closing.delete(row.ref)));
    }
    return closing.get(row.ref);
  }
  function schedule(row, retry = false) {
    if (row?.status !== "pending" || timers.has(row.ref)) return;
    const delay = retry ? 30000 : Math.max(0, deadline(row) - Date.now());
    const ref = row.ref;
    timers.set(ref, setTimeout(async () => {
      try {
        const current = load().qris?.find(p => p.ref === ref);
        if (current?.status !== "pending" || Date.now() < deadline(current)) return;
        // A payment can settle while cancellation is in flight. Only status is authoritative.
        await cancelPending(current);
      } catch { console.warn("Konfirmasi batas waktu QRIS tertunda", ref); }
      finally {
        timers.delete(ref);
        try {
          const latest = load().qris?.find(p => p.ref === ref);
          if (latest?.status === "pending") schedule(latest, Date.now() >= deadline(latest));
        } catch { console.warn("Penjadwalan ulang QRIS tertunda", ref); }
      }
    }, delay).unref());
  }
  if (background) for (const row of load().qris || []) schedule(row);
  function change(ref, update) {
    transaction(() => {
      const d = load();
      const p = d.qris?.find(row => row.ref === ref);
      if (!p || !active(p)) return;
      const before = p.status, reason = p.reason;
      update(p,d);
      if (p.status === before && p.reason === reason) return;
      if (p.status !== "pending") {
        delete p.qr;
        clearTimeout(timers.get(ref));
        timers.delete(ref);
      }
      if (p.status === "review")
        d.logs.unshift({ t: Date.now(), action: "Periksa " + label(p) + " " + ref + " " + (p.id || "") + " @" + p.name + " Rp" + p.amount });
      persist(d);
    });
  }

  async function create(user, version, action, input, retryRef) {
    check(user.role === "buyer" && input && typeof input === "object", "Khusus buyer.",403);
    const name = user.name;
    const snapshot = load();
    const previous = snapshot.qris?.find(p => p.name === name);
    if (previous && retryRef === previous.ref && ["expire","cancel"].includes(previous.status)
        && snapshot.version === version + 1) version = snapshot.version;
    if (previous?.status === "pending" && Date.now() >= deadline(previous)) {
      try { await cancelPending(previous); }
      catch { check(false, "Status QRIS lama belum terkonfirmasi. Coba lagi sebentar.",409); }
      const latest = load();
      const prior = latest.qris.find(p => p.ref === previous.ref);
      if (prior.status === "settlement") return;
      check(["expire","cancel"].includes(prior.status),
        "Gateway masih memeriksa QRIS lama. Coba lagi sebentar.",409);
      if (version === snapshot.version && latest.version === version + 1) version = latest.version;
    }
    const draft = transaction(() => {
      const d = load();
      d.qris ??= [];
      check(!d.qris.some(p => p.name === name && active(p)), "Selesaikan QRIS sebelumnya dahulu.",409);
      check(d.version === version && !d.blocked.includes(name), "Muat ulang rincian pembayaran.",409);
      const x = Object.fromEntries((action === "topup" ? ["amount","fee","total","requestId"] :
        ["id","pid","v","custom","s","name","note","method","agreed","esc","platformFee","escFee","price","total"])
        .map(k => [k,input[k]]));
      const intent = action === "topup" ? x.requestId : x.id;
      check(intent && d.qris.filter(p => p.name === name && p.intent === intent).length < 2,
        "Batas pembuatan QRIS tercapai.");
      const copy = structuredClone(d);
      applyAction(copy,user,action,x,accounts());
      const item = action === "topup" ? copy.topups[0] : copy.rooms[0];
      check(Number.isSafeInteger(item.total) && item.total > 0 && item.total <= 9999900,
        "Total QRIS termasuk kode unik maksimal Rp10.000.000.");
      const code = previewCode(d, name, item.total);
      check(code, "Kode unik tidak tersedia untuk nominal ini.",503);
      check(input.qrisCode === code && input.qrisTotal === item.total + code,
        "Kode unik berubah. Periksa kembali total QRIS sebelum melanjutkan.",409);
      const amount = item.total + code;
      const invoice = action === "topup" ? { base:item.amount, fee:item.fee }
        : { base:item.price, platformFee:item.platformFee, escFee:item.escFee };
      const p = { ref:randomUUID(), code, invoice, name, action, x, intent, amount, seller:item.s, status:"creating", time:Date.now() };
      if (action === "order" && item.warranty) {
        const { warranty, warrantyEnabled, warrantyDays } = item;
        p.warrantySnapshot = { warranty, warrantyEnabled, warrantyDays };
      }
      d.logs.unshift({t:p.time, action:label(p) + " dibuat @" + name + " Rp" + amount + " · " + p.ref});
      d.qris.unshift(p);
      persist(d);
      return p;
    });
    try {
      const data = await api("generate", { amount:draft.amount });
      change(draft.ref, (p,d) => {
        if (data.amount !== p.amount || data.transaction_status !== "pending" ||
            typeof data.transaction_id !== "string" || !data.transaction_id ||
            typeof data.order_id !== "string" || !data.order_id ||
            typeof data.qr_string !== "string" || !data.qr_string || data.qr_string.length > 1500 ||
            d.qris.some(r => r.id === data.transaction_id || r.order === data.order_id))
          throw Error("QRIS tidak sesuai");
        Object.assign(p,{ status:"pending", id:data.transaction_id, order:data.order_id,
          qr:data.qr_string });
      });
      schedule(load().qris.find(p => p.ref === draft.ref));
      try {
        const pending = load().qris.find(p => p.ref === draft.ref);
        if (pending?.status === "pending") {
          const topup = pending.action === "topup";
          const total = "Rp" + pending.amount.toLocaleString("id-ID");
          const until = new Date(deadline(pending)).toLocaleString("id-ID", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Jakarta",
          }) + " WIB";
          mail?.alert?.(
            pending.name,
            "Menunggu pembayaran QRIS · " + total,
            "Pembayaran QRIS untuk " + (topup ? "top up saldo" : "pesanan") +
              " sudah dibuat. Selesaikan pembayaran sesuai nominal sampai 3 digit terakhir sebelum batas waktu 10 menit.",
            topup ? "wallet" : "orders",
            "http://127.0.0.1:" + port,
            {
              badge: "Pembayaran Tertunda",
              title: "Menunggu pembayaran QRIS",
              details: [
                { label: "Jenis", value: topup ? "Top up saldo" : "Pembayaran pesanan" },
                { label: "Kode unik", value: String(pending.code) },
                { label: "Total bayar", value: total },
                { label: "Batas waktu", value: until },
              ],
              ctaLabel: "Lanjutkan Pembayaran",
              footnote: "Jangan melakukan pembayaran ganda. Status akan terkonfirmasi otomatis setelah pembayaran masuk.",
            },
          );
        }
      } catch (err) {
        console.warn("Notifikasi email QRIS tertunda gagal dijadwalkan", err.message);
      }
    } catch {
      // A timed-out generate may already have created a real invoice.
      change(draft.ref, p => { p.status = "review"; });
    }
  }

  async function reconcile(row, retry = false) {
    const data = await api("status", { transaction_id:row.id });
    const status = data.transaction_status ?? data.status;
    if (status === "pending") return;
    let verifiedAmount = data.amount;
    // Status can omit amount. Reconcile with the exact merchant transaction,
    // never by amount or three-digit code alone.
    if (status === "settlement" && data.transaction_id === row.id && data.amount == null) {
      change(row.ref, p => {
        if (p.status === "pending" || (p.status === "review" && !p.reason)) p.status = "verifying";
      });
      const history = await api("transactions");
      const matches = history.transactions.filter(t => t.id === row.id);
      if (!matches.length || (matches.length === 1 && matches[0].status === "pending")) return;
      const entry = matches[0];
      if (matches.length === 1 && entry.status === "settlement" &&
          entry.currency === "IDR" && entry.payment_type === "qris") verifiedAmount = entry.amount;
    }
    change(row.ref, (p,d) => {
      if (p.id !== row.id || p.status === "creating" || (p.status === "review" && p.reason && !retry)) return;
      if (retry && (p.status !== "review" || status !== "settlement")) return;
      if ((data.transaction_id != null && data.transaction_id !== p.id) ||
          (data.order_id != null && data.order_id !== p.order) ||
          (data.amount != null && Number(data.amount) !== p.amount)) {
        p.reason = "Identitas atau nominal tidak cocok";
        p.status = "review";
        return;
      }
      if (["expire","cancel"].includes(status)) {
        if (p.status !== "pending") return;
        p.status = Date.now() >= deadline(p) ? "expire" : status;
        return;
      }
      if (status !== "settlement" || data.transaction_id !== p.id || Number(verifiedAmount) !== p.amount ||
          d.qris.some(other => other !== p && other.id === p.id)) {
        p.reason = "Bukti pembayaran tidak cocok";
        p.status = "review";
        return;
      }
      if ([d.rooms, d.topups].some(list => list?.some(entry => entry.paymentRef === p.ref))) {
        p.reason = "Referensi telah tercatat. Cocokkan jurnal pembayaran.";
        p.status = "review";
        return;
      }
      const user = { name:p.name, role:"buyer" };
      const next = structuredClone(d);
      let log;
      try {
        check(!d.blocked.includes(p.name));
        log = applyAction(next,user,p.action,p.x,accounts(),undefined,true);
        const item = p.action === "order" ? next.rooms[0] : next.topups[0];
        check(item.total + (p.invoice ? p.code : 0) === p.amount && item.s === p.seller);
        if (p.action === "order" && p.warrantySnapshot) {
          const { warranty, warrantyEnabled, warrantyDays } = p.warrantySnapshot;
          Object.assign(item, { warranty, warrantyEnabled, warrantyDays });
        }
        item.total = p.amount;
        item.paymentRef = p.ref;
        item.paymentCode = p.code;
      } catch {
        // Paid, but stock, shop status or price changed. No partial stock writes.
        p.reason = "Pembayaran diterima, pencatatan transaksi gagal";
        p.status = "review";
        return;
      }
      delete p.reason;
      p.status = "settlement";
      p.paidAt = Date.now();
      d.products = next.products;
      d.rooms = next.rooms;
      d.topups = next.topups;
      d.logs.unshift({ t:p.paidAt, action:p.name + " · " + log + " · " + label(p) + " · " + p.id });
      activity(mail,d,user,p.action,p.x,"http://127.0.0.1:" + port);
    });
  }
  let running = false;
  const nextPoll = new Map();
  async function poll() {
    if (running) return;
    running = true;
    try {
      for (const row of load().qris || []) {
        const age = Date.now() - row.time;
        if (!active(row)) { nextPoll.delete(row.ref); continue; }
        if (nextPoll.get(row.ref) > Date.now()) continue;
        nextPoll.set(row.ref, Date.now() + (age < 120000 ? 3000 : age < 300000 ? 5000 : 10000));
        if (row.status === "verifying" || (row.status === "review" && row.id && !row.reason)) {
          try { await reconcile(row); }
          catch { console.warn("Riwayat QRIS belum tersedia", row.ref); }
          continue;
        }
        if (row.status === "creating" && age > 60000)
          change(row.ref,p => { if (p.status === "creating") p.status = "review"; });
        if (row.status !== "pending") continue;
        schedule(row);
        try {
          await reconcile(row);
          if (age > 1800000 && load().qris.some(p => p.ref === row.ref && p.status === "pending"))
            change(row.ref,p => { p.status = "review"; });
        }
        catch { console.warn("Cek status QRIS tertunda", row.ref); }
      }
    } catch { console.warn("Rekonsiliasi QRIS tertunda."); }
    finally { running = false; }
  }
  if (background) {
    void poll();
    setInterval(poll, 3000).unref();
  }
  const requests = new Map();
  async function manage(user, ref, operation) {
    check(user.role === "buyer", "Khusus buyer.",403);
    check(operation === "check" || operation === "cancel");
    const row = load().qris?.find(p => p.name === user.name);
    check(row && row.ref === ref, "Tagihan tidak ditemukan.",404);
    if (row.status !== "pending") return;
    check(!requests.has(ref), "Pemeriksaan sedang berlangsung. Tunggu sebentar.",429);
    requests.set(ref, true);
    try {
      if (operation === "cancel" || Date.now() >= deadline(row)) await cancelPending(row);
      else await reconcile(row);
    } catch {
      check(false, "Status belum terkonfirmasi. Jangan bayar ulang. Coba cek lagi nanti.",503);
    } finally {
      setTimeout(() => requests.delete(ref), 3000).unref();
    }
  }
  async function sync(ref) {
    const row = load().qris?.find(p => p.ref === ref);
    check(row?.id && row.action === "topup", "Invoice top up tidak ditemukan.");
    if (row.status !== "settlement") await reconcile(row);
    const state = load();
    const entries = state.topups.filter(t => t.paymentRef === ref);
    check(state.qris.find(p => p.ref === ref).status === "settlement" && entries.length === 1,
      "Pembayaran belum terverifikasi.");
    return { status:"settlement", credited:entries[0].amount, count:entries.length };
  }
  const retries = new Set();
  async function retry(user, ref) {
    check(user.role === "admin", "Khusus admin.", 403);
    check(typeof ref === "string" && !retries.has(ref), "Pemeriksaan sedang berjalan.", 409);
    const row = transaction(() => {
      const d = load();
      const p = d.qris?.find(entry => entry.ref === ref);
      check(p?.id && p.status === "review" && p.reason === "Pembayaran diterima, pencatatan transaksi gagal",
        "Transaksi tidak dapat diproses ulang.", 409);
      check(!p.retryAt || Date.now() - p.retryAt >= 30000, "Tunggu 30 detik sebelum mencoba lagi.", 429);
      p.retryAt = Date.now();
      d.logs.unshift({t:p.retryAt, action:user.name + " meminta rekonsiliasi QRIS " + ref});
      persist(d);
      return p;
    });
    retries.add(ref);
    try {
      await reconcile(row, true);
      check(load().qris.find(entry => entry.ref === ref)?.status === "settlement",
        "Belum tercatat. Cocokkan transaksi dengan gateway sebelum mencoba lagi.", 409);
    } finally { retries.delete(ref); }
  }
  return { create, manage, sync, retry };
}
