import React, { useRef, useState } from "react";
import { X, Copy, Check, Landmark } from "lucide-react";
import { RatingStar } from "./RatingStar.jsx";
import { createPortal } from "react-dom";
import { transferAmount } from "./payout.js";
import { username } from "./accounts.js";

const scores = [1, 2, 3, 4, 5];
const labels = [
  "Pilih jumlah bintang",
  "Sangat buruk",
  "Buruk",
  "Cukup",
  "Bagus",
  "Sangat bagus",
];
export function Stars({ value }) {
  return (
    <span
      className="review-stars"
      role="img"
      aria-label={value + " dari 5 bintang"}
    >
      {scores.map((n) => (
        <RatingStar key={n} filled={n <= value} />
      ))}
    </span>
  );
}

export function ReviewEditor({ order, update, busy }) {
  const dialog = useRef(null);
  const [rating, rate] = useState(0),
    [hover, preview] = useState(0),
    [text, write] = useState(""),
    [error, fail] = useState("");
  if (order.rating)
    return (
      <div className="review-prompt">
        <strong>Ulasan terkirim</strong>
        <Stars value={order.rating} />
      </div>
    );
  return (
    <div className="review-prompt">
      <strong>Bagaimana produknya?</strong>
      <button onClick={() => dialog.current.showModal()}>
        <RatingStar /> Beri ulasan
      </button>
      {createPortal(
        <dialog
          className="delivery-dialog review-editor"
          ref={dialog}
          aria-label="Beri ulasan"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rating) return fail("Pilih jumlah bintang dulu.");
              if (!text.trim())
                return fail("Tulis pengalamanmu dengan produk ini.");
              if (
                !(await update(
                  { rating, review: text.trim() },
                  "Ulasan disimpan",
                ))
              )
                fail("Ulasan belum terkirim. Coba lagi.");
            }}
          >
            <div className="row">
              <h2>Beri ulasan</h2>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => dialog.current.close()}
              >
                <X />
              </button>
            </div>
            <div>
              <strong>{order.name}</strong>
              <small>
                {order.v} · {username(order.s)}
              </small>
            </div>
            <div className="rating-scale">
              <div
                role="radiogroup"
                aria-label="Rating"
                onMouseLeave={() => preview(0)}
              >
                {scores.map((n) => (
                  <label key={n} onMouseEnter={() => preview(n)}>
                    <input
                      type="radio"
                      aria-label={n + " bintang"}
                      name="rating"
                      checked={rating === n}
                      onChange={() => {
                        rate(n);
                        fail("");
                        preview(0);
                      }}
                    />
                    <RatingStar filled={n <= (hover || rating)} />
                  </label>
                ))}
              </div>
              <b>{labels[hover || rating]}</b>
            </div>
            <label>
              Ulasan produk
              <textarea
                required
                rows={4}
                maxLength={2000}
                placeholder="Apa yang kamu suka atau perlu diperbaiki?"
                value={text}
                onChange={(e) => {
                  write(e.target.value);
                  fail("");
                }}
              />
              <small>{text.length}/2000</small>
            </label>
            {error && <div role="alert">{error}</div>}
            <button className="active" disabled={busy}>
              Kirim ulasan
            </button>
          </form>
        </dialog>,
        document.body,
      )}
    </div>
  );
}

function CopyValue({ value, label }) {
  const [copied, set] = useState(false);
  return (
    <button
      type="button"
      className="wd-copy"
      aria-label={"Salin " + label}
      onClick={async (e) => {
        const target = e.currentTarget;
        try {
          await navigator.clipboard.writeText(String(value));
          set(true);
          setTimeout(() => set(false), 1800);
        } catch {
          window.prompt("Salin " + label, String(value));
          target.focus();
        }
      }}
    >
      {copied ? (
        <>
          <Check />
          Disalin
        </>
      ) : (
        <Copy />
      )}
    </button>
  );
}

