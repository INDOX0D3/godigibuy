import { shopStatus } from "./shopHours.js";
import { sellers } from "./accounts.js";
import { adjustments, sellerFunds } from "./payout.js";
import { maxAmount, transactionCost, topUpCost } from "./limits.js";
import { productOptions, validateOptions, selectedDetails, games, readWarranty } from "./variants.js";
import {
  awaitingSeller,
  disputeOpensAt,
  reportDeadline,
  releasable,
  activeReport,
} from "./orders.js";
export function check(
  valid,
  message = "Permintaan tidak valid.",
  status = 422,
) {
  if (!valid)
    throw Object.assign(new Error(message), { status, publicMessage: message });
}
export function clean(txt, limit, empty = false) {
  check(
    typeof txt === "string" &&
      txt.trim().length <= limit &&
      (empty || txt.trim().length),
    "Periksa isian dan panjang teks.",
  );
  return txt.trim();
}
const number = (x, min = 0) => Number.isSafeInteger(x) && x >= min && x <= maxAmount;
const refund = (r) => ["Dibatalkan", "Dana dikembalikan"].includes(r.status);
function balance(d, name) {
  let sum = d.topups.reduce((s, t) => s + (t.buyer === name ? t.amount : 0), 0);
  for (const r of d.rooms) {
    if (r.s === name && r.custom && r.status === "Selesai") sum += r.price;
    if (r.buyer === name && r.total) {
      if (r.method === "Saldo") sum -= r.total;
      if (refund(r)) sum += r.total;
    }
  }
  return sum + adjustments(d, name);
}
export function availableFunds(d, user) {
  return user.role === "seller"
    ? sellerFunds(d, user.name).withdrawable
    : balance(d, user.name);
}
export function applyAction(d, user, action, x, users, file, paid = false) {
  const { name, role } = user,
    admin = role === "admin",
    buyer = role === "buyer";
  const t = Date.now();
  const product = d.products.find((p) => p.id === x.id);
  if (action === "adjustBalance" && admin) {
    const target = users.find(u => u.name === x.account && ["seller", "buyer"].includes(u.role));
    check(target, "Akun tidak ditemukan.");
    const before = availableFunds(d, target);
    check(x.expected === before, "Saldo berubah. Buka ulang koreksi saldo.");
    check(["add", "set"].includes(x.mode) && number(x.value, x.mode === "add" ? 1 : 0),
      "Masukkan nominal rupiah yang valid.");
    const after = x.mode === "add" ? before + x.value : x.value;
    check(Number.isSafeInteger(after) && after >= 0 && after !== before, "Saldo akhir tidak valid atau tidak berubah.");
    const reason = clean(x.reason, 300);
    d.adjustments ??= [];
    d.adjustments.unshift({ account: target.name, amount: after - before, t, before, after, admin: name, reason });
    return "Koreksi saldo " + target.role + " " + target.name + " Rp" + before + " → Rp" + after + " · " + reason;
  }
  if (action === "buyerStatus" && admin) {
    check(users.some(u => u.name === x.account && u.role === "buyer"), "Buyer tidak ditemukan.");
    check(typeof x.suspend === "boolean" && x.suspend !== d.blocked.includes(x.account),
      "Status akun sudah berubah.");
    const reason = clean(x.reason, 300);
    if (x.suspend) d.blocked.push(x.account);
    else d.blocked = d.blocked.filter(n => n !== x.account);
    return (x.suspend ? "Suspend buyer " : "Aktifkan buyer ") + x.account + " · " + reason;
  }
  if (action === "fees" && admin) {
    check(
      Number.isFinite(x.platformPercent) &&
        x.platformPercent >= 0 &&
        x.platformPercent <= 100 &&
        number(x.esc),
    );
    d.platformPercent = x.platformPercent;
    d.esc = x.esc;
    return "Biaya diperbarui";
  }
  if (action === "block" && admin) {
    check(
      sellers.includes(x.s) ||
        users.some((u) => u.name === x.s && u.role === "seller"),
    );
    d.blocked = x.off
      ? [...new Set([...d.blocked, x.s])]
      : d.blocked.filter((s) => s !== x.s);
    return x.s + (x.off ? " dinonaktifkan" : " diaktifkan");
  }
  if (action === "moderate" && admin) {
    check(
      product &&
        ["Pending", "Approved", "Rejected", "Revisi"].includes(x.status),
    );
    if (x.status === "Approved" && product.status !== "Approved")
      product.publishedAt ??= t;
    product.status = x.status;
    product.moderationReason = clean(x.reason || "", 500, true);
    return product.name + " · " + x.status;
  }
  if (action === "product" && role === "seller") {
    check(!product || product.s === name);
    if (product) {
      check(x.expectedStock === product.stock, "Stok berubah. Periksa stok terbaru sebelum menyimpan.", 409);
      if (product.variants?.some(o=>o.stock!=null))
        check(JSON.stringify(x.expectedInventory)===JSON.stringify(product.variants.map(o=>o.stock ?? null)),
          "Stok variasi berubah. Periksa kembali stok.",409);
      check(x.expectedRevision === (product.revision ?? 0), "Produk sudah diedit. Muat ulang sebelum menyimpan.", 409);
    }
    check(number(x.stock) && [1, 6, 7].includes(x.c));
    if (x.c === 7) check(games.includes(x.game), "Pilih subkategori game.");
    const options = x.variants ?? [{ v: x.v, price: x.price }];
    const error = validateOptions(options);
    check(!error, error);
    function normalizeWarranty(input, original, inherit = false) {
      const fields = readWarranty(input, inherit);
      check(fields && (!fields.warranty || fields.warrantyEnabled !== undefined ||
        (original?.warrantyEnabled === undefined && original?.warranty?.trim() === fields.warranty)),
        "Durasi garansi harus berupa bilangan bulat positif dalam hari.");
      return fields;
    }
    const warranty = normalizeWarranty(x, product);
    const variants = options.map((o, index) => ({
      v: o.v.trim(), price:o.price, stock:o.stock ?? undefined, desc:o.desc?.trim(), duration:o.duration?.trim(),
      ...normalizeWarranty(o, product?.variants?.find(v => v.v === o.v.trim()) ?? product?.variants?.[index], true)
    }));
    const separate = variants[0].stock != null;
    const stock = separate ? variants.reduce((sum,o) => sum + o.stock,0) : x.stock;
    check(number(stock), "Total stok tidak valid.");
    if (product && separate) check(!d.rooms.some(r => r.pid === product.id && r.price && !refund(r) && r.status !== "Selesai" && !variants.some(o=>o.v===r.v)),
      "Pertahankan nama variasi yang masih memiliki pesanan berjalan.");
    const photo =
      product && x.photo === product.photo
        ? product.photo
        : file(x.photo, true);
    const item = {
      ...product,
      id: product?.id || t,
      createdAt: product?.createdAt || (product ? undefined : t),
      publishedAt: product?.publishedAt ?? (product?.status === "Approved" ? product.createdAt || product.id : undefined),
      revision: (product?.revision ?? 0) + 1,
      s: name,
      photo,
      variants,
      extra: null,
      price: variants[0].price,
      stock,
      game: x.c === 7 ? x.game : undefined,
      eta: clean(x.eta || "", 100, true),
      c: x.c,
      name: clean(x.name, 160),
      desc: clean(x.desc, 8000),
      ...warranty,
      v: variants[0].v,
      terms: clean(x.terms || "", 4000, true),
      status: "Pending",
      moderationReason: "",
    };
    d.products = [item, ...d.products.filter((p) => p !== product)];
    return "Pengajuan produk " + item.name;
  }
  if (action === "topup" && buyer) {
    const cost = topUpCost(x.amount);
    check(cost && (x.total == null || x.total === cost.total) && (x.fee == null || x.fee === cost.fee) && Number.isSafeInteger(balance(d, name) + x.amount),
      "Periksa nominal top up dan saldo akhir.");
    const {fee} = cost;
    if (x.requestId != null) {
      check(typeof x.requestId === "string" && /^[a-f0-9-]{36}$/.test(x.requestId), "ID pembayaran tidak valid.");
      check(!d.topups.some(row => row.requestId === x.requestId), "Top up sudah diproses.",409);
    }
    d.topups.unshift({
      buyer: name,
      requestId: x.requestId,
      t,
      amount: x.amount,
      fee,
      total: x.amount + fee,
    });
    return (paid ? "Top up QRIS " : "Simulasi top up ") + x.amount;
  }
  if (action === "order" && buyer) {
    check(Number.isSafeInteger(x.id));
    check(!d.rooms.some((r) => r.id === x.id) && (paid || Math.abs(x.id - t) < 600000));
    const r = {
      id: x.id,
      buyer: name,
      messages: [],
      esc: !!x.esc,
      price: 0,
      total: 0,
      status: "Chat",
    };
    if (x.shopChat === true) {
      check(
        typeof x.s === "string" &&
          x.s !== name &&
          !d.blocked.includes(x.s) &&
          (sellers.includes(x.s) ||
            users.some((u) => u.name === x.s && u.role === "seller")),
        "Toko tidak tersedia.",
      );
      check(
        !d.rooms.some(
          (old) => old.shopChat && old.s === x.s && old.buyer === name,
        ),
        "Percakapan toko sudah tersedia.",
      );
      Object.assign(r, {
        shopChat: true,
        s: x.s,
        esc: false,
        name: "Chat toko",
        v: "Umum",
      });
    } else if (x.custom) {
      check(
        x.s !== name &&
          !d.blocked.includes(x.s) &&
          users.some((u) => u.name === x.s && ["buyer","seller"].includes(u.role)),
      );
      check(number(x.price, 1));
      Object.assign(r, {
        s: x.s,
        custom: true,
        esc: true,
        price: x.price,
        name: clean(x.name, 120),
        note: clean(x.note, 1500),
        v: "Rekber langsung",
      });
    } else {
      const p = d.products.find((p) => p.id === x.pid);
      check(
        p && p.status === "Approved" && !d.blocked.includes(p.s),
        "Produk tidak tersedia.",
      );
      const variant = productOptions(p).find((item) => item.v === x.v);
      check(variant, "Variasi tidak tersedia. Pilih ulang variasi.");
      Object.assign(r, { pid: p.id, s: p.s, name: p.name, v: x.v });
      if (x.method) {
        const details = selectedDetails(p, variant);
        check(details.stock > 0 && p.stock > 0, "Stok habis.");
        r.warranty = details.warranty;
        r.warrantyEnabled = details.warrantyEnabled;
        r.warrantyDays = details.warrantyDays;
        r.duration = details.duration;
        r.eta = p.eta;

        r.price = variant.price;
      } else r.esc = false;
    }
    if (r.price) {
      if (sellers.includes(r.s) || users.some(u => u.name === r.s && u.role === "seller"))
        check(shopStatus(d, r.s) === "open", "Toko sedang tutup. Pesanan baru belum bisa dibuat.");
      if (r.custom) {
        check(x.agreed === true, "Setujui ketentuan Rekber terlebih dahulu.");
        r.buyerAgreedAt = t;
      }
      check(["Saldo", "QRIS"].includes(x.method));
      r.method = x.method;
      Object.assign(r, transactionCost(r.price,d,r.esc));
      check(["platformFee","escFee","price"].every(key => x[key] == null || x[key] === r[key]), "Rincian biaya berubah.");
      check(x.total === r.total, "Total berubah. Periksa kembali.");
      check(
        r.method !== "Saldo" || balance(d, name) >= r.total,
        "Saldo belum cukup.",
      );
      if (r.pid) {
        const p = d.products.find(p => p.id === r.pid);
        const option = p.variants?.find(o => o.v === r.v);
        if (option?.stock != null) option.stock--;
        p.stock--;
      }
      r.createdAt = t;
      r.status = r.custom ? "Menunggu" : r.esc ? "Dana ditahan" : "Dibayar";
    }
    d.rooms.unshift(r);
    return r.status + " · " + r.name;
  }
  if (action === "room") {
    const r = d.rooms.find((r) => r.id === x.id);
    check(r, "Transaksi tidak ditemukan.", 404);
    const owner = r.buyer === name,
      recipient = r.s === name;
    check(
      owner || recipient || (admin && r.price),
      "Tidak memiliki akses.",
      403,
    );
    if (x.message) {
      const m = x.message;
      const text = clean(m.text || "", 5000, true);
      check(text || m.url);
      r.messages.push({
        who: admin ? "Admin" : name,
        t,
        text,
        ...(m.url
          ? { url: file(m.url), filename: clean(m.filename || "Lampiran", 200) }
          : {}),
      });
      return "Pesan di ruang " + r.id;
    }
    if (x.rating) {
      check(
        owner &&
          r.status === "Selesai" &&
          !r.rating &&
          !r.custom &&
          Number.isInteger(x.rating) &&
          x.rating >= 1 &&
          x.rating <= 5,
      );
      Object.assign(r, {
        rating: x.rating,
        review: clean(x.review, 2000),
        reviewedAt: t,
      });
      return "Ulasan " + r.name;
    }
    const from = r.status,
      to = x.status;
    if (x.releaseFunds === true) {
      check(admin && releasable(r), "Dana Rekber tidak dapat dirilis.", 403);
      r.status = "Selesai";
      r.completedAt = t;
      r.releasedBy = name;
      r.messages.push({
        who: "Admin",
        t,
        text: "Dana Rekber sudah dirilis ke " + r.s + ".",
      });
      return "Rilis Rekber #" + r.id + " ke " + r.s + " Rp" + r.price;
    }
    if (x.resolveReport) {
      check(
        admin && activeReport(r) && from !== "Dispute",
        "Laporan tidak dapat ditutup.",
        403,
      );
      const note = clean(x.resolveReport, 2000);
      r.report.closedAt = t;
      r.messages.push({
        who: "Admin",
        t,
        text: r.report.type + " ditutup. " + note,
      });
      return "Tutup " + r.report.type + " #" + r.id;
    }
    if (to === "Komplain" || to === "Dispute") {
      check(
        owner &&
          r.price &&
          r.delivery &&
          ["Dikirim", "Menunggu rilis admin", "Selesai"].includes(from) &&
          !r.report &&
          !r.refundDenial &&
          to === (r.esc ? "Dispute" : "Komplain"),
        "Laporan tidak tersedia untuk transaksi ini.",
        403,
      );
      if (r.esc)
        check(
          t >= disputeOpensAt(r),
          "Dispute tersedia 30 menit setelah pengiriman.",
          403,
        );
      check(
        t < reportDeadline(r),
        "Batas waktu pengajuan sudah berakhir.",
        403,
      );
      const reason = clean(x.reason, 2000);
      r.report = { type: to, openedAt: t };
      r.messages.push({ who: name, t, text: to + " diajukan. " + reason });
      if (r.esc && from !== "Selesai") r.status = "Dispute";
      return to + " #" + r.id;
    }
    const waiting = awaitingSeller(r);
    const ready = from === "Disetujui";
    const decision = admin && r.esc && from === "Dispute";
    const allowed = {
      Disetujui: recipient && waiting,
      Dikirim: recipient && ready,
      Dibatalkan: (owner || recipient) && (ready || waiting),
      Selesai: decision || (owner && from === "Dikirim"),
      "Dana dikembalikan": decision,
    };
    check(allowed[to] === true, "Perubahan status tidak diizinkan.", 403);
    if (decision && r.report) r.report.closedAt = t;
    if (to === "Disetujui") {
      if (r.custom) check(x.agreed === true, "Setujui ketentuan Rekber terlebih dahulu.");
      r.acceptedAt = t;
    }
    if (to === "Dikirim") {
      const text = clean(x.delivery?.text || "", 5000, true);
      const url = x.delivery?.url;
      check(text || url, "Isi detail produk atau lampirkan berkas.");
      r.delivery = {
        text,
        t,
        ...(url
          ? {
              url: file(url),
              filename: clean(x.delivery.filename || "Lampiran", 200),
            }
          : {}),
      };
      r.messages.push({
        who: name,
        t,
        text: "Produk dikirim. Buka detail pengiriman untuk memeriksanya.",
      });
    }
    if (owner && to === "Selesai" && !decision) {
      r.confirmedAt = t;
      if (r.esc) {
        r.status = "Menunggu rilis admin";
        r.messages.push({
          who: name,
          t,
          text: "Penerimaan dikonfirmasi. Dana Rekber menunggu rilis admin.",
        });
        return "Konfirmasi penerimaan #" + r.id;
      }
    }
    r.status = to;
    if (to === "Selesai") {
      r.completedAt = t;
      if (decision) r.releasedBy = name;
      if (decision)
        r.refundDenial = {
          reason: clean(x.refundDenial?.reason || "", 500, true),
        };
    }
    if (refund(r)) {
      r.refundedAt = t;
      const p = d.products.find((p) => p.id === r.pid);
      if (p) {
        const option = p.variants?.find(o => o.v === r.v);
        if (option?.stock != null) option.stock++;
        p.stock++;
      }
    }
    return r.name + " · " + to;
  }
  check(false, "Tidak memiliki akses.", 403);
}
