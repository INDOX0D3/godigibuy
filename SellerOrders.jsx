import { maxUploadBytes } from "./limits.js";
import { OrderThumb } from "./Shops.jsx";
import { username } from "./accounts.js";
import { releaseAt } from "./orders.js";
import React, { useRef, useState } from "react";
import { Send, MessageCircle, PackageCheck } from "lucide-react";
import { awaitingSeller, orderStatus } from "./orders.js";

const amount = (n) => "Rp" + n.toLocaleString("id-ID");
export function Fulfill({ order: r, busy, save, upload }) {
  const dialog = useRef(null),
    rejection = useRef(null);
  const [sending, setSending] = useState(false);
  const [rejectError, setRejectError] = useState("");
  const [error, setError] = useState("");
  const waiting = awaitingSeller(r);
  if (!waiting && r.status !== "Disetujui") return null;
  const change = (status, delivery) =>
    save(
      { room: { id: r.id, status, delivery, agreed: r.custom && status==="Disetujui", expectedStatus: r.status } },
      "Pesanan " + status.toLowerCase(),
    );
  async function send(e) {
    e.preventDefault();
    if (busy || sending) return;
    const form = e.currentTarget,
      file = form.elements.attachment.files[0],
      text = form.elements.detail.value.trim();
    if (!text && !file) return setError("Isi detail produk atau pilih berkas.");
    if (
      file &&
      (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(
        file.type,
      ) ||
        file.size > maxUploadBytes)
    )
      return setError("Gunakan JPG, PNG, WebP atau PDF maksimal 5 MB.");
    setSending(true);
    try {
      const url = await upload(file);
      if (await change("Dikirim", { text, url, filename: file?.name }))
        dialog.current?.close();
      else setError("Pengiriman gagal. Periksa status pesanan dan coba lagi.");
    } catch {
      setError("Lampiran gagal diunggah. Coba lagi.");
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      {waiting ? (
        <button
          className="active"
          disabled={busy}
          type="button"
          onClick={() => {
            if (!r.custom || confirm(r.name+" · "+amount(r.price)+"\n"+r.note+"\nSetujui catatan dan ketentuan Rekber? Dana ditahan sampai admin merilisnya.")) change("Disetujui");
          }}
        >
          <PackageCheck />
          Terima pesanan
        </button>
      ) : (
        <button
          className="active"
          disabled={busy}
          onClick={() => {
            setError("");
            dialog.current.showModal();
          }}
        >
          <Send />
          Kirim produk
        </button>
      )}
      <button
        className="cancel-order"
        disabled={busy}
        type="button"
        onClick={() => {
          setRejectError("");
          rejection.current.showModal();
        }}
      >
        {waiting ? "Tolak pesanan" : "Batalkan pesanan"}
      </button>
      <dialog
        className="delivery-dialog"
        ref={rejection}
        aria-label="Konfirmasi pembatalan"
        key={r.id + r.status}
      >
        <h2>{waiting ? "Tolak" : "Batalkan"} pesanan?</h2>
        <p>
          {r.name} - {username(r.buyer)}
        </p>
        <p>{amount(r.total)} akan dikembalikan ke saldo pembeli.</p>
        {rejectError && <p role="alert">{rejectError}</p>}
        <div className="row">
          <button
            type="button"
            disabled={busy}
            onClick={() => rejection.current.close()}
          >
            Kembali
          </button>
          <button
            type="button"
            className="cancel-order"
            disabled={busy}
            onClick={async () => {
              if (!(await change("Dibatalkan")))
                setRejectError(
                  "Gagal membatalkan pesanan. Periksa status dan coba lagi.",
                );
            }}
          >
            {waiting ? "Ya, tolak" : "Ya, batalkan"}
          </button>
        </div>
      </dialog>
      <dialog
        className="delivery-dialog"
        aria-label="Kirim produk"
        ref={dialog}
        onCancel={(e) => {
          if (sending) e.preventDefault();
        }}
      >
        <form onSubmit={send}>
          <h2>Kirim produk</h2>
          <div>
            <b>
              {r.name} · {r.v}
            </b>
            <small>
              Pembeli {username(r.buyer)} · #{r.id}
            </small>
          </div>
          <label>
            Detail pengiriman
            <textarea
              name="detail"
              rows={5}
              maxLength={5000}
              placeholder="Masukkan kode, tautan, atau petunjuk penggunaan produk."
            />
          </label>
          <label>
            Lampiran
            <input
              type="file"
              name="attachment"
              accept="image/jpeg,image/png,image/webp,application/pdf"
            />
          </label>
          <small>
            JPG, PNG, WebP, atau PDF hingga 5 MB. Pembeli akan menerima detail
            ini di ruang pesanan.
          </small>
          {error && <div role="alert">{error}</div>}
          <div className="row">
            <button
              type="button"
              disabled={sending}
              onClick={() => dialog.current.close()}
            >
              Kembali
            </button>
            <button className="active" disabled={busy || sending}>
              {sending ? "Mengirim…" : "Kirim sekarang"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function SellerOrders({ products, rooms, ...props }) {
  const [filter, setFilter] = useState("");
  const [q, setQuery] = useState("");
  const [limit, setLimit] = useState(10);
  const rows = rooms.filter((r) => r.price > 0);
  const visible = rows
    .filter(
      (r) =>
        (!filter || orderStatus(r) === filter) &&
        [r.id, r.name, r.buyer, r.v]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(awaitingSeller(b)) - Number(awaitingSeller(a)) || b.id - a.id,
    );
  return (
    <>
      <div className="order-controls">
        <input
          type="search"
          aria-label="Cari pesanan"
          placeholder="Cari nomor, produk, atau pembeli"
          value={q}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(10);
          }}
        />
        <select
          aria-label="Status pesanan"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setLimit(10);
          }}
        >
          <option value="">Semua status</option>
          {[
            "Menunggu konfirmasi",
            "Disetujui",
            "Dikirim",
            "Menunggu rilis admin",
            "Selesai",
            "Dibatalkan",
            "Dispute",
            "Dana dikembalikan",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {!visible.length && (
        <div className="table-empty">
          {rows.length
            ? "Tidak ada pesanan yang cocok."
            : "Belum ada pesanan masuk."}
        </div>
      )}
      {visible.slice(0, limit).map((r) => (
        <div className="sale-line" key={r.id}>
          <div className="row">
            <small>
              #{r.id} · {new Date(r.id).toLocaleString("id-ID")}
            </small>
            <span
              className="seller-status"
              data-status={awaitingSeller(r) ? "Pending" : r.status}
            >
              {orderStatus(r)}
            </span>
          </div>
          <div className="sale-product">
            <OrderThumb product={products.find((p) => p.id === r.pid)} />{" "}
            <b>
              {r.name} · {r.v}
            </b>
            <b>{amount(r.price)}</b>
          </div>
          <div>
            {username(r.buyer)} · {r.esc ? "Rekber" : "Langsung Bayar"}
          </div>
          {r.esc && ["Dikirim", "Menunggu rilis admin"].includes(r.status) && (
            <small>Dana Rekber ditahan sampai admin merilisnya.</small>
          )}
          {!r.esc && r.status === "Dikirim" && r.delivery && (
            <small>
              Cair saat konfirmasi atau otomatis pada{" "}
              {new Date(releaseAt(r)).toLocaleString("id-ID")}.
            </small>
          )}
          {r.note && (
            <details>
              <summary>Catatan pembeli</summary>
              {r.note}
            </details>
          )}
          <div className="fulfill">
            <a href={"#room/" + r.id + "/seller"}>
              <MessageCircle />
              Buka chat
            </a>
            <Fulfill order={r} {...props} />
          </div>
        </div>
      ))}
      {limit < visible.length && (
        <button onClick={() => setLimit(limit + 10)}>
          Tampilkan lebih banyak
        </button>
      )}
    </>
  );
}
