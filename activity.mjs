import { username } from "./accounts.js";
import { transferAmount } from "./payout.js";

export function orderNotice(mail, room, title, origin) {
  const text = "Pesanan #" + room.id + " · " + title + ". Buka ruang transaksi untuk melihat detail.";
  for (const person of new Set([room.buyer, room.s])) {
    if (person) {
      mail.alert(person, title + " di GoDigiBuy", text, "room/" + room.id, origin, {
        badge: "Pesanan",
        title,
        details: [
          { label: "ID Pesanan", value: "#" + room.id },
          { label: "Status", value: title },
        ],
        ctaLabel: "Buka Pesanan",
      });
    }
  }
}

export function activity(mail, data, actor, action, payload, origin) {
  const send = (to, title, body, path, meta) => mail.alert(to, title, body, path, origin, meta);
  const x = payload;
  if (action === "order") {
    const r = data.rooms[0];
    if (!r.price) return; // Opening an empty chat is not a message.
    const totalText = r.total ? "Rp" + Number(r.total).toLocaleString("id-ID") : null;
    send(r.s, "Pesanan baru di GoDigiBuy", "Pesanan #" + r.id + " dari " + username(r.buyer) + " menunggu tanggapanmu.", "room/" + r.id, {
      badge: "Orderan Masuk",
      title: "Ada pesanan baru masuk",
      details: [
        { label: "ID Pesanan", value: "#" + r.id },
        { label: "Pembeli", value: username(r.buyer) },
        ...(r.name ? [{ label: "Produk", value: r.name }] : []),
        ...(totalText ? [{ label: "Total", value: totalText }] : []),
      ],
      ctaLabel: "Tanggapi Pesanan",
    });
    send(r.buyer, "Pesanan berhasil dibuat", "Pesanan #" + r.id + " menunggu persetujuan " + username(r.s) + ".", "room/" + r.id, {
      badge: "Pesanan",
      title: "Pesanan berhasil dibuat",
      details: [
        { label: "ID Pesanan", value: "#" + r.id },
        { label: "Toko", value: username(r.s) },
        ...(totalText ? [{ label: "Total", value: totalText }] : []),
      ],
      ctaLabel: "Lihat Pesanan",
    });
    return;
  }
  if (action === "room") {
    const r = data.rooms.find(item => item.id === x.id);
    if (!r) return;
    if (x.message) {
      const author = actor.role === "admin" ? "Admin GoDigiBuy" : username(actor.name);
      const channel = r.price ? "chat pesanan" : "chat umum";
      for (const recipient of new Set([r.s, r.buyer])) {
        if (!recipient || recipient === actor.name) continue;
        send(recipient, "Pesan baru di " + channel, author + " mengirim pesan di " + channel +
          ". Buka GoDigiBuy untuk membacanya.", "room/" + r.id, {
          badge: "Chat Baru",
          title: "Pesan baru di " + channel,
          details: [
            { label: "Pengirim", value: author },
            { label: "Ruang", value: r.price ? "Pesanan #" + r.id : "Chat umum" },
          ],
          ctaLabel: "Balas Pesan",
        });
      }
    } else if (x.rating) {
      send(r.s, "Ulasan baru di GoDigiBuy", "Pembeli memberi ulasan untuk pesanan #" + r.id + ".", "room/" + r.id);
    } else if (r.price) {
      const title = x.resolveReport ? "Laporan ditutup"
        : x.releaseFunds ? "Dana rekber dirilis"
        : ["Komplain", "Dispute"].includes(x.status) ? x.status + " diajukan"
        : r.status === "Menunggu rilis admin" ? "Penerimaan dikonfirmasi"
        : r.status === "Dana dikembalikan" ? "Dana dikembalikan"
        : "Pesanan " + r.status.toLowerCase();
      orderNotice(mail, r, title, origin);
    }
    return;
  }
  if (action === "moderate") {
    const item = data.products.find(p => p.id === x.id);
    send(item.s, "Hasil moderasi produk", "Status pengajuan produk diperbarui menjadi " + item.status + ".", "seller");
  } else if (action === "reviewWithdrawal" || action === "requestWithdrawal") {
    const item = action === "requestWithdrawal" ? data.withdraw[0] : data.withdraw.find(w => w.id === x.id);
    const rupiah = value => "Rp" + value.toLocaleString("id-ID");
    const detail = item.status === "Ditolak"
      ? "Saldo " + rupiah(item.amount) + " dikembalikan penuh tanpa potongan."
      : "Pengajuan " + rupiah(item.amount) + " termasuk biaya admin " + rupiah(item.fee ?? 0) +
        ". Nominal transfer bersih " + rupiah(transferAmount(item)) + ".";
    send(item.s, "Pembaruan penarikan saldo", "Status penarikan saldo berubah menjadi " + item.status + ". " + detail, "seller/withdraw");
  } else if (action === "topup" || action === "adjustBalance") {
    const target = action === "adjustBalance" ? x.account : actor.name;
    const seller = mail.account(target)?.role === "seller";
    send(target, "Pembaruan saldo GoDigiBuy", action === "topup" ? "Top up saldo berhasil." : "Admin melakukan koreksi saldo.", seller ? "seller/withdraw" : "wallet");
  } else if (action === "registerBank") {
    send(actor.name, "Rekening penarikan terdaftar", "Rekening penarikan toko sudah disimpan.", "seller/withdraw");
  } else if (action === "block" || action === "buyerStatus") {
    const target = action === "block" ? x.s : x.account;
    send(target, "Status akun GoDigiBuy", data.blocked.includes(target) ? "Akun dinonaktifkan." : "Akun diaktifkan kembali.", "login");
  }
}