export function Destination({ w }) {
  return (
    <div className="wd-destination">
      <b>{w.bank || "Bank tidak tersedia"}</b>
      {w.destination ? (
        <>
          <div>
            <span>{w.destination.number}</span>
            <CopyValue value={w.destination.number} label="nomor rekening" />
          </div>
          <small>a.n. {w.destination.holder}</small>
        </>
      ) : (
        <small>
          Rekening belum terverifikasi {w.last4 && "•••• " + w.last4}
        </small>
      )}
    </div>
  );
}

export function Transfer({ w, save, busy, money }) {
  const dialog = useRef(null);
  const [failed, fail] = useState(false);
  if (!w.destination) return null;
  return (
    <>
      <button
        className="ops-add"
        disabled={busy}
        onClick={() => {
          fail(false);
          dialog.current.showModal();
        }}
      >
        Konfirmasi transfer
      </button>
      {createPortal(
        <dialog
          className="delivery-dialog wd-confirm"
          ref={dialog}
          aria-label="Konfirmasi transfer"
        >
          <h2>
            <Landmark /> Transfer manual
          </h2>
          <p>
            Pastikan dana sudah ditransfer ke rekening {username(w.s)}. Tombol ini hanya
            mencatat pembayaran.
          </p>
          <Destination w={w} />
          {w.fee > 0 && <p>Penarikan {money(w.amount)} sudah termasuk biaya admin {money(w.fee)}. Transfer hanya nominal bersih berikut.</p>}
          <div className="wd-total">
            {money(transferAmount(w))}
            <CopyValue value={transferAmount(w)} label="nominal" />
          </div>
          {failed && (
            <p role="alert">
              Gagal mencatat transfer. Periksa status sebelum mencoba lagi.
            </p>
          )}
          <div className="row">
            <button onClick={() => dialog.current.close()} disabled={busy}>
              Kembali
            </button>
            <button
              className="active"
              disabled={busy}
              onClick={async () => {
                if (
                  !(await save(
                    { reviewWithdrawal: { id: w.id, status: "Disetujui", netAmount:transferAmount(w) } },
                    "Transfer " +
                      money(transferAmount(w)) +
                      " untuk " +
                      w.s +
                      " dicatat",
                  ))
                )
                  fail(true);
              }}
            >
              Sudah ditransfer
            </button>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}

export function ReleaseFunds({ r, busy, save, money }) {
  const modal = useRef(null);
  const [failed, fail] = useState(false);
  return (
    <>
      <button
        className="active ops-add"
        disabled={busy}
        onClick={() => {
          fail(false);
          modal.current.showModal();
        }}
      >
        Rilis dana
      </button>
      {createPortal(
        <dialog
          className="delivery-dialog wd-confirm"
          aria-label="Rilis dana Rekber"
          ref={modal}
        >
          <h2>Rilis dana Rekber</h2>
          <p>
            #{r.id} · {r.name} · {r.v}
          </p>
          <p>
            Pembeli {username(r.buyer)} {r.confirmedAt ? "sudah" : "belum"} mengonfirmasi
            penerimaan.
          </p>
          <div className="wd-total">
            {money(r.price)} untuk {username(r.s)}
          </div>
          <p>
            Dana langsung tersedia untuk penerima. Pastikan produk dan bukti
            pengiriman sudah sesuai. Rilis dana tidak dapat dibatalkan.
          </p>
          {failed && (
            <p role="alert">Gagal merilis dana. Periksa status transaksi.</p>
          )}
          <div className="row">
            <button disabled={busy} onClick={() => modal.current.close()}>
              Kembali
            </button>
            <button
              className="active"
              disabled={busy}
              onClick={async () => {
                if (
                  !(await save(
                    { room: { id: r.id, releaseFunds: true } },
                    "Dana Rekber sudah dirilis",
                  ))
                )
                  fail(true);
              }}
            >
              Ya, rilis dana
            </button>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
