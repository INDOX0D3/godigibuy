import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PackageCheck, ChevronRight, Paperclip, X, Clock } from "lucide-react";
import { disputeOpensAt, reportDeadline } from "./orders.js";

export default function DeliveryMessage({ order, buyer, busy, update }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [clock, setClock] = useState(Date.now);
  const [decision, setDecision] = useState("");
  const [failed, setFailed] = useState(false);
  const { delivery, esc, status } = order;
  const pending = buyer && status === "Dikirim";
  const [reason, setReason] = useState("");
  const type = esc ? "Dispute" : "Komplain";
  const eligible =
    buyer &&
    (pending || status === "Menunggu rilis admin" || status === "Selesai") &&
    !order.report &&
    !order.refundDenial;
  const deadline = reportDeadline(order);
  const expired = clock >= deadline;
  const seconds = Math.max(
    0,
    Math.ceil((disputeOpensAt(order) - clock) / 1000),
  );
  const countdown = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const ticking = open && eligible && !expired;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  async function submit() {
    if (
      busy ||
      !decision ||
      (decision === "Selesai"
        ? !pending
        : !eligible || expired || !reason.trim())
    )
      return;
    if (
      await update(
        { status: decision, ...(decision !== "Selesai" && { reason }) },
        decision === "Selesai" ? "Penerimaan dikonfirmasi" : type + " diajukan",
      )
    )
      dialog.current?.close();
    else setFailed(true);
  }
  return (
    <>
      <button
        type="button"
        className="delivery-link"
        aria-haspopup="dialog"
        onClick={() => {
          setClock(Date.now());
          setDecision("");
          setFailed(false);
          setOpen(true);
          dialog.current.showModal();
        }}
      >
        <PackageCheck />
        <span>
          Produk dikirim<strong>Lihat detail pengiriman</strong>
        </span>
        <ChevronRight />
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="delivery-dialog receipt"
          aria-label="Detail pengiriman"
          onClose={() => setOpen(false)}
        >
          {open && (
            <>
              <div className="row">
                <h2>Detail pengiriman</h2>
                <button
                  aria-label="Tutup"
                  onClick={() => dialog.current.close()}
                >
                  <X />
                </button>
              </div>
              <strong>{order.name}</strong>
              <small>
                {order.s} ·{" "}
                {new Date(delivery.t).toLocaleString("id-ID", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </small>
              <div className="delivery-info">
                {delivery.text && <p>{delivery.text}</p>}
                {delivery.url && (
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href={delivery.url}
                  >
                    <Paperclip /> {delivery.filename || "Buka lampiran"}
                  </a>
                )}
              </div>
              {order.report && (
                <small>
                  {order.report.type}{" "}
                  {order.report.closedAt ? "ditutup" : "sedang ditinjau admin"}.
                  Lihat perkembangan di chat.
                </small>
              )}
              {eligible && (
                <small>
                  {expired
                    ? "Batas pengajuan " + type + " sudah berakhir."
                    : type +
                      " tersedia hingga " +
                      new Date(deadline).toLocaleString("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }) +
                      " (" +
                      (esc ? 30 : 7) +
                      " hari setelah pengiriman)."}
                </small>
              )}
              {pending || (eligible && !expired) ? (
                <>
                  {failed && (
                    <p role="alert">
                      Gagal memperbarui pesanan. Periksa status dan coba lagi.
                    </p>
                  )}
                  {decision ? (
                    <>
                      <p>
                        {decision === "Selesai"
                          ? esc
                            ? "Produk sudah sesuai? Setelah kamu konfirmasi, dana tetap ditahan sampai admin merilisnya."
                            : "Produk sudah sesuai? Konfirmasi akan menyelesaikan pesanan dan meneruskan dana ke seller."
                          : esc && status !== "Selesai"
                            ? "Dana tetap ditahan selama admin meninjau Dispute."
                            : "Admin akan menindaklanjuti kendala dengan seller. Laporan ini tidak menahan atau mengembalikan dana."}
                      </p>
                      {decision !== "Selesai" && (
                        <label className="report-note">
                          Kendala yang dialami
                          <textarea
                            maxLength={2000}
                            rows={4}
                            placeholder="Jelaskan kendala. Bukti bisa dikirim lewat chat."
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                          />
                        </label>
                      )}
                      <div className="row">
                        <button
                          disabled={busy}
                          onClick={() => {
                            setDecision("");
                            setFailed(false);
                          }}
                        >
                          Kembali
                        </button>
                        <button
                          className="active"
                          disabled={
                            busy || (decision !== "Selesai" && !reason.trim())
                          }
                          onClick={submit}
                        >
                          {decision === "Selesai" ? "Ya, terima" : "Ya, ajukan"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {eligible && esc && seconds > 0 && (
                        <small className="receipt-timer">
                          <Clock />
                          Dispute tersedia dalam {countdown} (30 menit setelah
                          pengiriman).
                        </small>
                      )}
                      <div className="receipt-actions">
                        {pending && (
                          <button
                            className="active"
                            disabled={busy}
                            onClick={() => setDecision("Selesai")}
                          >
                            Terima dan konfirmasi barang
                          </button>
                        )}
                        {eligible && !expired && (
                          <button
                            disabled={busy || (esc && seconds > 0)}
                            onClick={() => setDecision(type)}
                          >
                            Ajukan {type}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <small>Status pesanan · {status}</small>
              )}
            </>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}

export function ResolveReport({ report, update, busy }) {
  const modal = useRef(null);
  const [note, setNote] = useState("");
  return (
    <>
      <button className="active" onClick={() => modal.current.showModal()}>
        Tutup {report.type}
      </button>
      {createPortal(
        <dialog ref={modal} className="delivery-dialog">
          <h2>Tutup {report.type}</h2>
          <p>
            Hasil tindak lanjut akan masuk ke chat pembeli dan seller. Status
            pembayaran tetap sama.
          </p>
          <label className="report-note">
            Hasil tindak lanjut
            <textarea
              rows={4}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="row">
            <button onClick={() => modal.current.close()}>Kembali</button>
            <button
              className="active"
              disabled={busy || !note.trim()}
              onClick={() => update({ resolveReport: note }, "Laporan ditutup")}
            >
              Kirim & tutup
            </button>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
