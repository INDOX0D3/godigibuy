import { maxUploadBytes } from "./limits.js";
import {
  ProductFacts,
  ProductImage,
  rememberProductSize,
  ProductText,
  BuyerThreads,
  ChatRetention,
  SuggestedQuestions,
} from "./Buyer.jsx";
import {
  Catalog,
  CategoryChips,
  Share,
  StoreInfo,
  InfoEditor,
  ReviewList,
  initialFilters,
} from "./Market.jsx";
import { ReleaseFunds } from "./OrderTools.jsx";
import { releasable } from "./orders.js";
import {
  Shops,
  ShopEditor,
  Identity,
  Avatar,
  OrderHistory,
  OrderThumb,
} from "./Shops.jsx";
import { releaseAt } from "./orders.js";
import { maxAmount, transactionCost, topUpCost, minTopUp, topUpPercent } from "./limits.js";
import { relatedProducts, productLink } from "./catalog.js";
import { ReviewEditor, Stars, Destination, Transfer } from "./OrderTools.jsx";
import DeliveryMessage, { ResolveReport } from "./DeliveryMessage.jsx";
import { RatingStar } from "./RatingStar.jsx";
import React, { useEffect, useState } from "react";
import { Auth, Brand, BrandIcon, logout } from "./auth.jsx";
import { Account, Policy, Support } from "./Account.jsx";
import { createRoot } from "react-dom/client";
import { SellerOrders, Fulfill } from "./SellerOrders.jsx";
import { activeReport, awaitingSeller, orderStatus } from "./orders.js";
import { readWarranty, warrantyFields, categoryId, selectedDetails, games, gameType, productOptions, minimumPrice, validateOptions } from "./variants.js";
import {
  statusLabel,
  AdminLayout,
  AdminTable,
  UserDirectory,
  FeeEditor,
  adminPages,
  DecisionDialog,
} from "./Admin.jsx";
import { payoutError, sellerFunds, withdrawalQuote, minimumWithdrawal, withdrawalFee, transferAmount } from "./payout.js";
import {
  me as defaultBuyer,
  sellers as seedSellers,
  username,
} from "./accounts.js";
import { QRCodeSVG } from "qrcode.react";
import {
  Search,
  Heart,
  ShoppingBag,
  Menu,
  MessageCircle,
  ChevronDown,
  ShieldCheck,
  ShieldOff,
  Handshake,
  ArrowRight,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpRight,
  LayoutGrid,
  BriefcaseBusiness,
  Store,
  ArrowLeft,
  Paperclip,
  Send,
  ChevronRight,
  ChevronLeft,
  SlidersHorizontal,
  X,
  Headphones,
  LogOut,
  Layers,
  Wallet,
  QrCode,
  CircleAlert,
  RefreshCw,
  Clock,
  ClipboardList,
  Settings,
  Users,
  Scale,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Trash2,
  Landmark,
  LockKeyhole,
} from "lucide-react";
import { Gamepad2 } from "lucide-react";
import { SellerBadge, BadgePicker, Reputation, Highlights, SellerCTA, PromoEditor, MobileNav, Timeline } from "./Beta.jsx";
import "@fontsource-variable/inter";
import "./style.css";
import "./market.css";
import "./buyer.css";
import "./account.css";
import "./beta.css";
import "./redesign.css";
const categories = [
  { id: 7, name: "Produk Game", icon: Gamepad2 },
  { id: 6, name: "Jasa", icon: BriefcaseBusiness },
  { id: 1, name: "Produk Digital", icon: Package },
];
const filters = [{ id: 0, name: "Semua", icon: LayoutGrid }, ...categories];
const gameFilters = [{ id: "", name: "Semua game" },
  ...games.map(id => ({ id, name: id.replace(/ game$/, "") }))];
const money = (n) => "Rp" + n.toLocaleString("id-ID"),
  time = (t) =>
    new Date(t).toLocaleString("id-ID", {
      dateStyle: "short",
      timeStyle: "short",
    }),
  go = (s) => (location.hash = s),
  now = () => Date.now();
async function post(data, url = "/api") {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = Error((await res.json()).error || "Gagal menyimpan data.");
    error.status = res.status;
    throw error;
  }
  return res.json();
}
async function upload(file) {
  if (!file?.size) return "";
  if (file.size > maxUploadBytes) throw Error();
  let reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () =>
      post(reader.result, "/api/upload").then(resolve, reject);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function SellerIdentity({ data, name, avatar = false, className = "" }) {
  const handle = username(name);
  return (
    <div className={("seller-handle " + className).trim()}>
      {avatar && <Avatar name={name} />}
      <b title={handle}>{handle}</b>
      <SellerBadge data={data} name={name} />
    </div>
  );
}
function Art({ p }) {
  return p.photo || p.art === "dota" ? (
    <img
      className="art"
      loading="lazy" decoding="async"
      onLoad={event => rememberProductSize(event.currentTarget)}
      src={p.photo || "/dota.jpg"}
      alt={p.name}
    />
  ) : (
    <div className={"art " + p.art}>
      <img loading="lazy" alt="" src={"/" + p.art + ".svg"} />
      {p.art === "spotify"
        ? "Spotify"
        : p.art === "openai"
          ? "ChatGPT"
          : p.art === "youtube"
            ? "YouTube"
            : p.art === "steam"
              ? "STEAM"
              : p.art === "discord"
                ? "Discord"
                : ""}
    </div>
  );
}
const escrowNotice =
  "Dana ditahan sampai admin merilisnya, termasuk setelah pembeli mengonfirmasi penerimaan. Dispute tersedia mulai 30 menit hingga 30 hari setelah pengiriman. Setelah dana dirilis, admin hanya dapat membantu menindaklanjuti masalah.";
const directPaymentNotice =
  "Dana bisa ditarik saat pembeli mengonfirmasi penerimaan atau otomatis 72 jam setelah pengiriman. Untuk transaksi di luar Rekber, kamu tidak bisa mengajukan dispute. Ajukan komplain dalam 7 hari setelah pengiriman agar admin menindaklanjuti masalah dengan seller.";
function checkoutId(intent) {
  const time = now();
  if (!intent.current || time - intent.current >= 600000) intent.current = time;
  return intent.current;
}
const activePayment = payment => ["creating", "pending", "verifying", "review"].includes(payment?.status);
function PaymentStatus({ payment, open, onOpen, onDismiss, onUpdate }) {
  const [cancel, confirmCancel] = useState(false);
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState("");
  const locked = React.useRef(false);
  const {invoice, code, action} = payment;
  const topup = action === "topup";
  async function manage(operation) {
    if (locked.current) return;
    locked.current = true;
    setBusy(operation);
    setFeedback("");
    try {
      const result = await post({ref:payment.ref, operation}, "/api/qris");
      onUpdate(result);
      if (result.payment?.status === "pending")
        setFeedback(operation === "cancel" ? "Pembatalan belum terkonfirmasi. Tunggu status terbaru." :
          "Pembayaran belum terdeteksi. Jika sudah bayar, jangan ulangi pembayaran.");
    } catch (err) {
      setFeedback(err.status ? err.message : "Koneksi terputus. Cek status lagi sebelum membayar.");
    } finally {
      confirmCancel(false);
      setBusy("");
      locked.current = false;
    }
  }
  const dialog = React.useRef(null);
  const {status, ref, amount, room, qr, expiresAt, serverTime} = payment;
  const [offset] = useState(() => (serverTime ?? Date.now()) - Date.now());
  const remaining = () => Math.max(0, Math.ceil((expiresAt - Date.now() - offset) / 1000));
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    if (status !== "pending" || !expiresAt) return;
    const tick = () => setSeconds(remaining());
    const interval = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [status, expiresAt, offset]);
  const ended = status === "pending" && (!qr || !seconds);
  const clock = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2,"0")).join(":");
  const active = activePayment(payment);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  useEffect(() => {
    if (open && status !== "pending") dialog.current?.scrollTo(0, 0);
  }, [status, open]);
  if (ended || ["expire","cancel"].includes(status) || (!open && !active)) return null;
  const title = {
    creating:"Menyiapkan QRIS", pending:"Menunggu pembayaran QRIS",
    verifying:"Mencocokkan pembayaran", review:"Pembayaran belum bisa diverifikasi", settlement:"Pembayaran berhasil"
  }[status];
  return <>
    {!open && <button type="button" className="qris-resume" onClick={onOpen}>
      <QrCode size={18} aria-hidden="true" />
      <span>{status === "pending" && !ended ? "Lanjutkan pembayaran" : title} · {money(amount)}</span>
      {status === "pending" && !ended && <b>{clock}</b>}
    </button>}
    <dialog ref={dialog} className="live-payment" aria-label={title} onClose={() => {
      confirmCancel(false);
      setFeedback("");
      onDismiss();
    }}>
      <div className="qr-head">
        <h2>{title}</h2>
        <button type="button" aria-label={active ? "Minimalkan" : "Tutup jendela"} onClick={() => dialog.current.close()}><X size={18}/></button>
      </div>
      <div className="qr-body">
        {status === "settlement" && <div className="qr-success" role="status">
          <ShieldCheck aria-hidden="true" />
          <h3>Terima kasih!</h3>
          <p>{topup ? `Saldo ${money(invoice.base)} sudah masuk otomatis ke akunmu.` :
            "Pembayaran sudah dikonfirmasi dan pesananmu sudah dibuat."}</p>
        </div>}
        {status === "verifying" && <p role="status">Terima kasih! Kami sedang mencocokkan nominal dengan riwayat pembayaran. Jangan bayar ulang. {topup ? "Saldo akan masuk otomatis setelah nominal cocok." : "Pesanan akan dibuat setelah nominal cocok."}</p>}
        <div className={status === "pending" ? "qr-columns" : ""}>
          {status === "pending" && <div>
            <QRCodeSVG className="qr-image" size={248} marginSize={4} value={qr} title="QRIS pembayaran GoDigiBuy" />
            <div className="qris-clock"><Clock size={16}/> Sisa waktu <b role="timer" data-urgent={seconds <= 60}>{clock}</b></div>
            <p>Pembayaran akan otomatis dibatalkan apabila melewati batas waktu.</p>
          </div>}
          <div>
            <h3>Rincian pembayaran</h3>
            {invoice && <div className="qris-breakdown">
              {[
                [topup ? "Nominal top up" : "Nominal pembayaran",invoice.base],
                ["Biaya platform",invoice.platformFee],
                ["Biaya Rekber",invoice.escFee || undefined],
                ["Biaya QRIS",invoice.qrisFee],
                ["Kode unik",code]
              ].map(([label,value]) => Number.isSafeInteger(value) &&
                <div key={label}><span>{label}</span><b>{money(value)}</b></div>)}
            </div>}
            <div className="qr-total">Total bayar <strong>{money(amount)}</strong></div>
            {status === "pending" && <p className="qr-warning"><CircleAlert size={17}/>
              Pastikan nominal pembayaran sesuai dengan total yang tertera agar transaksi dapat diverifikasi secara otomatis.
            </p>}
          </div>
        </div>
        {status === "pending" && <>
          <p>{topup ? "Saldo akan otomatis bertambah setelah pembayaran berhasil dikonfirmasi." :
            "Pesanan akan otomatis diproses setelah pembayaran berhasil dikonfirmasi."}</p>
          <details>
            <summary>Cara pembayaran</summary>
            <ol>
              <li>Buka aplikasi mobile banking atau e-wallet.</li>
              <li>Pilih menu Scan QRIS.</li>
              <li>Scan atau unggah gambar QRIS yang tersedia.</li>
              <li>Pastikan nominal pembayaran sesuai dengan total yang ditampilkan.</li>
              <li>Konfirmasi pembayaran.</li>
              <li>Klik "Saya Sudah Bayar" untuk mengecek status transaksi.</li>
            </ol>
          </details>
          {feedback && <p role="status">{feedback}</p>}
          {cancel ? <>
            <p>Batalkan QRIS ini? Jika sudah membayar, pilih kembali dan cek status pembayaran.</p>
            <div className="qr-buttons">
              <button disabled={!!busy} onClick={() => confirmCancel(false)}>Kembali</button>
              <button disabled={!!busy} onClick={() => manage("cancel")}>{busy ? "Membatalkan…" : "Ya, batalkan"}</button>
            </div>
          </> : <>
            <button className="qr-check" disabled={!!busy} onClick={() => manage("check")}>
              <RefreshCw size={16}/> {busy ? "Memeriksa pembayaran…" : "Saya Sudah Bayar"}
            </button>
            <div className="qr-buttons">
              <button disabled={!!busy} onClick={() => {setFeedback("");confirmCancel(true)}}>Batalkan Pembayaran</button>
              <a href="#support" onClick={() => dialog.current.close()}><Headphones size={16}/> Bantuan Admin</a>
            </div>
          </>}
        </>}
        {status === "review" && <>
          <p>Jangan bayar ulang. Hubungi admin dengan referensi {ref}.</p>
          <a href="#support" onClick={() => dialog.current.close()}>Bantuan Admin</a>
        </>}
        {status === "settlement" && room &&
          <a href={"#room/" + room} onClick={() => dialog.current.close()}>Buka pesanan</a>}
        {["settlement","verifying"].includes(status) &&
          <button className="qr-check" onClick={() => dialog.current.close()}>Tutup</button>}
      </div>
    </dialog>
  </>;
}
function QrisTotal({ subtotal, code, label = "Total pembayaran" }) {
  const ready = Number.isSafeInteger(code) && Number.isSafeInteger(subtotal);
  return <>
    <div className="row qris-code-row">
      Kode unik <b>{ready ? money(code) : "—"}</b>
    </div>
    <div className="row qris-final" aria-live="polite">
      {label} <b>{ready ? money(subtotal + code) : "—"}</b>
    </div>
    {subtotal > 0 && !code && <small>Kode unik belum tersedia. Muat ulang setelah server diperbarui.</small>}
  </>;
}
function TopUp({ busy, deposit, shortfall = 0, live = false, code, pending }) {
  const [amount, setAmount] = useState("");
  const intent = React.useRef(null);
  // Only accept whole rupiah, with optional Indonesian thousands separators.
  const nominal = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(amount)
    ? Number(amount.replaceAll(".", "")) : NaN;
  const cost = topUpCost(nominal);
  const different = pending && (pending.action !== "topup" || pending.invoice?.base !== nominal);
  const hint = React.useId();
  return (
    <form
      className="deposit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !cost || different) return;
        if (intent.current?.amount !== nominal) intent.current = {amount:nominal, requestId:crypto.randomUUID()};
        if (await deposit(nominal,intent.current.requestId)) {
          intent.current=null;
          setAmount("");
        }
      }}
    >
      <label>
        Nominal top up (Rp)
        <input
          required
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={hint}
          aria-invalid={!!amount && !cost}
          value={amount}
          placeholder="Masukkan nominal"
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <div id={hint} className="deposit-hint">
        Minimal top up {money(minTopUp)}. Biaya QRIS {topUpPercent}% ditambahkan ke total
        pembayaran.
      </div>
      {amount && !cost && (
        <div role="alert">
          {nominal < minTopUp
            ? "Masukkan minimal "+money(minTopUp)+"."
            : nominal > maxAmount
              ? "Maksimal top up " + money(maxAmount) + "."
              : "Masukkan nominal rupiah bulat yang valid."}
        </div>
      )}
      <div className="flex">
        {shortfall > 0 && (
          <button
            type="button"
            onClick={() => setAmount(String(Math.max(shortfall, minTopUp)))}
          >
            {shortfall < minTopUp ? "Isi minimum "+money(minTopUp) : "Isi kekurangan"}
          </button>
        )}
        {[10000, 25000, 50000, 100000].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={nominal === n}
            onClick={() => setAmount(String(n))}
          >
            {money(n)}
          </button>
        ))}
      </div>
      <div className="deposit-cost" aria-live="polite">
        <div className="row">Saldo yang masuk <b>{cost ? money(nominal) : "—"}</b></div>
        <div className="row">
          Biaya QRIS ({topUpPercent}%) <b>{cost ? money(cost.fee) : "—"}</b>
        </div>
        {different ? <div role="status">Ada QRIS lain yang masih aktif. Buka tagihan sebelumnya untuk memeriksa atau membatalkannya sebelum membuat QRIS baru.</div> :
          live ? <QrisTotal subtotal={cost?.total} code={code} label="Total bayar QRIS" /> :
          <div className="row">Total bayar QRIS <b>{cost ? money(cost.total) : "—"}</b></div>}
      </div>
      <button className="active" disabled={busy || !cost || !!different}>
        <QrCode /> {pending && !different ? "Lanjutkan pembayaran" : live ? "Buat QRIS top up" : "Simulasi top up QRIS"}
      </button>
    </form>
  );
}

function warrantyText(value) {
  const detail = String(value ?? "").trim();
  return /^(?:0(?: hari)?|[-–—]|tidak(?: ada)?|tanpa|no|none|n\/a|false)(?: (?:garansi|warranty))?$/i.test(
    detail,
  )
    ? "Tanpa garansi"
    : detail
      ? "Garansi " + detail
      : "Garansi belum dicantumkan";
}

function SellerProfile({ data, name, rooms, lastAction, reviews, compact }) {
  const last = rooms.reduce(
    (latest, room) =>
      room.s !== name
        ? latest
        : room.messages.reduce(
            (t, m) => (m.who === name ? Math.max(t, m.t) : t),
            latest,
          ),
    lastAction || 0,
  );
  const [clock, setClock] = useState(now);
  useEffect(() => {
    if (!last) return;
    const timer = setInterval(() => setClock(now()), 60000);
    return () => clearInterval(timer);
  }, [last]);
  const minutes = Math.floor((clock - last) / 60000);
  const ago =
    minutes < 1
      ? "baru saja"
      : minutes < 60
        ? minutes + " menit lalu"
        : minutes < 1440
          ? Math.floor(minutes / 60) + " jam lalu"
          : time(last);
  const average = reviews.length
    ? (
        reviews.reduce((n, r) => n + r.rating, 0) / reviews.length
      ).toLocaleString("id-ID", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })
    : null;
  if (compact) {
    const online = data.onlineStores?.includes(name);
    return (
      <div className="seller-profile seller-compact">
        <Avatar name={name} />
        <div className="seller-identity">
          <SellerIdentity data={data} name={name} />
          <span className="seller-score">
            <RatingStar filled={!!average} />
            {average ? average + " (" + reviews.length + ")" : "Belum dinilai"}
          </span>
        </div>
        <StoreInfo compact availability={data.shopStatus?.[name]} info={data.shopInfo?.[name]} />
        <ChevronRight className="seller-arrow" aria-hidden="true" />
        <div className="seller-presence" data-online={!!online}>
          <span>{online ? "Online" : "Offline"}</span>
          {last > 0 ? (
            <time dateTime={new Date(last).toISOString()} title={time(last)}>
              Terakhir aktif {ago}
            </time>
          ) : <span>Belum ada aktivitas</span>}
        </div>
      </div>
    );
  }
  return (
    <div className="seller-profile">
      <Avatar name={name} />
      <div>
        <b role="heading" aria-level={1}>{name.includes(" ") ? name : username(name)} <SellerBadge data={data} name={name}/></b>
        <div className="seller-info">
          {!last && <span>Offline · Belum ada aktivitas</span>}
          {last > 0 && (
            <time dateTime={new Date(last).toISOString()} title={time(last)}>
              <Clock />
              {data.onlineStores?.includes(name) ? "Online" : "Offline"} · Terakhir aktif {ago}
            </time>
          )}
          <span>
            <RatingStar filled={!!average} />
            {average
              ? average + " · " + reviews.length + " ulasan toko"
              : "Belum ada ulasan toko"}
          </span>
        </div>
      </div>
    </div>
  );
}

function Reviews({ items }) {
  if (!items.length)
    return (
      <p>Belum ada ulasan untuk toko ini.</p>
    );
  return (
    <ReviewList items={items}>
      {(rows) =>
        rows.map((r) => (
          <div className="buyer-review" key={r.pid+"-"+r.reviewedAt}>
            <div>
              <strong>{r.reviewer || "Pembeli"}</strong>
              <Stars value={r.rating} />
              {r.reviewedAt && <time>{time(r.reviewedAt)}</time>}
            </div>
            <b>{r.name} · {r.v}</b>
            <p>{r.review}</p>
          </div>
        ))
      }
    </ReviewList>
  );
}

function Discussion({ blocked, notify, me, sellers, unread, refresh }) {
  const [messages, setMessages] = useState(null);
  const [offline, setOffline] = useState(false);
  const [sending, setSending] = useState(false);
  const who = me;
  const log = React.useRef(null);
  const follow = React.useRef(true);
  const sent = React.useRef(0);
  useEffect(() => {
    if (!unread || !messages?.some(m => m.id === unread)) return;
    let pending = false;
    const mark = () => {
      if (pending || document.hidden || !follow.current) return;
      pending = true;
      post({ id: unread }, "/api/discussion/seen").then(refresh).catch(() => { pending = false; });
    };
    const box = log.current;
    mark();
    document.addEventListener("visibilitychange", mark);
    box?.addEventListener("scroll", mark);
    const retry = setInterval(mark, 5000);
    return () => {
      clearInterval(retry);
      document.removeEventListener("visibilitychange", mark);
      box?.removeEventListener("scroll", mark);
    };
  }, [unread, messages]);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function sync() {
      try {
        const revision = sent.current;
        const res = await fetch("/api/discussion", {
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const rows = await res.json();
        if (revision === sent.current) {
          setMessages((old) =>
            old?.length === rows.length && rows.every((m, i) => old[i].id === m.id)
              ? old : rows,
          );
        }
        setOffline(false);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      }
      if (!controller.signal.aborted) timer = setTimeout(sync, 3000);
    }
    sync();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (follow.current && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);
  async function send(e) {
    e.preventDefault();
    const input = e.currentTarget.elements.text;
    const text = input.value.trim();
    if (!text) return notify("Tulis pesan terlebih dahulu.");
    if (sending) return;
    setSending(true);
    try {
      const message = await post({ who, text }, "/api/discussion");
      sent.current++;
      follow.current = true;
      setMessages((old) =>
        old?.some((m) => m.id === message.id) ? old : [...(old || []), message],
      );
      input.value = "";
      input.focus();
    } catch {
      notify("Pesan belum terkirim. Coba lagi.");
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="panel conversation public-room">
      <div className="room-title">
        <span>
          <Users />
        </span>
        <div>
          <h1 className="page-title">Diskusi Publik</h1>Semua pengguna bisa membaca pesan. Pesan otomatis dihapus setelah 7 hari.
        </div>
      </div>
      <div className="discussion-account">Mengirim sebagai {username(me)}</div>
      {offline && (
        <div role="status" className="room-note">
          Koneksi terputus. Mencoba lagi…
        </div>
      )}
      <div
        className="messages"
        role="log"
        aria-label="Pesan publik"
        tabIndex={0}
        ref={log}
        onScroll={({ currentTarget: el }) => {
          follow.current =
            el.scrollHeight - el.clientHeight - el.scrollTop < 48;
        }}
      >
        {!messages && !offline && (
          <div className="room-empty">Memuat pesan…</div>
        )}
        {messages?.length === 0 && (
          <div className="room-empty">
            <MessageCircle />
            <b>Belum ada pesan dalam 7 hari terakhir</b>
            <span>Tanyakan rekomendasi produk atau pengalaman belanja.</span>
            <span>Jangan bagikan sandi atau data pembayaran di sini.</span>
          </div>
        )}
        {messages?.map((m, i) => {
          const date = new Date(m.t);
          return (
            <React.Fragment key={m.id}>
              {(!i ||
                new Date(messages[i - 1].t).toDateString() !==
                  date.toDateString()) && (
                <div className="room-day">
                  {date.toLocaleDateString("id-ID", { dateStyle: "long" })}
                </div>
              )}
              <div className={"bubble" + (m.who === who ? " mine" : "")}>
                <b>
                  {m.role === "Admin" ? (
                    "Admin GoDigiBuy"
                  ) : (
                    <Identity name={m.who} />
                  )}
                  <span className={"discussion-role " + m.role}>{m.role}</span>
                </b>
                <div>{m.text}</div>
                <time dateTime={date.toISOString()}>
                  {date.toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </div>
            </React.Fragment>
          );
        })}
      </div>
      <form className="flex composer" onSubmit={send}>
        <input
          name="text"
          maxLength={1000}
          required
          readOnly={sending}
          aria-label="Pesan publik"
          placeholder="Tulis pesan publik…"
        />
        <button
          className="active"
          disabled={sending || !messages}
          aria-label="Kirim"
        >
          <Send />
        </button>
      </form>
    </div>
  );
}

function Rekber({
  pendingQris,
  qrisCode,
  sellers,
  d,
  me,
  account,
  buyers,
  creating,
  wallet,
  save,
  busy,
  deposit,
}) {
  const [filter, setFilter] = useState("Semua");
  const [handle, setHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("QRIS");
  const [error, setError] = useState("");
  const dealId = React.useRef(null);
  const [recipient, setRecipient] = useState(null);
  const [accepted, accept] = useState(false);
  const [complete, setComplete] = useState(false);
  const lookup = handle.trim().toLowerCase().replace(/^@/,"");
  const target = recipient && username(recipient.name)==="@"+lookup ? recipient.name : null;
  useEffect(()=>{
    let live = true;
    setRecipient(null);
    if(!creating || !/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(lookup)) return;
    const timer = setTimeout(()=>post({handle:lookup},"/api/recipient").then(u=>{
      if(live){setRecipient(u);if(!u) setError("Username tidak tersedia atau milik akun sendiri.");}
    }).catch(()=>{if(live)setError("Gagal memeriksa username. Coba lagi.");}),250);
    return ()=>{live=false;clearTimeout(timer)};
  },[lookup,creating]);
  const price = Number(amount);
  const unavailable = !!target && sellers.includes(target) && d.shopStatus?.[target] !== "open";
  const { total, platformFee, escFee } = transactionCost(price, d, true);
  const valid =
    Number.isSafeInteger(price) && price > 0 && price <= maxAmount && Number.isSafeInteger(total);
  const short = valid && method === "Saldo" && total > wallet;
  const rows = d.rooms.filter(
    (r) => r.esc && (r.s === account || (r.buyer || defaultBuyer) === account),
  );
  const [search, searchFor] = useState("");
  const statuses = [
    "Semua",
    "Menunggu",
    "Disetujui",
    "Dikirim",
    "Menunggu rilis admin",
    "Selesai",
    "Dibatalkan",
    "Dispute",
  ];
  const visible = rows
    .filter((r) =>
      [r.id, r.name, r.v, r.buyer, r.s]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().replace(/^@/, "").toLowerCase()),
    )
    .filter(
      (r) =>
        filter === "Semua" ||
        r.status === filter ||
        (filter === "Dibatalkan" && r.status === "Dana dikembalikan") ||
        (filter === "Menunggu" && awaitingSeller(r)) ||
        (filter === "Dispute" && activeReport(r)),
    );
  if (!creating)
    return (
      <div className="rekber-hub">
        {!d.simulation && !d.liveQris && <p>Transaksi baru belum tersedia.</p>}
        <div className="deal-heading">
          <h1 className="page-title">
            <ShieldCheck /> Rekber
          </h1>
          {buyers.includes(account) && (d.simulation || d.liveQris) && (
            <button className="active" onClick={() => go("rekber/buat")}>
              Buat Rekber
            </button>
          )}
        </div>
        <div className="deal-guidance">
          <ShieldCheck />
          <div>
            <b>Dana ditahan sampai admin merilisnya</b>
            <p>
              Periksa detail pengiriman di chat sebelum mengonfirmasi
              penerimaan.
            </p>
          </div>
        </div>
        {rows.length > 0 && (
          <div className="deal-search">
            <label className="local-search">
              <Search />
              <input
                type="search"
                aria-label="Cari transaksi Rekber"
                placeholder="Cari transaksi atau pengguna"
                value={search}
                onChange={(e) => searchFor(e.target.value)}
              />
            </label>
            <select
              aria-label="Status transaksi"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {value === "Semua" ? "Semua status" : value}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="panel deal-list">
          {!visible.length && (
            <div className="room-empty">
              {rows.length ? (
                <>
                  <b>Transaksi tidak ditemukan</b>
                  <button
                    onClick={() => {
                      setFilter("Semua");
                      searchFor("");
                    }}
                  >
                    Reset pencarian
                  </button>
                </>
              ) : (
                <>
                  <b>Belum ada transaksi Rekber</b>
                  <span>
                    Buat Rekber dengan username penjual atau pembeli lain.
                  </span>
                </>
              )}
            </div>
          )}
          {visible.map((r) => {
            const incoming = r.s === account;
            return (
              <a
                key={r.id}
                href={
                  "#room/" +
                  r.id +
                  (incoming && sellers.includes(account) ? "/seller" : "")
                }
              >
                <div>
                  <b>{r.name}</b>
                  <span>
                    {incoming ? "Dari" : "Untuk"}{" "}
                    {username(incoming ? r.buyer || defaultBuyer : r.s)} ·{" "}
                    {time(r.id)}
                  </span>
                </div>
                <div>
                  <b>{money(incoming ? r.price : r.total)}</b>
                  <span className="seller-status" data-status={r.status}>
                    {activeReport(r)
                      ? r.esc
                        ? "Dispute"
                        : "Komplain"
                      : orderStatus(r)}
                  </span>
                </div>
                <ChevronRight />
              </a>
            );
          })}
        </div>
      </div>
    );
  if (!d.simulation && !d.liveQris) return <div className="panel">Pembayaran Rekber belum aktif.</div>;
  function submit(e) {
    e.preventDefault();
    if (!accepted || !complete) return;
    const form = new FormData(e.currentTarget);
    const name = form.get("product").trim(),
      note = form.get("note").trim();
    if (!target)
      return setError("Pilih username pengguna lain yang terdaftar.");
    if (!name || !note)
      return setError("Isi nama produk atau jasa dan catatan transaksi.");
    if (unavailable || !valid || short || busy) return;
    if (dealId.current && d.rooms.some(r=>r.id===dealId.current)) return go("room/"+dealId.current);
    const r = {
      id: checkoutId(dealId),
      custom: true,
      agreed: accepted,
      esc: true,
      buyer: me,
      s: target,
      name,
      note,
      v: "Rekber langsung",
      price,
      total,
      method,
      platformFee,
      escFee,
      status: "Menunggu",
      messages: [],
    };
    save(
      { order: r },
      "Rekber dibuat. Menunggu persetujuan " + target,
      "room/" + r.id,
    );
  }
  return (
    <div className="panel narrow deal-form">
      <h1 className="page-title">Buat Rekber</h1>
      <p>Pembeli {username(me)} · Dana ditahan hingga admin merilisnya.</p>
      <form id="new-deal" onSubmit={submit} onChange={e=>{
        if(e.target.name!=="agreed"){
          accept(false);
          setError("");
          const f=new FormData(e.currentTarget);
          setComplete(Boolean(f.get("product")?.trim() && f.get("note")?.trim()));
        }
      }}>
        <label>
          Username seller atau buyer
          <input
            required
            autoComplete="off"
            list="recipients"
            placeholder="@username"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
          />
        </label>
        {unavailable && <span role="status">Toko tutup. Pilih penerima lain.</span>}
        <datalist id="recipients">
          {sellers.filter(s=>s!==me && !d.blocked.includes(s) && d.joined?.[s]).map(s=><option key={s} value={username(s)}>Seller</option>)}
        </datalist>
        {target ? <div className="recipient-card" role="status"><Avatar name={target}/>
          <div><b>{username(target)} <SellerBadge data={d} name={target}/></b><small>{recipient.role==="buyer"?"Buyer":"Seller"} · Penerima dana</small></div>
        </div> : <small>Masukkan username lengkap, misalnya @namatoko.</small>}
        <label>
          Nama produk atau jasa
          <input
            name="product"
            required
            maxLength={120}
            placeholder="Contoh: Desain logo"
          />
        </label>
        <label>
          Harga (Rp)
          <input
            type="number"
            inputMode="numeric"
            name="amount"
            required
            min="1"
            max={maxAmount}
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Catatan transaksi
          <textarea
            required
            name="note"
            rows={3}
            maxLength={1500}
            placeholder="Tuliskan hasil yang disepakati, tenggat, dan ketentuan penyerahan."
          />
        </label>
        <fieldset className="protection payment">
          <legend>Metode pembayaran</legend>
          <div>
            {["QRIS", "Saldo"].map((m) => (
              <label key={m}>
                {m === "QRIS" ? <QrCode /> : <Wallet />}
                <strong>{m}</strong>
                <input
                  type="radio"
                  name="method"
                  checked={method === m}
                  onChange={() => setMethod(m)}
                />
                <span>
                  {m === "Saldo"
                    ? "Tersedia " + money(wallet)
                    : "Dana ditahan oleh Rekber"}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="deal-accept"><input type="checkbox" name="agreed" checked={accepted} required onChange={e=>accept(e.target.checked)}/>
          <span>Saya menyetujui penerima, harga, catatan dan <a href="#terms" target="_blank" rel="noopener">ketentuan Rekber</a>. Pembayaran QRIS maupun saldo ditahan hingga admin merilis dana.</span>
        </label>
      </form>
      {short && (
        <>
          <b>Saldo kurang {money(total - wallet)}</b>
          <TopUp pending={pendingQris} code={qrisCode} live={d.liveQris} busy={busy} deposit={deposit} shortfall={total - wallet} />
        </>
      )}
      <p className="row">
        Biaya platform ({d.platformPercent}%){" "}
        <b>{valid ? money(platformFee) : "—"}</b>
      </p>
      <p className="row">
        Biaya Rekber <b>{money(d.esc)}</b>
      </p>
      {d.liveQris && method === "QRIS"
        ? <QrisTotal subtotal={valid ? total : undefined} code={qrisCode} />
        : <p className="row" aria-live="polite">Total pembayaran <b>{valid ? money(total) : "—"}</b></p>}
      {d.simulation && method === "QRIS" && accepted && complete && valid && target && !unavailable && (
        <div className="checkout-qr">
          <QRCodeSVG
            size={172}
            marginSize={4}
            value={
              "DEMO Rekber GoDigiBuy " + username(target) + " " + money(total)
            }
          />
          <span>QRIS simulasi · Kode ini tidak menerima pembayaran.</span>
        </div>
      )}
      {price > maxAmount && <p role="alert">Harga maksimal {money(maxAmount)}.</p>}
      {error && <p role="alert">{error}</p>}
      <button form="new-deal" className="active" disabled={!target || !valid || !complete || !accepted || busy || short || unavailable}>
        {d.liveQris ? (method === "QRIS" ? "Buat QRIS Rekber" : "Bayar dengan saldo") : "Simulasi bayar & buat Rekber"}
      </button>
    </div>
  );
}

const BankPicker = React.lazy(() => import("./BankPicker.jsx"));
function SellerBalance({data, seller, sales, held, withdrawable}) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const entries = [];
  for (const order of sales) {
    const done = order.status === "Selesai";
    const type = order.esc ? "Rekber" : "Langsung Bayar";
    const status = orderStatus(order);
    const note = done ? "Dana tersedia" : status === "Dikirim" && !order.esc && Number.isFinite(releaseAt(order))
      ? "Menunggu konfirmasi atau otomatis cair " + time(releaseAt(order))
      : status;
    entries.push({
      kind: done ? "orders" : "held", t: done ? order.completedAt || order.id : order.createdAt || order.id,
      order: order.id, title: "Pesanan #ORDER-" + order.id,
      note: [order.name, type, note].filter(Boolean).join(" · "), amount: order.price
    });
  }
  for (const order of data.rooms) {
    if (order.s !== seller || !order.price || !["Dibatalkan","Dana dikembalikan"].includes(order.status)) continue;
    entries.push({kind:"orders",order:order.id,t:order.refundedAt || order.id,
      title:"Pesanan #ORDER-" + order.id, note:order.name + " · " + order.status, amount:0});
  }
  for (const x of data.adjustments || []) {
    if (x.account === seller) entries.push({kind:"adjust",title:"Koreksi saldo oleh admin",
      t:x.t,amount:x.amount,note:x.amount < 0 ? "Pengurangan saldo" : "Penambahan saldo"});
  }
  for (const w of data.withdraw) {
    if (w.s !== seller) continue;
    entries.push({kind:"withdraw",title:"Penarikan saldo",amount:-w.amount,t:w.t,
      note:[w.bank, w.last4 && "•••• " + w.last4, w.status || "Selesai"].filter(Boolean).join(" · ")});
    if (w.status === "Ditolak") entries.push({kind:"withdraw",title:"Pengembalian penarikan",
      amount:w.amount,t:w.reviewedAt || w.t,note:"Penarikan ditolak"});
  }
  const query = search.trim().toLowerCase();
  const matches = entries.filter(e => (filter === "all" || filter === e.kind ||
    (filter === "orders" && e.kind === "held")) &&
    (e.title + " " + e.note).toLowerCase().includes(query)).sort((a,b)=>b.t-a.t);
  const pages = Math.max(1, Math.ceil(matches.length / 10));
  const current = Math.min(page,pages-1);
  return <section className="seller-ledger">
    <div className="balance-strip">
      <div>Bisa ditarik<strong>{money(withdrawable)}</strong></div>
      <div>Saldo tertahan<strong>{money(held)}</strong></div>
      <a href="#seller/withdraw"><Landmark size={16}/> Tarik saldo</a>
    </div>
    <p>Langsung Bayar cair saat pembeli mengonfirmasi penerimaan atau 72 jam setelah pengiriman. Dana Rekber cair setelah admin merilisnya.</p>
    <h4>Riwayat saldo</h4>
    <div className="table-tools">
      <label><Search/><input type="search" aria-label="Cari riwayat saldo" placeholder="Cari pesanan atau produk"
        value={search} onChange={e=>{setSearch(e.target.value); setPage(0);}}/></label>
      <select aria-label="Filter riwayat saldo" value={filter} onChange={e=>{setFilter(e.target.value); setPage(0);}}>
        <option value="all">Semua riwayat</option>
        <option value="held">Dana tertahan</option>
        <option value="orders">Pesanan</option>
        <option value="adjust">Koreksi admin</option>
        <option value="withdraw">Penarikan</option>
      </select>
    </div>
    {!matches.length && <p role="status">{entries.length ? "Tidak ada riwayat yang cocok." : "Belum ada pesanan, koreksi saldo, atau penarikan."}</p>}
    {matches.slice(current*10,current*10+10).map(e=>
      <div className="balance-entry" key={[e.kind,e.order,e.title,e.t,e.amount].join(":")}>
        <div>{e.order ? <a href={"#room/"+e.order+"/seller"}>{e.title}</a> : <b>{e.title}</b>}
          <small>{e.note}</small><small>{time(e.t)}</small>
        </div>
        <strong className={e.kind==="held" ? "held" : e.amount>0 ? "credit" : ""}>
          {e.kind==="held" ? <small><Clock size={13}/> Ditahan</small> : e.amount>0 ? "+" : e.amount<0 ? "−" : ""}
          {money(Math.abs(e.amount))}
        </strong>
      </div>)}
    {pages>1 && <div className="chat-pages">
      <button disabled={!current} onClick={()=>setPage(current-1)}>Sebelumnya</button>
      <span>{current+1} / {pages}</span>
      <button disabled={current+1===pages} onClick={()=>setPage(current+1)}>Berikutnya</button>
    </div>}
  </section>;
}

function Payout({ seller, account, held, withdrawable, rules, simulation, save, busy }) {
  const [input, setInput] = useState("");
  const amount = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(input) ? Number(input.replaceAll(".", "")) : NaN;
  const quote = withdrawalQuote(amount);
  const terms = <>Minimal penarikan <b>{money(minimumWithdrawal)}</b>. Biaya admin <b>{money(withdrawalFee)}</b> sudah termasuk dalam nominal penarikan dan dipotong satu kali.</>;
  const issue = rules?.minimum !== minimumWithdrawal || rules?.fee !== withdrawalFee
    ? "Perbarui server dan muat ulang halaman untuk melihat ketentuan penarikan terbaru."
    : withdrawable < minimumWithdrawal ? "Saldo yang bisa ditarik belum mencapai batas minimum."
    : !input ? "" : !Number.isSafeInteger(amount) ? "Masukkan nominal rupiah bulat."
    : !quote ? "Minimal penarikan " + money(minimumWithdrawal) + "."
    : amount > withdrawable ? "Nominal melebihi saldo yang bisa ditarik." : "";
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
  if (!account)
    return (
      <div className="bank-setup">
        <div className="bank-title">
          <Landmark /> Rekening penarikan
        </div>
        <p>
          Daftarkan satu rekening untuk <b>{username(seller)}</b>. Setelah dikonfirmasi,
          rekening tidak bisa diubah atau dihapus.
        </p>
        <p>{terms}</p>
        {simulation && <p className="demo-warning">Penarikan simulasi. Gunakan data fiktif.</p>}
        <form
          hidden={!!review}
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(
              [...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]),
            );
            const reason = payoutError(fields);
            setError(reason || "");
            if (!reason) setReview(fields);
          }}
        >
          <React.Suspense fallback={<div>Memuat daftar bank…</div>}>
            <BankPicker />
          </React.Suspense>
          <label>
            Nomor rekening
            <input
              name="number"
              required
              inputMode="numeric"
              maxLength={30}
              placeholder="Masukkan angka tanpa spasi"
              autoComplete="off"
            />
          </label>
          <label>
            Nama pemilik rekening
            <input
              name="holder"
              required
              maxLength={100}
              autoComplete="off"
              placeholder="Sesuai nama di rekening"
            />
          </label>
          {error && <div role="alert">{error}</div>}
          <button className="active">Periksa rekening</button>
        </form>
        {review && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy)
                save(
                  { registerBank: { seller, ...review } },
                  "Rekening " + seller + " berhasil dikunci",
                );
            }}
          >
            <div className="bank-card" role="status">
              <b>{review.bank}</b>
              <strong>{review.number}</strong>
              <span>{review.holder}</span>
            </div>
            <label className="bank-check">
              <input required type="checkbox" /> Saya sudah memeriksa data dan
              setuju mengunci rekening ini secara permanen.
            </label>
            <div className="bank-buttons">
              <button
                type="button"
                disabled={busy}
                onClick={() => setReview(null)}
              >
                Perbaiki
              </button>
              <button className="active" disabled={busy}>
                <LockKeyhole /> Kunci rekening
              </button>
            </div>
          </form>
        )}
      </div>
    );
  return (
    <form
      className="bank-withdraw"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!quote || issue) return;
        if (
          !busy &&
          confirm(
            "Ajukan penarikan " +
              money(amount) + "? Biaya admin " + money(quote.fee) +
              " sudah termasuk. Dana bersih " + money(quote.netAmount) + " akan ditransfer ke " +
              account.bank +
              " •••• " +
              account.last4 + ".",
          ) &&
          (await save(
            { requestWithdrawal: { seller, ...quote } },
            "Pengajuan diterima. Menunggu transfer " + money(quote.netAmount) + " oleh admin.",
          ))
        )
          setInput("");
      }}
    >
      <div className="bank-card">
        <b>
          <Landmark /> {account.bank}
        </b>
        <strong>•••• {account.last4}</strong>
        <span>
          {account.holder} · {username(seller)}
        </span>
        <span>
          <LockKeyhole /> Rekening permanen
        </span>
      </div>
      <div className="payout-summary">
        Ditahan <strong>{money(held)}</strong>
      </div>
      <div className="payout-summary">
        Bisa ditarik <strong>{money(withdrawable)}</strong>
      </div>
      <label>
        Jumlah penarikan (Rp)
        <input
          required
          name="amount"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={input}
          onChange={e => setInput(e.target.value)}
          disabled={withdrawable < minimumWithdrawal || busy}
          aria-describedby="wd-terms wd-preview"
          placeholder={"Minimal " + money(minimumWithdrawal)}
        />
      </label>
      <div id="wd-terms">{terms}</div>
      <div className="wd-preview" id="wd-preview" aria-live="polite">
        <div>Biaya admin <b>−{money(withdrawalFee)}</b></div>
        <div>Diterima di rekening <strong>{quote && !issue ? money(quote.netAmount) : "—"}</strong></div>
        {issue && <span role="alert">{issue}</span>}
      </div>
      <button className="active" disabled={!quote || !!issue || busy}>
        Ajukan penarikan
      </button>
    </form>
  );
}

const inboxTabs = [
  ["general", "Chat umum", "Belum ada percakapan sebelum pembelian."],
  ["order", "Pesanan", "Belum ada percakapan pesanan."],
  ["disputed", "Dispute", "Tidak ada dispute aktif."],
];
function roomGroup(r) {
  if (r.esc && activeReport(r)) return "disputed";
  return r.price ? "order" : "general";
}
function Inbox({ rooms, account, selling = false, group }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  React.useEffect(()=>setPage(0),[group]);
  const [active, , empty] =
    inboxTabs.find(([key]) => key === group) || inboxTabs[0];
  const selected = rooms.filter((r) => roomGroup(r) === active);
  const statuses = [...new Set(selected.map(orderStatus))];
  const filter = statuses.includes(status) ? status : "";
  const latest = (r) => r.messages.at(-1)?.t || r.id;
  const contact = (r) =>
    selling || r.s === account ? r.buyer || defaultBuyer : r.s;
  const matches = selected
    .filter(
      (r) =>
        (!filter || orderStatus(r) === filter) &&
        [contact(r), r.name, r.v, r.id, r.status]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => latest(b) - latest(a));
  const current = Math.min(page, Math.max(0, Math.ceil(matches.length / 10) - 1));
  return (
    <div className="inbox">
      <div className="inbox-tabs" aria-label="Kategori percakapan">
        {inboxTabs.map(([key, label]) => (
          <a
            key={key}
            aria-current={key === active ? "page" : undefined}
            href={"#" + (selling ? "seller/orders" : "chat") + "/" + key}
          >
            {label}
            <span>{rooms.filter((r) => roomGroup(r) === key).length}</span>
          </a>
        ))}
      </div>
      <ChatRetention />
      {selected.length > 0 && (
        <div className="inbox-tools">
          <label>
            <Search />
            <input
              type="search"
              aria-label="Cari percakapan"
              placeholder={
                selling ? "Cari pembeli atau produk" : "Cari toko atau produk"
              }
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
          {active === "order" && (
            <select
              aria-label="Filter status"
              value={filter}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Semua status</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </div>
      )}
      {!matches.length && (
        <div className="table-empty">
          {selected.length ? (
            "Tidak ada hasil. Coba kata kunci atau status lain."
          ) : (
            <>
              <MessageCircle />
              <b>{empty}</b>
            </>
          )}
          {selected.length > 0 && (
            <button
              onClick={() => {
                setSearch("");
                setStatus("");
              }}
            >
              Reset pencarian
            </button>
          )}
          {!selling && !selected.length && active === "general" && (
            <div>
              <a href="#home">Cari produk untuk mulai chat →</a>
            </div>
          )}
        </div>
      )}
      {matches.slice(current * 10, (current + 1) * 10).map((r) => {
        const last = r.messages.at(-1);
        return (
          <div className="inbox-chat" key={r.id}>
            <div>
              <div className="row">
                <Identity name={contact(r)} avatar />
                <time>{time(latest(r))}</time>
              </div>
              <div className="inbox-product">
                {r.name} · {r.v}
                {!!r.price &&
                  " · " + money(selling || r.s === account ? r.price : r.total)}
              </div>
              <div className="row">
                <span className="inbox-preview">
                  {last
                    ? (last.who === account
                        ? "Kamu: "
                        : last.who === "Admin"
                          ? "Admin: "
                          : "") + (last.text || "Lampiran")
                    : "Belum ada pesan"}
                </span>
                {active !== "general" && (
                  <span className="seller-status" data-status={r.status}>
                    {orderStatus(r)}
                  </span>
                )}
              </div>
            </div>
            <a
              className="inbox-hit"
              aria-label={"Buka chat " + r.name}
              href={"#room/" + r.id + (selling ? "/seller" : "")}
            >
              <ChevronRight />
            </a>
          </div>
        );
      })}
      {matches.length > 10 && (
        <div className="chat-pages" role="group" aria-label="Halaman percakapan">
          <button disabled={!current} onClick={()=>setPage(current-1)}>Sebelumnya</button>
          <span aria-live="polite">{current + 1} / {Math.ceil(matches.length/10)}</span>
          <button disabled={(current+1)*10 >= matches.length} onClick={()=>setPage(current+1)}>Berikutnya</button>
        </div>
      )}
    </div>
  );
}

function App() {
  const [showOverview, toggleOverview] = useState(false);
  const [movement, setMovement] = useState("all");
  const [catalogFilters, setCatalogFilters] = useState(initialFilters);
  const [decision, setDecision] = useState(null);
  const [d, D] = useState(),
    [route, R] = useState(location.hash.slice(1)),
    [q, Q] = useState(""),
    [cat, C] = useState(0),
    [game, chooseGame] = useState(""),
    [sort, S] = useState("Rekomendasi"),
    [menu, M] = useState(false),
    [msg, N] = useState(""),
    [fav, F] = useState([]),
    [esc, E] = useState(true),
    [useBalance, setUseBalance] = useState(false),
    [accepted, setAccepted] = useState(null),
    [attachment, setAttachment] = useState(""),
    [query, U] = useState(""),
    [filter, H] = useState(""),
    [page, P] = useState(0),
    [busy, B] = useState(false);
  const [path, id, requestedRole] = route.split("/");
  const sellerDrawer = React.useRef(null);
  const buying = React.useRef(null);
  useEffect(()=>{buying.current=null},[route]);
  useEffect(() => { sellerDrawer.current?.close(); }, [route]);
  const sellerLabels = ["Produk", "Tambah produk", "Chat", "Withdraw", "Pesanan", "Profil Toko", "Saldo"];
  const sellerRoutes = [
    "seller",
    "seller/new",
    "seller/orders",
    "seller/withdraw",
    "seller/incoming",
    "seller/profile",
    "seller/balance",
  ];
  const tab =
    path === "seller"
      ? Math.max(0, sellerRoutes.indexOf(id ? "seller/" + id : path))
      : Math.max(
          0,
          adminPages.findIndex((page) => page.key === id),
        );
  const me = d?.user?.name || "";
  const [openPayment, setOpenPayment] = useState(null);
  useEffect(() => { setOpenPayment(null); }, [me, route]);
  const payment = d?.payment;
  const [expiredRef, setExpiredRef] = useState(null);
  const canResume = activePayment(payment) && (payment.status !== "pending" ||
    (payment.qr && expiredRef !== payment.ref && payment.expiresAt > payment.serverTime));
  useEffect(() => {
    if (payment?.status !== "pending") return;
    const delay = Math.max(0, payment.expiresAt - payment.serverTime);
    const timer = setTimeout(() => {
      setExpiredRef(payment.ref);
      setOpenPayment(current => current === payment.ref ? null : current);
    }, delay);
    return () => clearTimeout(timer);
  }, [payment?.ref, payment?.status, payment?.expiresAt, payment?.serverTime]);
  const pendingQris = canResume && payment.status === "pending" ? payment : null;
  const qrisCode = pendingQris ? pendingQris.code : d?.qrisCode;
  const shownReceipt = React.useRef(null);
  useEffect(() => {
    if (!me || payment?.status !== "settlement" || !payment.paidAt ||
        payment.serverTime - payment.paidAt > 86400000 || shownReceipt.current === payment.ref) return;
    const key = "silkport-receipt:" + me;
    try {
      if (localStorage.getItem(key) === payment.ref) return;
      localStorage.setItem(key, payment.ref);
    } catch { /* Private browsing may disable storage. */ }
    shownReceipt.current = payment.ref;
    setOpenPayment(payment.ref);
  }, [me, payment?.status, payment?.ref, payment?.paidAt]);
  useEffect(() => {
    if (!me) return;
    try {
      if (sessionStorage.getItem("silkport-welcome") !== me) return;
      sessionStorage.removeItem("silkport-welcome");
      notify(d.localMail ? "Akun aktif. Link verifikasi opsional tersedia di kotak email uji." :
        "Akun aktif. Cek email untuk verifikasi opsional.");
    } catch {}
  }, [me]);
  useEffect(() => {
    F(JSON.parse(localStorage.getItem(me ? "fav:" + me : "fav") || "[]"));
  }, [me]);
  const seller = me;
  const buyers = d?.buyers || [];
  const currentRoom = path === "room" && d?.rooms.find((r) => r.id == id);
  const role =
    path === "room"
      ? d?.user?.role === "admin"
        ? "admin"
        : currentRoom?.s === me
          ? "seller"
          : undefined
      : requestedRole;
  function notify(s) {
    N(s);
    clearTimeout(window.timer);
    window.timer = setTimeout(() => N(""), 3400);
  }
  useEffect(() => {
    if (d?.user?.role !== "seller") return;
    let last = 0;
    function activity(event) {
      if (!event.isTrusted || document.hidden || Date.now() - last < 30000) return;
      last = Date.now();
      fetch("/api/activity", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      }).then(res => { if (!res.ok) last = 0; }).catch(() => { last = 0; });
    }
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    events.forEach(type => window.addEventListener(type, activity, { passive: true }));
    return () => events.forEach(type => window.removeEventListener(type, activity));
  }, [d?.user?.role, d?.user?.name]);
  const [feedLive, setFeedLive] = useState(false);
  const feedTimeout = React.useRef(null);
  const pollState = React.useRef("initial");
  async function refresh(reloadPreview = false, periodic = false) {
    try {
      const response = await fetch("/api", {
        cache: "no-store",
        headers: reloadPreview ? { "X-SilkPort-Reload": "1" } : { "X-SilkPort-State": periodic ? pollState.current : "initial" },
      });
      if (!response.ok) throw Error();
      if (response.status === 204) {
        setFeedLive(true);
        clearTimeout(feedTimeout.current);
        feedTimeout.current = setTimeout(() => setFeedLive(false), 10000);
        return;
      }
      const a = await response.json();
      pollState.current = response.headers.get("X-SilkPort-State") || "initial";
      // The legacy local server serves the same dist but predates seller decisions.
      if (
        location.port === "3000" &&
        ["localhost", "127.0.0.1"].includes(location.hostname) &&
        !Object.hasOwn(a, "unlinkedStores")
      ) {
        const current = new URL(location.href);
        current.port = "3001";
        location.replace(current.href);
        return;
      }
      if (!Number.isSafeInteger(a?.version) ||
          !["rooms", "products", "blocked", "completed"].every(key => Array.isArray(a[key])))
        throw Error();
      setFeedLive(true);
      clearTimeout(feedTimeout.current);
      feedTimeout.current = setTimeout(() => setFeedLive(false), 10000);
      D((old) =>
        old && old.user?.name === a.user?.name &&
          (old.version > a.version || (old.version === a.version &&
            JSON.stringify(old.user) === JSON.stringify(a.user) &&
            old.automaticQris === a.automaticQris && old.qrisCode === a.qrisCode && old.unreadDiscussion === a.unreadDiscussion &&
            JSON.stringify(old.onlineStores) === JSON.stringify(a.onlineStores) &&
            JSON.stringify(old.shopStatus) === JSON.stringify(a.shopStatus) &&
            JSON.stringify(old.sellerActivity) === JSON.stringify(a.sellerActivity)))
          ? old
          : a,
      );
    } catch {
      setFeedLive(false);
      notify("Koneksi gagal. Mencoba lagi…");
    }
  }
  useEffect(() => {
    let polling = false, lastPoll = 0;
    async function tick(force = false, reload = false) {
      if (polling || (!force && document.hidden && Date.now()-lastPoll < 30000)) return;
      polling = true;
      lastPoll = Date.now();
      try { await refresh(reload, !force); } finally { polling = false; }
    }
    tick(true, performance.getEntriesByType("navigation")[0]?.type === "reload");
    const t = setInterval(tick, 3000);
    const resume = () => { if (!document.hidden) tick(true); };
    document.addEventListener("visibilitychange", resume);
    window.onhashchange = () => {
      R(location.hash.slice(1));
      setDecision(null);
      setAttachment("");
      setMovement("all");
      setAccepted(null);
      M(false);
      U("");
      H("");
      P(0);
      window.scrollTo(0, 0);
    };
    window.onkeydown = (e) => {
      if (e.key === "Escape") M(false);
    };
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", resume);
      clearTimeout(feedTimeout.current);
    };
  }, []);
  useEffect(() => {
    let box = document.querySelector(".messages");
    if (box) box.scrollTop = box.scrollHeight;
  }, [route, d?.rooms.find((r) => r.id == id)?.messages.length]);
  if (!d) return <main className="loading-market" role="status" aria-label="Memuat GoDigiBuy">{msg || <><BrandIcon /><div/>{[1,2,3,4].map(i=><span key={i}/>)}</>}</main>;
  const kind = d.user?.role;
  const closed = name => !!d.shopStatus?.[name] && d.shopStatus[name] !== "open";
  const paused = ["manual","inactive"].includes(d.shopStatus?.[seller]);
  const inactivity = now() - d.sellerActivity?.[seller];
  if (["verify", "forgot", "reset"].includes(path))
    return <main className="auth-screen">
      <Account key={route} path={path} token={id} data={d} post={post} refresh={refresh} />
    </main>;
  const protectedRoute = ![
    "",
    "home",
    "product",
    "store",
    "favorites",
    "privacy",
    "terms",
  ].includes(path);
  if (!kind && protectedRoute)
    return <Auth key={route} post={post} route={route} />;
  if (
    kind &&
    (["login", "register"].includes(path) ||
      (path === "admin" && kind !== "admin") ||
      (["seller", "edit"].includes(path) && kind !== "seller") ||
      (["wallet", "checkout", "rekber"].includes(path) && kind !== "buyer"))
  )
    return (
      <main className="market-main">
        <div className="panel narrow blank-state">
        <h1 className="page-title">{["login", "register"].includes(path) ? "Kamu sudah masuk" : "Halaman ini tidak tersedia untuk akunmu"}</h1>
        <a
          className="button-link"
          href={
            kind === "admin"
              ? "#admin"
              : kind === "seller"
                ? "#seller"
                : "#home"
          }
        >
          Kembali ke halaman akun
        </a>{" "}
        <button onClick={logout}>Keluar</button>
        </div>
      </main>
    );
  const sellers = [...(d.baseSellers || seedSellers), ...(d.addedSellers || [])];
  async function save(patch, action, to, onError) {
    B(true);
    try {
      const [[operation, payload]] = Object.entries(patch);
      const qris = d.liveQris && (operation === "topup" || (operation === "order" && payload.method === "QRIS"));
      if (qris && canResume) {
        setOpenPayment(d.payment.ref);
        return false;
      }
      if (qris && !d.automaticQris) throw Error("Jalankan ulang server GoDigiBuy untuk mengaktifkan konfirmasi QRIS otomatis.");
      if (qris && !qrisCode) throw Error("Kode unik belum tersedia. Perbarui server lokal sebelum membayar.");
      const submit = (version) => post({ version, action: operation,
        payload: qris ? { ...payload, qrisCode, qrisTotal:payload.total + qrisCode } : payload,
        retryRef: qris && payment?.status === "pending" ? payment.ref : undefined });
      const result = await submit(d.version).catch(async (error) => {
        const openingChat = operation === "order" && !payload.method && !payload.custom;
        if (error.status !== 409 || (!openingChat &&
          (operation !== "room" || (!payload.expectedStatus && !payload.message))))
          throw error;
        const response = await fetch("/api");
        if (!response.ok) throw error;
        const latest = await response.json();
        if (openingChat) {
          if (!me || latest.user?.name !== me) throw error;
          const existing = latest.rooms.find(r => !r.price && r.buyer === me &&
            (payload.shopChat ? r.shopChat && r.s === payload.s :
              r.pid === payload.pid && r.v === payload.v));
          if (existing) {
            to = "room/" + existing.id;
            return latest;
          }
          return submit(latest.version);
        }
        const order = latest.rooms.find((r) => r.id === payload.id);
        // A version conflict rejected the first append before it wrote anything.
        // Retry the single message only while the same user can see this room.
        if (payload.message) {
          if (!order || latest.user?.name !== me) throw Error("Periksa kembali akun dan ruang chat.");
          return submit(latest.version);
        }
        if (
          latest.user?.name !== me ||
          order?.s !== me ||
          order.status !== payload.expectedStatus
        )
          throw Error("Status pesanan berubah. Periksa kembali pesanan.");
        return submit(latest.version);
      });
      D(result);
      if (qris && result.payment) {
        if (location.hash.slice(1) === route) setOpenPayment(result.payment.ref);
        return true;
      }
      notify(action);
      if (to) go(to);
      return true;
    } catch (error) {
      (onError || notify)(
        error.message && error.message !== "Failed to fetch"
          ? error.message
          : "Gagal menyimpan. Periksa data terbaru dan coba lagi.",
      );
      refresh();
    } finally {
      B(false);
    }
  }
  const { products, rooms } = d,
    p = products.find((x) => x.id == id),
    room = rooms.find((x) => x.id == id),
    available = products.filter(
      (x) => x.status === "Approved" && !d.blocked.includes(x.s),
    ),
    done = d.completed;
  function moderate(product, status, reason = "") {
    return save(
      { moderate: { id: product.id, status, reason } },
      product.name + " · " + status,
    );
  }
  const decisionDialog = decision && (
    <DecisionDialog
      decision={decision}
      busy={busy}
      close={() => setDecision(null)}
      submit={(reason) => {
        if (decision.kind === "product") {
          const product = products.find((x) => x.id === decision.id);
          if (!product || product.status !== decision.previous) return false;
          return moderate(product, decision.status, reason);
        }
        if (decision.kind === "withdraw") {
          return save(
            {
              reviewWithdrawal: { id: decision.id, status: "Ditolak", reason },
            },
            decision.detail + " · Ditolak",
          );
        }
        if (
          room?.id !== decision.id ||
          room.status !== "Dispute" ||
          role !== "admin"
        )
          return false;
        return save(
          {
            room: { id: room.id, status: "Selesai", refundDenial: { reason } },
          },
          "Refund ditolak · " + room.name,
        );
      }}
    />
  );
  // Derive wallet entries from orders so each refund is counted once.
  const topups = d.topups || [];
  const entries = topups
    .filter((x) => x.buyer === me)
    .map((x) => ({ ...x, label: "Top up QRIS" }));
  if (kind === "buyer")
    for (const x of d.adjustments || [])
      entries.push({ ...x, label: "Koreksi saldo oleh admin" });
  for (const r of rooms) {
    if (r.custom && r.s === me && r.status === "Selesai")
      entries.push({
        t: r.completedAt || r.id,
        amount: r.price,
        label: "Penerimaan Rekber · " + r.name,
        order: r.id,
      });
    if ((r.buyer || defaultBuyer) !== me || !r.total) continue;
    if (r.method === "Saldo")
      entries.push({
        t: r.id,
        amount: -r.total,
        label: "Pembayaran #ORDER-" + r.id,
        order: r.id,
      });
    if (["Dibatalkan", "Dana dikembalikan"].includes(r.status))
      entries.push({
        t: r.refundedAt || r.id,
        amount: r.total,
        label: "Refund · " + r.name,
        order: r.id,
      });
  }
  entries.sort((a, b) => b.t - a.t);
  const wallet = entries.reduce((sum, x) => sum + x.amount, 0);
  function deposit(amount,requestId) {
    const cost = topUpCost(amount);
    if (amount < minTopUp) return notify("Minimal top up saldo "+money(minTopUp)+".");
    if (!cost || !Number.isSafeInteger(wallet + amount))
      return notify("Nominal tidak valid. Masukkan jumlah yang lebih kecil.");
    return save({ topup: { amount, ...cost, requestId } }, "Saldo bertambah " + money(amount));
  }
  const back = (
    <button
      className="link"
      onClick={() => (history.state?.market ? history.back() : go("home"))}
    >
      <ArrowLeft /> Kembali
    </button>
  );
  function like(x) {
    let a = fav.includes(x.id) ? fav.filter((i) => i !== x.id) : [...fav, x.id];
    F(a);
    localStorage.setItem(me ? "fav:" + me : "fav", JSON.stringify(a));
    notify(
      a.includes(x.id) ? "Ditambahkan ke favorit" : "Dihapus dari favorit",
    );
  }
  const salesByProduct = new Map();
  for (const sale of done) {
    if(!salesByProduct.has(sale.pid)) salesByProduct.set(sale.pid,[]);
    salesByProduct.get(sale.pid).push(sale);
  }
  function stats(x) {
    const sales = salesByProduct.get(x.id) || [],
      reviews = sales.filter((r) => r.rating);
    return (
      <small className="listing-stats">
        <span>
          <RatingStar filled={reviews.length > 0} />
          {reviews.length
            ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)
            : "Belum ada ulasan"}
        </span>
        <span><span className="listing-dot" aria-hidden="true">•</span>{sales.length} terjual</span>
      </small>
    );
  }
  function grid(list, choices) {
    return list.length ? (
      <div className="grid">
        {list.map((x) => {
          const matches =
            choices?.get(x.id) ||
            productOptions(x)
              .map((v, i) => ({ ...v, i }))
              .sort((a, b) => a.price - b.price);
          const first = matches[0];
          return (
            <article className="listing-card" key={x.id}>
              <a href={"#product/" + x.id + (first.i ? "/" + first.i : "")}>
                <div className="listing-photo">
                  <Art p={x} />
                  {(!x.stock || closed(x.s)) && <span className={closed(x.s) ? "closed-shop" : ""}>{closed(x.s) ? "Toko tutup" : "Stok habis"}</span>}
                </div>
                <section>
                  <h3>{x.name}</h3>
                  <strong>{money(first.price)}</strong>
                  {stats(x)}
                </section>
              </a>
              <a
                className="listing-shop"
                href={"#store/" + sellers.indexOf(x.s)}
              >
                <Store aria-hidden="true" />
                <span className="listing-username" title={username(x.s)}>{x.s.includes(" ") ? x.s : username(x.s)}</span>
                <SellerBadge data={d} name={x.s}/>
              </a>
              <button
                className="like"
                aria-label={"Favorit " + x.name}
                aria-pressed={fav.includes(x.id)}
                onClick={() => like(x)}
              >
                <Heart />
              </button>
            </article>
          );
        })}
      </div>
    ) : (
      <div className="panel">
        Tidak ada produk. Coba kategori lain atau ubah pencarian.
      </div>
    );
  }
  function otherStores(references) {
    const items = relatedProducts(available, references, d.shopStatus || {});
    if (!items.length) return null;
    return <div className="other-stores">
      <div className="related-heading"><h2>Produk serupa dari toko lain</h2></div>
      {grid(items)}
    </div>;
  }
  const storeReviews = (name) => done.filter((r) => r.s === name && r.rating);
  function profile(name, compact = false) {
    return (
      <SellerProfile data={d}
        compact={compact}
        name={name}
        rooms={rooms}
        reviews={storeReviews(name)}
        lastAction={d.sellerActivity?.[name]}
      />
    );
  }
  let content;
  if (path === "account") {
    content = <>{back}<Account key={route + me} path={path} data={d} post={post} refresh={refresh} />
      {kind === "buyer" && <nav className="account-menu" aria-label="Menu akun lainnya">
        {canResume && <button onClick={() => setOpenPayment(d.payment.ref)}><QrCode /> {d.payment.status === "review" ? "Periksa QRIS" : "QRIS aktif"}</button>}
        <a href="#wallet"><Wallet /> Top up saldo</a>
        <a href="#discussion"><Users /> Diskusi Publik{d.unreadDiscussion && <span className="discussion-new">Baru</span>}</a>
        <a href="#support"><Headphones /> Tiket bantuan</a>
        <a href="#terms"><ShieldCheck /> Ketentuan &amp; privasi</a>
        <button className="sign-out" onClick={logout}><LogOut /> Keluar</button>
      </nav>}</>;
  } else if (["privacy", "terms"].includes(path)) {
    content = <>{back}<Policy privacy={path === "privacy"} /></>;
  } else if (path === "support") {
    content = <>{back}<Support key={me+id} applying={id==="seller" && kind==="buyer"} data={d} save={save} busy={busy} admin={kind === "admin"} /></>;
  } else if (path === "discussion") {
    content = (
      <>
        {back}
        <Discussion
          key={me}
          unread={d.unreadDiscussion}
          refresh={refresh}
          me={me}
          sellers={sellers}
          blocked={d.blocked}
          notify={notify}
        />
      </>
    );
  } else if (path === "store" && sellers[id]) {
    const s = sellers[id],
      list = available.filter((x) => x.s === s);
    const openShopChat = () => {
      if (!me) return go("login/store/" + id);
      const existing = rooms.find(
        (r) => r.s === s && r.shopChat && r.buyer === me,
      );
      if (existing) return go("room/" + existing.id);
      const chatId = now();
      save(
        { order: { id: chatId, shopChat: true, s } },
        "Chat toko dibuka",
        "room/" + chatId,
      );
    };
    content = (
      <>
        {back}
        <div className="panel storefront">
          <div className="store-cover" aria-hidden="true" />
          <div className="shop-heading">
            {profile(s)}
            <div className="store-totals">
              <Share label="Bagikan toko" />
              {(!kind || kind === "buyer") && !d.blocked.includes(s) && (
                <button
                  className="active"
                  disabled={busy}
                  onClick={openShopChat}
                >
                  <MessageCircle />
                  Chat Seller
                </button>
              )}
            </div>
          </div>
          <div className="shop-summary">
            <span>
              <Package /> <b>{list.filter((x) => x.stock > 0).length}</b> produk
              tersedia
            </span>
            <span>
              <ShoppingBag />
              <b>{d.reputation?.[s]?.success || 0}</b> transaksi selesai
            </span>
            {s.includes(" ") && <span>{username(s)}</span>}
          </div>
          <Reputation data={d} name={s}/>
        </div>
        <StoreInfo availability={d.shopStatus?.[s]} info={d.shopInfo?.[s]} />
        <div className="shop-links">
          <a href={"#store/" + id} aria-current={!role ? "page" : undefined}>
            Produk ({list.length})
          </a>
          <a
            href={"#store/" + id + "/reviews"}
            aria-current={role === "reviews" ? "page" : undefined}
          >
            Ulasan ({storeReviews(s).length})
          </a>
        </div>
        {role === "reviews" ? (
          <div className="panel">
            <Reviews items={storeReviews(s)} />
          </div>
        ) : (
          <Catalog key={s} list={list} done={done} grid={grid} recommendations={() => otherStores(list)} />
        )}
      </>
    );
  } else if (!path || path === "home" || path === "favorites") {
    const list = available.filter(
      (x) =>
        (path !== "favorites" || fav.includes(x.id)) &&
        (!cat || categoryId(x) === cat) && (cat !== 7 || !game || gameType(x) === game),
    );
    content = (
      <>
        {path !== "favorites" && !q.trim() && (
          <div className="banner home-banner">
            <h1>
              Belanja aman dengan <em>Rekber</em>
            </h1>
            <p>Dana ditahan sampai admin merilisnya ke seller.</p>
            <a href="#rekber">
              Buka Rekber <ArrowRight />
            </a>
          </div>
        )}
        <CategoryChips label="Kategori produk" options={filters} value={cat}
          select={i => { C(i); chooseGame(""); }} />
        {cat === 7 && <CategoryChips secondary label="Jenis produk game"
          options={gameFilters} value={game} select={chooseGame} />}
        <Catalog key={cat+game+path}
          latestByDefault={path !== "favorites" && !q.trim()}
          list={list}
          done={done}
          grid={grid}
          heading={
            path === "favorites"
              ? "Favorit"
              : q
                ? "Hasil pencarian"
                : cat
                  ? categories.find((x) => x.id === cat).name
                  : "Semua produk"
          }
          query={path === "favorites" ? "" : q}
          stores={
            path === "favorites" ? [] : [...new Set(list.map((x) => x.s))]
          }
          external={{
            sort: [sort, S],
            filters: [catalogFilters, setCatalogFilters],
          }}
          reset={home}
          title={path === "favorites" || q.trim() ? "h1" : "h2"}
        />
        {path !== "favorites" && !q.trim() && !cat && (
          <div className="catalog-extras">
            {d.promo && available.filter(p=>p.id===d.promo.pid).map(p=>
              <a className="home-promo" key={p.id} href={productLink(p)}>
                <Art p={p}/><span><small>Promosi · {username(p.s)}</small><b>{d.promo.title}</b></span><ArrowRight/>
              </a>)}
            {!Object.values(catalogFilters).some(Boolean) && sort==="Rekomendasi" &&
              <Highlights data={d} list={list} Art={Art} money={money} live={feedLive}
                showAll={order => {
                  S(order);
                  requestAnimationFrame(() => {
                    const bar = document.querySelector(".catalog-bar");
                    bar?.scrollIntoView({block:"start"});
                    bar?.querySelector("h2")?.focus({preventScroll:true});
                  });
                }} />}
            <SellerCTA data={d}/>
          </div>
        )}
      </>
    );
  } else if (path === "rekber" || path === "info")
    content = (
      <>
        {back}
        <Rekber
          pendingQris={pendingQris}
          qrisCode={qrisCode}
          sellers={sellers}
          key={id || "list"}
          d={d}
          me={me}
          account={me}
          buyers={buyers}
          creating={id === "buat"}
          wallet={wallet}
          save={save}
          busy={busy}
          deposit={deposit}
        />
      </>
    );
  else if (path === "wallet") {
    const historyRows = entries.filter(
      (x) =>
        movement === "all" || (movement === "in" ? x.amount > 0 : x.amount < 0),
    );
    content = (
      <>
        {back}
        <div className="wallet-page">
          <h1 className="page-title">Saldo</h1>
          <div className="panel wallet-funds">
            <div className="wallet-summary">
              <Wallet aria-hidden="true" /> Saldo yang tersedia
              <strong aria-live="polite">{money(wallet)}</strong>
            </div>
            <div className="wallet-topup">
              <h2>Top up lewat QRIS</h2>
              {(d.simulation || d.liveQris) ? <TopUp pending={pendingQris} code={qrisCode} live={d.liveQris} busy={busy} deposit={deposit} /> : <p>Top up belum aktif.</p>}
            </div>
          </div>
          <div className="panel wallet-history">
            <h2>Riwayat saldo</h2>
            {entries.length > 0 && (
              <div className="ledger-tabs">
                {[
                  ["all", "Semua"],
                  ["in", "Masuk"],
                  ["out", "Keluar"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    aria-pressed={movement === key}
                    onClick={() => setMovement(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {!!entries.length && !historyRows.length && (
              <p className="table-empty">
                Belum ada saldo {movement === "in" ? "masuk" : "keluar"}.
              </p>
            )}
            {!entries.length && (
              <div className="wallet-empty">
                <Clock aria-hidden="true" />
                <b>Belum ada transaksi</b>
                <span>
                  Top up, pembayaran saldo, dan refund akan muncul di sini.
                </span>
              </div>
            )}
            {historyRows.map((x, i) => (
              <div className="movement" key={i}>
                <span
                  aria-hidden="true"
                  className={x.amount > 0 ? "incoming" : ""}
                >
                  {x.amount > 0 ? <ArrowDownLeft /> : <ArrowUpRight />}
                </span>
                <div>
                  {x.order ? (
                    <a href={"#room/" + x.order}>{x.label}</a>
                  ) : (
                    x.label
                  )}
                  <small>{time(x.t)}</small>
                  {x.paymentCode && <small>Kode unik {money(x.paymentCode)} · Dibayar {money(x.total)}</small>}
                </div>
                <b className={x.amount > 0 ? "credit" : ""}>
                  {x.amount > 0 ? "+" : "−"}
                  {money(Math.abs(x.amount))}
                </b>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  } else if (
    p &&
    available.includes(p) &&
    ["product", "checkout"].includes(path)
  ) {
    const options = productOptions(p),
      selected =
        Number.isInteger(Number(requestedRole)) &&
        options[Number(requestedRole)]
          ? Number(requestedRole)
          : 0,
      { price, v } = options[selected],
      { platformFee, escFee, total } = transactionCost(price, d, esc);
    const details = selectedDetails(p, options[selected]);
    const warranty = warrantyText(details.warranty);
    const WarrantyIcon =
      warranty === "Tanpa garansi" || !String(details.warranty ?? "").trim()
        ? ShieldOff
        : ShieldCheck;
    const agreement = JSON.stringify([
      p.id,
      p.name,
      p.s,
      v,
      details.desc, details.duration, details.eta, p.revision,
      p.terms,
      warranty,
      esc,
      price,
      platformFee,
      total,
    ]);
    const agreed = (d.simulation || d.liveQris) && !closed(p.s) && details.stock > 0 && accepted === agreement;
    function start(pay) {
      if (!me) return go("login/product/" + p.id + "/" + selected);
      if (kind !== "buyer")
        return notify("Gunakan akun buyer untuk berbelanja.");
      if (busy || (pay && (!details.stock || !agreed))) return;
      if (pay && useBalance && wallet < total)
        return notify("Saldo belum cukup.");
      let old =
        !pay &&
        rooms.find(
          (r) =>
            (r.buyer || defaultBuyer) === me &&
            r.pid === p.id &&
            r.v === v &&
            !r.price,
        );
      if (old) return go("room/" + old.id);
      if(pay && buying.current && rooms.some(r=>r.id===buying.current)) return go("room/"+buying.current);
      const r = {
        id: pay ? checkoutId(buying) : now(),
        pid: p.id,
        buyer: me,
        method: pay ? (useBalance ? "Saldo" : "QRIS") : null,
        name: p.name,
        s: p.s,
        v,
        price: pay ? price : 0,
        platformFee: pay ? platformFee : 0,
        escFee: pay ? escFee : 0,
        total: pay ? total : 0,
        esc: pay && esc,
        status: pay ? (esc ? "Dana ditahan" : "Dibayar") : "Chat",
        messages: [],
      };
      save(
        { order: r },
        pay ? (d.liveQris ? "Pembayaran berhasil" : "Pembayaran simulasi berhasil") : "Chat dibuka",
        "room/" + r.id,
      );
    }
    content = (
      <>
        {back}
        {path === "product" ? (
          <>
            <div className="panel split product-view">
              <ProductImage p={p}>
                <Art p={p} />
              </ProductImage>
              <div className="purchase-side">
                <div className="detail-kicker">
                  <span>{categoryId(p) === 7 ? gameType(p) : categoryId(p) === 6 ? "Jasa" : "Produk digital"}</span>
                  <div>
                    <button
                      className="save-product"
                      aria-label="Simpan ke favorit"
                      aria-pressed={fav.includes(p.id)}
                      onClick={() => like(p)}
                    >
                      <Heart />
                    </button>
                    <Share label="Bagikan" />
                  </div>
                </div>
                <h1 className="product-name">{p.name}</h1>
                <p className="product-price" aria-live="polite">{money(price)}</p>
                <ProductFacts
                  onReviews={() => go("store/" + sellers.indexOf(p.s) + "/reviews")}
                  stock={details.stock}
                  warranty={warranty}
                  sales={done.filter((r) => r.pid === p.id)}
                />
                <div className="product-seller">
                  <a
                    className="seller-link"
                    href={"#store/" + sellers.indexOf(p.s)}
                  >
                    {profile(p.s, true)}
                  </a>
                  <dl className="delivery-estimate" aria-live="polite">
                    {options[selected].duration && <><dt>Durasi</dt><dd>{details.duration}</dd></>}
                    <dt>Estimasi pengiriman</dt>
                    <dd>{p.eta || "Tanyakan ke seller"}</dd>
                  </dl>
                </div>
                <b className="variant-heading">Pilih variasi</b>
                <div className="variant-choices">
                  {options.map((option, i) => (
                    <button
                      key={option.v}
                      aria-pressed={selected === i}
                      onClick={() => {
                        const next = "product/" + p.id + "/" + i;
                        history.replaceState(history.state, "", "#" + next);
                        R(next);
                      }}
                    >
                      {option.v}
                      {options.length > 1 && <span>{money(option.price)}</span>}
                    </button>
                  ))}
                </div>

                <div className="flex actions">
                  <button onClick={() => start(false)}>
                    <MessageCircle />
                    Chat Seller
                  </button>
                  <button
                    className="active"
                    disabled={!details.stock || closed(p.s) || (!d.simulation && !d.liveQris)}
                    onClick={() => go("checkout/" + id + "/" + selected)}
                  >
                    {!d.simulation && !d.liveQris ? "Pembayaran belum aktif" : closed(p.s) ? "Toko tutup" : details.stock ? "Beli Sekarang" : "Stok habis"}
                  </button>
                </div>
              </div>
            </div>
            <ProductText key={p.id+"-"+selected} product={details} />
            {otherStores([p])}
            {available.some((x) => x !== p && x.s === p.s) && (
              <>
                <div className="related-heading">
                  <h2>Produk lain dari {p.s.includes(" ") ? p.s : username(p.s)}</h2>
                  <a href={"#store/" + sellers.indexOf(p.s)}>
                    Lihat toko <ArrowRight />
                  </a>
                </div>
                {grid(
                  available.filter((x) => x !== p && x.s === p.s).slice(0, 5),
                )}
              </>
            )}
          </>
        ) : (
          <div className="panel narrow checkout-panel">
            <h1>Checkout</h1>
            <section className="checkout-item" aria-labelledby="checkout-title">
              <SellerIdentity data={d} name={p.s} avatar className="checkout-store" />
              <Art p={p} />
              <div className="checkout-meta">
                <h3 id="checkout-title">{p.name}</h3>
                <strong>{v}</strong>
                <div className="checkout-price">
                  <b>{money(price)}</b>
                  <span>{details.stock ? "Stok " + details.stock : "Stok habis"}</span>
                </div>
              </div>
              <div className="checkout-warranty">
                <WarrantyIcon aria-hidden="true" />
                <span>{warranty}</span>
              </div>
            </section>
            <fieldset className="protection checkout-options">
              <legend>Perlindungan transaksi</legend>
              <div>
                {[true, false].map((protectedPayment) => (
                  <label key={String(protectedPayment)}>
                    {protectedPayment ? <ShieldCheck /> : <Handshake />}
                    <strong>
                      {protectedPayment ? "Pakai Rekber" : "Langsung Bayar"}
                    </strong>
                    <input
                      type="radio"
                      name="protection"
                      checked={esc === protectedPayment}
                      onChange={() => {
                        setAccepted(null);
                        E(protectedPayment);
                      }}
                    />
                    <span>
                      {protectedPayment
                        ? "Dana ditahan sampai admin merilisnya. Dispute hingga 30 hari."
                        : "Cair saat konfirmasi atau setelah 72 jam. Komplain hingga 7 hari."}
                    </span>
                    <b>
                      {protectedPayment && d.esc ? "+" + money(d.esc) : "Rp0"}
                    </b>
                  </label>
                ))}
              </div>
              <details className="option-guide">
                <summary>
                  <span>Baca selengkapnya</span>
                  <span>Tampilkan lebih sedikit</span>
                  <ChevronDown aria-hidden="true" />
                </summary>
                <b>Pakai Rekber</b>
                <p>{escrowNotice}</p>
                <b>Langsung Bayar</b>
                <p>{directPaymentNotice}</p>
              </details>
            </fieldset>
            {[
              ["Harga produk", price],
              ["Biaya platform", platformFee],
              ["Biaya Rekber", escFee],
              ...(!d.liveQris || useBalance ? [["Total pembayaran", total]] : []),
            ].map(([k, n]) => (
              <p
                key={k}
                className="row"
                aria-live={k === "Total pembayaran" ? "polite" : undefined}
              >
                {k}
                <b>{money(n)}</b>
              </p>
            ))}
            {d.liveQris && !useBalance && <QrisTotal subtotal={total} code={qrisCode} />}
            <div className="purchase-consent">
              <b>Wajib membaca deskripsi dan ketentuan produk</b>
              <details>
                <summary>Baca deskripsi dan ketentuan</summary>
                <h4>Deskripsi</h4>
                <p>{details.desc}</p>
                {options[selected].duration && <p>Durasi · {details.duration}</p>}
                {p.eta && <p>Estimasi pengiriman · {p.eta}</p>}
                <h4>Ketentuan produk</h4>
                <p>
                  Varian yang dibeli: {v}. {warranty}.
                </p>
                {p.terms && <p>{p.terms}</p>}
                <p>{esc ? escrowNotice : directPaymentNotice}</p>
              </details>
              <p>Dengan membeli, kamu menyetujui ketentuan produk ini.</p>
              {!d.simulation && !d.liveQris ? <b role="status">Pembayaran belum aktif.</b> : closed(p.s) ? <b role="status">Toko tutup. Pembayaran belum tersedia.</b> : agreed ? (
                <b role="status">Ketentuan disetujui</b>
              ) : (
                <button
                  className="active"
                  disabled={!details.stock || closed(p.s) || (!d.simulation && !d.liveQris)}
                  onClick={() => {
                    setAccepted(agreement);
                    setUseBalance(false);
                    requestAnimationFrame(() =>
                      document.querySelector(".payment input:checked")?.focus(),
                    );
                  }}
                >
                  Terima
                </button>
              )}
            </div>
            {agreed && (
              <>
                <fieldset className="protection payment">
                  <legend>Metode pembayaran</legend>
                  <div>
                    {[false, true].map((balance) => (
                      <label key={String(balance)}>
                        {balance ? <Wallet /> : <QrCode />}
                        <strong>{balance ? "Saldo" : "QRIS"}</strong>
                        <input
                          type="radio"
                          name="payment"
                          checked={balance === useBalance}
                          onChange={() => setUseBalance(balance)}
                        />
                        <span>
                          {balance
                            ? "Tersedia " + money(wallet)
                            : "Bayar langsung tanpa top up"}
                        </span>
                      </label>
                    ))}
                  </div>
                  {useBalance && wallet < total && (
                    <div className="shortfall">
                      <strong role="status">
                        Saldo kurang {money(total - wallet)}
                      </strong>
                      <TopUp pending={pendingQris} code={qrisCode} live={d.liveQris}
                        busy={busy}
                        deposit={deposit}
                        shortfall={total - wallet}
                      />
                    </div>
                  )}
                </fieldset>
                {d.simulation && !useBalance && (
                  <div className="checkout-qr">
                    <QRCodeSVG
                      size={172}
                      marginSize={4}
                      title="Kode simulasi QRIS"
                      value={
                        "DEMO GoDigiBuy - bukan pembayaran QRIS - produk " +
                        p.id +
                        " - " +
                        money(total)
                      }
                    />
                    <b>Simulasi QRIS · {money(total)}</b>
                    <span>Kode demo ini tidak menerima pembayaran.</span>
                  </div>
                )}
                <button
                  className="active"
                  disabled={!details.stock || busy || (useBalance && wallet < total)}
                  onClick={() => start(true)}
                >
                  {d.liveQris && !useBalance ? "Buat QRIS" :
                    (useBalance ? "Bayar pakai saldo" : "Simulasi bayar QRIS") + " · " + money(total)}
                </button>
              </>
            )}
          </div>
        )}
      </>
    );
  } else if (path === "room" && !room) {
    content = (
      <div className="panel room-empty">
        <b>Percakapan tidak tersedia.</b>
        <ChatRetention />
        <a href={kind === "seller" ? "#seller/orders" : kind === "admin" ? "#admin/rooms" : "#chat"}>
          Kembali ke daftar chat
        </a>
      </div>
    );
  } else if (
    path === "room" &&
    room &&
    (role === "admin"
      ? room.price > 0
      : role === "seller"
        ? sellers.includes(room.s) || room.s === me
        : (room.buyer || defaultBuyer) === me)
  ) {
    const r = room,
      buyer = r.buyer || defaultBuyer,
      cancellable = [
        "Dana ditahan",
        "Dibayar",
        "Menunggu",
        "Disetujui",
      ].includes(r.status),
      contact = role === "seller" ? buyer : r.s,
      who = role === "admin" ? "Admin" : role === "seller" ? r.s : me;
    function update(changes, action) {
      return save(
        {
          room: {
            id: r.id,
            ...(changes.messages
              ? { message: changes.messages.at(-1) }
              : changes),
          },
        },
        action,
      );
    }
    function status(status) {
      if (busy) return;
      if (status === "Dibatalkan" || status === "Dana dikembalikan") {
        if (status === "Dibatalkan" ? !cancellable : r.status !== "Dispute")
          return;
        if (
          !confirm(
            status +
              " · " +
              money(r.total) +
              " akan masuk ke saldo " +
              buyer +
              ". Lanjutkan?",
          )
        )
          return;
        return save(
          { room: { id: r.id, status } },
          status + " · Refund " + money(r.total) + " ke saldo pembeli",
        );
      }
      if (confirm("Ubah status menjadi " + status + "?"))
        update(
          { status, ...(status === "Selesai" && { completedAt: now() }) },
          status,
        );
    }
    const linkedProduct = available.find((product) => product.id === r.pid);
    const variantIndex = linkedProduct
      ? productOptions(linkedProduct).findIndex((v) => v.v === r.v)
      : -1;
    const buyerView = kind === "buyer";
    content = (
      <>
        {back}
        <div className={buyerView ? "buyer-room" : "standard-room"}>
          {buyerView && (
            <BuyerThreads rooms={rooms} me={me} current={r.id} embedded />
          )}
          <div className="panel conversation" key={route}>
            <div className="room-title">
              <div className="room-contact">
                <h1>
                  <Identity name={contact} avatar />
                </h1>
                {role === "seller" ? (
                  <span>
                    Penerima <Identity name={r.s} />
                  </span>
                ) : (
                  <span>Pembeli {username(buyer)}</span>
                )}
              </div>
              {r.esc && (
                <b>
                  <ShieldCheck /> Rekber
                </b>
              )}
            </div>
            {!r.shopChat && (
              <div className="room-order">
                <OrderThumb product={products.find((x) => x.id === r.pid)} />
                <div>
                  {buyerView && linkedProduct ? (
                    <a
                      className="chat-product-link"
                      href={
                        "#product/" + r.pid + "/" + Math.max(0, variantIndex)
                      }
                    >
                      {r.name}
                      <ChevronRight />
                    </a>
                  ) : (
                    <b>{r.name}</b>
                  )}
                  <span>
                    {r.v}
                    {!!r.total && " · " + (r.method || "QRIS")}
                  </span>
                </div>
                {!!r.total && (
                  <div>
                    <b>{money(r.total)}</b>
                    {r.paymentCode && <span>Kode unik {money(r.paymentCode)}</span>}
                    <span>{orderStatus(r)}</span>
                  </div>
                )}
                {buyerView &&
                  !role &&
                  !r.price &&
                  linkedProduct &&
                  variantIndex >= 0 &&
                  (d.simulation || d.liveQris) && !closed(linkedProduct.s) && selectedDetails(linkedProduct,productOptions(linkedProduct)[variantIndex]).stock > 0 && (
                    <a
                      className="chat-buy"
                      href={"#checkout/" + r.pid + "/" + variantIndex}
                    >
                      Beli sekarang
                    </a>
                  )}
              </div>
            )}
            {!!r.price && <Timeline r={r} time={time}/>}
            {r.custom && (
              <details className="deal-note" open={r.status === "Menunggu"}>
                <summary>Catatan & rincian Rekber</summary>
                <p>{r.note}</p>
              </details>
            )}
            {["Dibatalkan", "Dana dikembalikan"].includes(r.status) && (
              <p className="credit">
                {money(r.total)} dikembalikan ke saldo {username(buyer)}.{" "}
                {!role && <a href="#wallet">Lihat saldo →</a>}
              </p>
            )}
            {r.refundDenial && (!role || role === "admin") && (
              <div className="decision-note">
                <b>Permintaan refund ditolak</b>
                {r.refundDenial.reason && <div>{r.refundDenial.reason}</div>}
              </div>
            )}
            {!r.price && <ChatRetention />}
            {!!r.price && (
              <div className="room-note">
                {r.esc &&
                  ["Dikirim", "Menunggu rilis admin"].includes(r.status) && (
                    <span>
                      {r.confirmedAt ? "Pembeli sudah konfirmasi. " : ""}Dana
                      ditahan sampai admin merilisnya.{" "}
                    </span>
                  )}
                {!r.esc && r.status === "Dikirim" && r.delivery && (
                  <span>
                    Dana cair saat konfirmasi atau otomatis pada{" "}
                    {time(releaseAt(r))}.{" "}
                  </span>
                )}
                {r.autoCompleted && (
                  <span>Selesai otomatis setelah 72 jam. </span>
                )}
                {activeReport(r) && (
                  <b>
                    {r.esc ? "Dispute" : "Komplain"} aktif. Menunggu tindak
                    lanjut admin.{" "}
                  </b>
                )}
                {r.custom && (
                  <>
                    {r.status === "Menunggu" &&
                      (role === "seller"
                        ? "Periksa catatan sebelum menyetujui transaksi. "
                        : "Menunggu persetujuan " + username(r.s) + ". ")}
                    {r.status === "Disetujui" &&
                      "Dana ditahan. Menunggu pengiriman dari " +
                        username(r.s) +
                        ". "}
                    {r.status === "Dikirim" &&
                      "Menunggu konfirmasi penerimaan dari " +
                        username(buyer) +
                        ". "}
                    {r.status === "Selesai" &&
                      money(r.price) + " diteruskan ke " + username(r.s) + ". "}
                  </>
                )}
                {!r.esc && "Langsung Bayar · "}Admin dapat memantau transaksi
                ini.
              </div>
            )}
            <div
              className="messages"
              role="log"
              aria-label="Riwayat pesan"
              tabIndex={0}
            >
              {!r.messages.length &&
                (buyerView && !role ? (
                  <SuggestedQuestions order={r} />
                ) : (
                  <div className="room-empty">
                    <b>Belum ada pesan</b>
                    {role
                      ? "Kirim pesan untuk memulai percakapan."
                      : "Tanyakan detail produk kepada seller di sini."}
                  </div>
                ))}
              {r.messages.map((m, i) => {
                const date = new Date(m.t);
                const newDay =
                  !i ||
                  date.toDateString() !==
                    new Date(r.messages[i - 1].t).toDateString();
                return (
                  <React.Fragment key={m.t}>
                    {newDay && (
                      <div className="room-day">
                        {date.toLocaleDateString("id-ID", {
                          dateStyle: "long",
                        })}
                      </div>
                    )}
                    <div
                      className={
                        "bubble" +
                        (who === m.who ? " mine" : "") +
                        (m.who === "Admin" ? " moderator" : "")
                      }
                    >
                      {(newDay || r.messages[i - 1].who !== m.who) && (
                        <b>
                          {m.who === "Admin" ? (
                            "Admin GoDigiBuy"
                          ) : (
                            <Identity name={m.who} />
                          )}
                        </b>
                      )}
                      {r.delivery && m.t === r.delivery.t && m.who === r.s ? (
                        role === "admin" ? (
                          "Produk dikirim"
                        ) : (
                          <DeliveryMessage
                            order={r}
                            buyer={!role}
                            busy={busy}
                            update={update}
                          />
                        )
                      ) : (
                        m.text && <div>{m.text}</div>
                      )}
                      {m.url && (
                        <a
                          href={m.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Paperclip />
                          {m.filename || "Buka lampiran"}
                        </a>
                      )}
                      <time dateTime={date.toISOString()}>
                        {date.toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
            <form
              className="flex composer"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                let f = e.target,
                  text = f.text.value.trim(),
                  file = f.file.files[0];
                if (!text && !file)
                  return notify("Tulis pesan atau pilih berkas");
                try {
                  B(true);
                  let url = await upload(file);
                  if (
                    await update(
                      {
                        messages: [
                          ...r.messages,
                          { who, text, url, filename: file?.name, t: now() },
                        ],
                      },
                      "Pesan terkirim",
                    )
                  ) {
                    f.reset();
                    setAttachment("");
                    f.elements.text.focus();
                    N("");
                  }
                } catch {
                  notify("Gunakan JPG, PNG, WebP atau PDF maksimal 5 MB");
                } finally {
                  B(false);
                }
              }}
            >
              {attachment && (
                <div className="draft-file">
                  {attachment}
                  <button
                    type="button"
                    aria-label="Hapus lampiran"
                    disabled={busy}
                    onClick={(e) => {
                      e.currentTarget.form.elements.file.value = "";
                      setAttachment("");
                    }}
                  >
                    <X />
                  </button>
                </div>
              )}
              <label
                className="clip"
                title="Lampirkan JPG, PNG, WebP atau PDF hingga 5 MB"
              >
                <Paperclip />
                <input
                  aria-label="Lampiran"
                  type="file"
                  name="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={busy}
                  onChange={(e) => setAttachment(e.target.files[0]?.name || "")}
                />
              </label>
              <input
                name="text"
                readOnly={busy}
                aria-label={"Pesan sebagai " + who}
                placeholder="Tulis pesan…"
              />
              <button disabled={busy} aria-label="Kirim" className="active">
                <Send />
              </button>
            </form>
            <div className="room-actions">
              {role === "seller" && (
                <Fulfill order={r} save={save} busy={busy} upload={upload} />
              )}
              {!role && cancellable && (
                <button
                  className="cancel-order"
                  disabled={busy}
                  onClick={() => status("Dibatalkan")}
                >
                  Batalkan pesanan
                </button>
              )}
              {role === "admin" &&
                activeReport(r) &&
                r.status !== "Dispute" && (
                  <ResolveReport
                    update={update}
                    busy={busy}
                    report={r.report}
                  />
                )}
              {role === "admin" && releasable(r) && (
                <ReleaseFunds r={r} save={save} money={money} busy={busy} />
              )}
              {role === "admin" && r.status === "Dispute" && (
                <>
                  <button
                    onClick={() =>
                      setDecision({
                        kind: "refund",
                        id: r.id,
                        title: "Tolak refund?",
                        detail:
                          r.name +
                          " · Dana " +
                          money(r.price) +
                          " akan diteruskan ke " +
                          r.s +
                          ".",
                        recipient: "buyer " + buyer,
                        action: "Tolak refund dan teruskan dana",
                      })
                    }
                  >
                    Teruskan ke {username(r.s)}
                  </button>
                  <button onClick={() => status("Dana dikembalikan")}>
                    Kembalikan ke buyer
                  </button>
                </>
              )}
            </div>
            {!role && !r.custom && r.status === "Selesai" && (
              <ReviewEditor key={r.id} order={r} update={update} busy={busy} />
            )}
          </div>
        </div>
      </>
    );
  } else if (path === "chat") {
    content = (
      <>
        {back}
        <div className="panel conversation-list buyer-inbox">
          <BuyerThreads key={route + me} rooms={rooms} group={id} me={me} />
        </div>
      </>
    );
  } else if (path === "orders") {
    const list = rooms.filter(
      (r) => ((r.buyer || defaultBuyer) === me || r.s === me) && r.price,
    );
    content = (
      <>
        {back}
        <OrderHistory
          rooms={list}
          products={products}
          me={me}
          money={money}
          time={time}
        />
      </>
    );
  } else if (["seller", "admin"].includes(path)) {
    const admin = path === "admin",
      tabs = admin
        ? adminPages.map((page) => page.title)
        : sellerLabels,
      title = tabs[tab],
      items = products.filter((x) => admin || x.s === seller),
      { sales, balance, held, withdrawable } = sellerFunds(d, seller);
    function switchTab(i) {
      if (route !== sellerRoutes[i]) go(sellerRoutes[i]);
      U("");
      H("");
      P(0);
    }
    let rows = [],
      headers = [],
      form;
    if (admin && adminPages[tab].key === "promo") {
      form = <PromoEditor data={d} save={save} busy={busy}/>;
    } else if (admin && adminPages[tab].key === "support") {
      form = <Support data={d} save={save} busy={busy} admin />;
    } else if (admin && adminPages[tab].key === "account") {
      form = <Account path="account" data={d} post={post} refresh={refresh} admin />;
    } else if (admin && adminPages[tab].key === "users") {
      form = <UserDirectory data={d} tab={tab} save={save} busy={busy} money={money} />;
    } else if (admin && adminPages[tab].key === "qris") {
      const labels = {
        creating:"Menyiapkan", pending:"Menunggu", verifying:"Verifikasi otomatis",
        settlement:"Berhasil", expire:"Kedaluwarsa", cancel:"Dibatalkan", review:"Perlu ditinjau",
      };
      headers = ["Transaksi", "Buyer", "Nominal", "Biaya", "Kode unik", "Total bayar", "Status"];
      rows = (d.qrisHistory || []).map(row => [
        <div className="ops-qris" data-search={[row.ref,row.transactionId,row.orderId,row.type,row.total,row.base,row.code].join(" ")}>
          <b>{row.type}</b>
          <small>{time(row.created)}</small>
          {row.paidAt && <small>Tercatat {time(row.paidAt)}</small>}
          {row.reason && <small>{row.reason}</small>}
          {row.status === "review" && row.reason === "Pembayaran diterima, pencatatan transaksi gagal" &&
            <button type="button" onClick={async e => {
              const button = e.currentTarget;
              button.disabled = true;
              try {
                await post({ref:row.ref,operation:"reconcile"}, "/api/qris");
                notify("Pembayaran terverifikasi dan tercatat.");
              } catch (error) { notify(error.message); }
              finally { button.disabled = false; await refresh(); }
            }}>Periksa ulang ke gateway</button>}
          <details>
            <summary>Referensi</summary>
            <small>GoDigiBuy · {row.ref}</small>
            {row.transactionId && <small>Gateway · {row.transactionId}</small>}
            {row.orderId && <small>Order · {row.orderId}</small>}
          </details>
        </div>,
        username(row.buyer), money(row.base), money(row.total - row.base - (row.code || 0)),
        row.code ? money(row.code) : "—", money(row.total), labels[row.status] || row.status,
      ]);
    } else if (title === "Seller") {
      headers = ["Seller", "Produk", "Transaksi selesai", "Status", "Badge", "Aksi"];
      rows = sellers.map((s) => {
        let off = d.blocked.includes(s);
        return [
          <div className="ops-person" data-search={s + " " + username(s)}>
            <span>
              {s
                .split(" ")
                .map((word) => word[0])
                .join("")}
            </span>
            <div>
              <b>{s.includes(" ") ? s : username(s)}</b>
              {s.includes(" ") && <small>{username(s)}</small>}
            </div>
          </div>,
          products.filter((p) => p.s === s).length,
          d.reputation?.[s]?.success || 0,
          off ? "Nonaktif" : "Aktif",
          d.unlinkedStores.includes(s) ? "—" :
            <BadgePicker data={d} name={s} busy={busy} save={save} />,
          <button
            disabled={busy}
            className={off ? "" : "ops-danger"}
            onClick={() =>
              confirm((off ? "Aktifkan " : "Nonaktifkan ") + s + "?") &&
              save(
                { block: { s, off: !off } },
                s + (off ? " diaktifkan" : " dinonaktifkan"),
              )
            }
          >
            {off ? "Aktifkan" : "Nonaktifkan"}
          </button>,
        ];
      });
    } else if (title === "Produk" || (tab === 2 && admin)) {
      headers = [
        "Produk",
        admin ? "Seller" : "Harga",
        "Stok",
        "Status",
        "Aksi",
      ];
      rows = items
        .filter((x) => tab !== 2 || x.status === "Pending")
        .map((x) => [
          <div
            data-search={[
              x.name,
              ...productOptions(x).map((item) => item.v),
            ].join(" ")}
          >
            <details>
              <summary>
                <>
                  <Art p={x} />
                  <span>
                    {x.name}
                    <small>
                      {productOptions(x).length > 1
                        ? productOptions(x).length + " variasi"
                        : x.v}
                    </small>
                  </span>
                  <ChevronDown />
                </>
              </summary>
              {productOptions(x).map((item) => (
                <div className="row variant-detail" key={item.v}>
                  {item.v}
                  <b>{money(item.price)}</b>
                </div>
              ))}
              {productOptions(x).map(item=><React.Fragment key={item.v}>
                {(item.desc || item.warranty || item.stock != null || item.duration) &&
                  <p>{item.v} · {item.duration} · Stok {item.stock ?? x.stock} · {warrantyText(item.warranty || x.warranty)}<br/>{item.desc}</p>}
              </React.Fragment>)}
              {x.eta && <p>Pengiriman · {x.eta}</p>}
              <p>{x.desc}</p>
              {warrantyText(x.warranty)}
              {x.terms && <p>{x.terms}</p>}
            </details>
            {x.moderationReason && (
              <div className="decision-note">
                <b>
                  {x.status === "Revisi"
                    ? "Catatan revisi"
                    : "Alasan penolakan"}
                </b>
                <div>{x.moderationReason}</div>
              </div>
            )}
          </div>,
          admin
            ? username(x.s)
            : money(minimumPrice(x)),
          x.stock,
          x.status,
          admin ? (
            <select
              aria-label={"Moderasi " + x.name}
              disabled={busy}
              value=""
              onChange={(e) => {
                const status = e.target.value;
                if (status === "Rejected" || status === "Revisi") {
                  const action =
                    status === "Revisi" ? "Minta revisi" : "Tolak produk";
                  setDecision({
                    kind: "product",
                    id: x.id,
                    previous: x.status,
                    status,
                    title: action + "?",
                    action,
                    detail: x.name,
                    recipient: "seller " + x.s,
                  });
                } else if (
                  confirm("Ubah status " + x.name + " menjadi " + statusLabel(status) + "?")
                )
                  moderate(x, status);
              }}
            >
              <option value="" disabled>
                Moderasi
              </option>
              {["Pending", "Approved", "Revisi", "Rejected"].map((a) => (
                <option key={a} value={a} disabled={a === x.status}>
                  {statusLabel(a)}
                </option>
              ))}
            </select>
          ) : (
            <button
              onClick={() => {
                location.hash = "edit/" + x.id;
              }}
            >
              <Pencil /> Edit
            </button>
          ),
        ]);
    } else if (title === "Audit log") {
      headers = ["Waktu", "Aktivitas"];
      rows = d.logs.map((l) => [time(l.t), l.action]);
    } else if (title === "Pengaturan biaya")
      form = <FeeEditor data={d} save={save} busy={busy} />;
    else if (title === "Antrean withdraw") {
      headers = ["Seller", "Rekening tujuan", "Transfer bersih", "Status", "Aksi"];
      rows = [...d.withdraw]
        .sort(
          (a, b) =>
            Number(b.status === "Menunggu") - Number(a.status === "Menunggu"),
        )
        .map((w) => [
          <div data-search={w.s + " " + time(w.t)}>
            <b>{username(w.s)}</b>
            <small>{time(w.t)}</small>
          </div>,
          <div
            data-search={[
              w.bank,
              w.destination?.number,
              w.destination?.holder,
            ].join(" ")}
          >
            <Destination w={w} />
          </div>,
          <div data-search={[w.amount, transferAmount(w), money(w.amount), money(transferAmount(w))].join(" ")}>
            <strong>{money(transferAmount(w))}</strong>
            {w.fee > 0 && <small>Pengajuan {money(w.amount)} · Biaya {money(w.fee)}</small>}
          </div>,
          w.status || "Selesai",
          w.status === "Menunggu" ? (
            <div className="ops-decide">
              <Transfer w={w} busy={busy} save={save} money={money} />
              <button
                className="ops-danger"
                disabled={busy}
                onClick={() =>
                  setDecision({
                    kind: "withdraw",
                    id: w.id,
                    title: "Tolak withdraw?",
                    action: "Tolak withdraw",
                    detail:
                      "Saldo " +
                      money(w.amount) +
                      " akan dikembalikan ke " +
                      w.s +
                      ".",
                    recipient: "seller " + w.s,
                  })
                }
              >
                Tolak
              </button>
            </div>
          ) : w.reason ? (
            <div className="decision-note">
              <b>Alasan penolakan</b>
              <div>{w.reason}</div>
            </div>
          ) : w.reviewedAt ? (
            time(w.reviewedAt)
          ) : (
            "—"
          ),
        ]);
    } else if (!admin && title === "Saldo") {
      form = <SellerBalance data={d} seller={seller} sales={sales} held={held} withdrawable={withdrawable} />;
    } else if (title === "Withdraw") {
      headers = ["Waktu", "Rekening", "Jumlah", "Status"];
      rows = d.withdraw
        .filter((x) => x.s === seller)
        .map((x) => [
          <div data-search={time(x.t)}>
            {time(x.t)}
            {x.reason && (
              <div className="decision-note">
                <b>Alasan penolakan</b>
                <div>{x.reason}</div>
              </div>
            )}
          </div>,
          x.last4 ? x.bank + " •••• " + x.last4 : "—",
          <div data-search={x.amount + " " + transferAmount(x)}>
            {money(x.amount)}
            {x.fee > 0 && <small>{x.status === "Ditolak" ? "Saldo dikembalikan penuh" :
              "Biaya " + money(x.fee) + " · Bersih " + money(transferAmount(x))}</small>}
          </div>,
          x.status || "Selesai",
        ]);
      form = (
        <>
        <Payout
          key={seller}
          seller={seller}
          account={d.payouts?.[seller]}
          held={held}
          withdrawable={withdrawable}
          rules={d.withdrawalRules}
          simulation={d.simulation}
          save={save}
          busy={busy}
        />
        {!!d.adjustments?.length && (
          <details className="seller-adjustments">
            <summary>Riwayat koreksi saldo oleh admin</summary>
            {d.adjustments.map((entry, i) => (
              <div className="row" key={i}>
                {time(entry.t)}
                <b>{entry.amount > 0 ? "+" : "−"}{money(Math.abs(entry.amount))}</b>
              </div>
            ))}
          </details>
        )}
        </>
      );
    } else if (title === "Profil Toko")
      form = (
        <>
          <ShopEditor name={seller} save={save} busy={busy} upload={upload} />
          <InfoEditor
            key={seller}
            info={d.shopInfo?.[seller]}
            save={save}
            busy={busy}
          />
        </>
      );
    else if (title === "Tambah produk")
      form = (
        <Editor
          seller={seller}
          save={save}
          d={d}
          finish={() => switchTab(0)}
          notify={notify}
        />
      );
    else if (!admin && title === "Pesanan") {
      form = (
        <SellerOrders
          products={products}
          rooms={rooms.filter((r) => r.s === seller)}
          save={save}
          busy={busy}
          upload={upload}
        />
      );
    } else if (!admin) {
      form = (
        <Inbox
          key={route + seller}
          account={seller}
          selling
          group={requestedRole}
          rooms={rooms.filter((r) => r.s === seller)}
        />
      );
    } else if (title === "Langsung Bayar" || title === "Rekber") {
      const escrow = title === "Rekber";
      headers = [
        "Pesanan",
        "Pembeli",
        "Penerima",
        escrow ? "Nilai Rekber" : "Total",
        "Status",
        "Aksi",
      ];
      rows = rooms
        .filter((r) => r.price > 0 && !!r.esc === escrow)
        .sort(
          (a, b) =>
            Number(releasable(b)) - Number(releasable(a)) || b.id - a.id,
        )
        .map((r) => [
          <div
            data-search={[r.id, r.name, r.v].join(" ")}
            data-payment={r.esc ? "Rekber" : "Langsung Bayar"}
          >
            <b>
              {r.name} · {r.v}
            </b>
            <small>
              #{r.id} · {time(r.id)}
            </small>
            <small>
              {r.esc ? "Rekber" : "Langsung Bayar"} · {r.method || "QRIS"}
            </small>
          </div>,
          username(r.buyer || defaultBuyer),
          username(r.s),
          money(escrow ? r.price : r.total),
          orderStatus(r),
          <div className="ops-decide">
            <a href={"#room/" + r.id + "/admin"}>Buka chat</a>
            {releasable(r) && (
              <ReleaseFunds r={r} busy={busy} save={save} money={money} />
            )}
          </div>,
        ]);
    } else {
      headers = ["Pesanan", "Pembeli", "Penerima", "Total", "Status", "Chat"];
      rows = rooms
        .filter(
          (r) =>
            r.price > 0 &&
            (title !== "Dispute" || (r.esc && activeReport(r))) &&
            (title !== "Komplain" || (!r.esc && activeReport(r))),
        )
        .sort(
          (a, b) =>
            (b.messages.at(-1)?.t ?? b.id) - (a.messages.at(-1)?.t ?? a.id),
        )
        .map((r) => [
          <div
            data-search={r.name + " " + r.id}
            data-payment={r.esc ? "Rekber" : "Langsung Bayar"}
          >
            <b>{r.name}</b>
            <small>
              {r.esc ? "Rekber" : "Langsung Bayar"} · {r.method || "QRIS"}
            </small>
            <small>
              {r.messages.length ? "Pesan terakhir" : "Dibuat"} ·{" "}
              {time(r.messages.at(-1)?.t ?? r.id)}
            </small>
          </div>,
          username(r.buyer || defaultBuyer),
          username(r.s),
          money(r.total),
          activeReport(r) ? (r.esc ? "Dispute" : "Komplain") : r.status,
          <a href={"#room/" + r.id + "/" + path}>Buka chat</a>,
        ]);
    }
    const idx = headers.indexOf("Status"),
      filtered = rows.filter(
        (r) =>
          (!filter || r[idx] === filter) &&
          r
            .map((y) => y?.props?.["data-search"] ?? y)
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      );
    if (admin)
      return (
        <AdminLayout d={d} tab={tab} msg={msg} save={save} busy={busy}>
          {decisionDialog}
          {form || (
            <AdminTable
              key={tab === 0 ? "sellers" + sellers.length : tab}
              headers={headers}
              rows={rows}
              data={d}
              tab={tab}
            />
          )}
        </AdminLayout>
      );
    const pending = rooms.filter(r => r.s === seller && awaitingSeller(r)).length;
    const sellerIcons = [Package, PackagePlus, MessageCircle, Landmark, ShoppingBag, Store, Wallet];
    const sellerNav = (
      <>
        {[0, 1, 4, 2, 6, 3, 5].map(i => {
          const Icon = sellerIcons[i];
          return (
            <a key={i} href={"#" + sellerRoutes[i]} aria-current={tab === i ? "page" : undefined}
              onClick={() => sellerDrawer.current?.close()}>
              <Icon /> {sellerLabels[i]}
              {i === 4 && pending > 0 && <span className="nav-count">{pending}</span>}
            </a>
          );
        })}
        <a href={"#store/" + sellers.indexOf(seller)} onClick={() => sellerDrawer.current?.close()}>
          <ArrowUpRight /> Lihat toko
        </a>
      </>
    );
    content = (
      <div className="seller-shell">
        <nav className="seller-side seller-links" aria-label="Navigasi toko">{sellerNav}</nav>
        <div className="seller-main">
        <div className="seller-toolbar">
          <button aria-label="Menu seller" aria-haspopup="dialog" aria-controls="seller-navigation"
            onClick={() => sellerDrawer.current.showModal()}>
            <Menu /> Menu toko
            {pending > 0 && <span className="nav-count">{pending}</span>}
          </button>
          {back}
        </div>
        <dialog id="seller-navigation" ref={sellerDrawer} aria-label="Menu seller"
          onClick={event => { if (event.target === event.currentTarget) sellerDrawer.current.close(); }}>
          <div className="seller-links">
            <div className="seller-links-title">
              <Avatar name={seller} />
              <div><span>Toko saya</span><b>{username(seller)}</b></div>
              <button aria-label="Tutup menu" onClick={() => sellerDrawer.current.close()}><X /></button>
            </div>
            {sellerNav}
          </div>
        </dialog>
        {[0, 3].includes(tab) && <div className="banner seller-overview" data-expanded={showOverview}>
          <div>
            <span>
              <Wallet /> Saldo toko
            </span>
            <b>{money(balance)}</b>
            <button
              type="button"
              className="toggle-overview"
              aria-label="Rincian saldo toko"
              aria-expanded={showOverview}
              onClick={() => toggleOverview((v) => !v)}
            >
              <ChevronDown />
            </button>
          </div>
          <div>
            <span>Bisa ditarik</span>
            <b>{money(withdrawable)}</b>
          </div>
          <div>
            <span>Ditahan</span>
            <b>{money(held)}</b>
          </div>
          <div>
            <span>Pesanan selesai</span>
            <b>{sales.filter((r) => r.status === "Selesai").length}</b>
          </div>
          <div>
            <span>Produk aktif</span>
            <b>{available.filter((x) => x.s === seller).length}</b>
          </div>
        </div>}
        {!paused && inactivity >= 23*3600000 && inactivity < 86400000 &&
          <p role="status">Toko akan tutup otomatis pukul {time(d.sellerActivity[seller]+86400000)}. Lanjutkan aktivitas untuk tetap buka.</p>}
        {(tab === 0 || tab === 5 || closed(seller)) && <div className="shop-access">
          <div>
            <b data-open={!closed(seller)} role="status">
              {d.shopStatus?.[seller] === "inactive" ? "Toko tutup otomatis" : paused ? "Toko ditutup manual" : !closed(seller) ? "Toko buka" :
                d.shopStatus?.[seller] === "schedule" ? "Di luar jam operasional" : "Toko tutup otomatis"}
            </b>
            <p>{d.shopStatus?.[seller] === "inactive" ? "Buka kembali toko atau lanjutkan aktivitas di dashboard." : paused ? "Toko tetap tutup sampai kamu membukanya kembali." :
              "Tutup otomatis setelah 24 jam tanpa aktivitas."}</p>
          </div>
          <button disabled={busy} className={paused ? "active" : ""}
            onClick={() => save({ shopPause: { paused: !paused } },
              paused ? "Toko aktif sesuai jam operasional." : "Toko ditutup. Pesanan lama tetap bisa diproses.")}>
            <Store /> {paused ? "Buka toko" : closed(seller) ? "Tutup manual" : "Tutup toko"}
          </button>
        </div>}
        <div className="dash seller-dash">
          <div className="panel">
            <h1 className="page-title">{tab === 0 ? "Produk saya" : title}</h1>
            {tab === 3 && (
              <div className="payout-explain">
                <Clock />
                <p>
                  Langsung Bayar cair saat pembeli konfirmasi atau 72 jam
                  setelah pengiriman. Rekber cair setelah admin merilis dana.
                </p>
              </div>
            )}
            {form}
            {headers.length > 0 && (
              <>
                {!admin && tab === 3 && <h3>Riwayat penarikan</h3>}
                <div className="flex table-tools" hidden={!rows.length}>
                  {!admin && <Search />}
                  <input
                    type="search"
                    placeholder={
                      admin
                        ? "Cari data"
                        : tab === 0
                          ? "Cari produk"
                          : tab === 2
                            ? "Cari produk atau pembeli"
                            : "Cari penarikan"
                    }
                    value={query}
                    onChange={(e) => {
                      U(e.target.value);
                      P(0);
                    }}
                  />
                  {idx >= 0 && (
                    <select
                      aria-label="Filter status"
                      value={filter}
                      onChange={(e) => {
                        H(e.target.value);
                        P(0);
                      }}
                    >
                      <option value="">Semua status</option>
                      {[...new Set(rows.map((r) => r[idx]))].map((s) => (
                        <option key={s} value={s}>{statusLabel(s)}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div style={{ overflow: "auto" }} hidden={!rows.length}>
                  <table className={"table-" + tab}>
                    <thead>
                      <tr>
                        {headers.map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(page * 6, page * 6 + 6).map((r, i) => (
                        <tr key={i}>
                          {r.map((x, j) => (
                            <td key={j} data-label={headers[j]}>
                              {!admin && j === idx ? (
                                <span className="seller-status" data-status={x}>
                                  {statusLabel(x)}
                                </span>
                              ) : (
                                x
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!filtered.length && (
                  <div className="table-empty">
                    {admin ? (
                      "Belum ada data yang sesuai."
                    ) : query || filter ? (
                      "Tidak ada hasil. Coba kata kunci atau status lain."
                    ) : tab === 2 ? (
                      "Belum ada pesanan atau chat masuk."
                    ) : tab === 3 ? (
                      "Belum ada penarikan saldo."
                    ) : (
                      <>
                        <Package />
                        <b>Belum ada produk</b>
                        <a href="#seller/new">
                          Buat produk pertama <ArrowRight />
                        </a>
                      </>
                    )}
                  </div>
                )}
                {(admin || filtered.length > 6) && (
                  <div className="flex">
                    <button
                      aria-label="Sebelumnya"
                      disabled={!page}
                      onClick={() => P(page - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    {page + 1}
                    <button
                      aria-label="Berikutnya"
                      disabled={filtered.length <= (page + 1) * 6}
                      onClick={() => P(page + 1)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        </div>
      </div>
    );
  } else if (path === "edit" && p && p.s === me)
    content = (
      <>
        {back}
        <div className="panel narrow">
          <h1 className="page-title">Edit produk</h1>
          <Editor
            key={p.id}
            seller={p.s}
            save={save}
            d={d}
            p={p}
            finish={() => go("seller")}
            notify={notify}
          />
        </div>
      </>
    );
  if (content)
    content = (
      <Shops.Provider value={{ names: sellers, photos: d.shopPhotos || {} }}>
        {content}
      </Shops.Provider>
    );
  if (path === "room" && role === "admin" && room)
    return (
      <AdminLayout
        d={d}
        tab={adminPages.findIndex(
          (x) =>
            x.key ===
            (activeReport(room)
              ? room.esc
                ? "dispute"
                : "complaints"
              : room.esc
                ? "escrow"
                : "orders"),
        )}
        msg={msg}
        chat
      >
        {decisionDialog}
        {content || <a href="#admin/rooms">Kembali ke daftar chat order</a>}
      </AdminLayout>
    );
  const brand = <Brand home={home} />;
  const isHome = !path || path === "home";
  function home() {
    window.scrollTo(0, 0);
    setCatalogFilters(initialFilters);
    S("Rekomendasi");
    Q("");
    C(0);
    chooseGame("");
  }
  return (
    <>
      <header className="market-header" data-home={isHome}>
        <nav aria-label="Navigasi utama">
          {brand}
          {isHome && <label className="search">
            <Search />
            <input
              type="search"
              aria-label="Cari produk, variasi, atau toko"
              placeholder="Cari produk, variasi, atau toko"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
          </label>}
          <div className="tools">
            {kind === "buyer" && (
              <a aria-label="Saldo" href="#wallet" className="wallet-link">
                <Wallet />
                <span>{money(wallet)}</span>
              </a>
            )}
            {kind && <a aria-label="Favorit" onClick={home} href="#favorites">
              <Heart />
            </a>}
            <a aria-label="Pesan" href={kind === "seller" ? "#seller/orders" : "#chat"}>
              <MessageCircle />
            </a>
            <a aria-label="Pesanan" href={kind === "seller" ? "#seller/incoming" : "#orders"}>
              <ShoppingBag />
            </a>
            {!kind ? (
              <a href="#login" className="sign-in">Masuk</a>
            ) : (
              <button aria-label="Menu akun" aria-expanded={menu} onClick={() => M(!menu)}>
                <b>{me[0]}</b>
                {d.unreadDiscussion && <span className="discussion-dot" title="Pesan baru di Diskusi Publik" />}
                <ChevronDown />
              </button>
            )}
          </div>
          {kind && menu && (
            <div className="menu" onClick={() => M(false)}>
              <b className="menu-name">{username(me)}{kind !== "buyer" && <span>{kind}</span>}</b>
              {kind === "buyer" && (
                <>
                  {canResume && (
                    <button className="discussion-link" onClick={() => setOpenPayment(d.payment.ref)}>
                      <QrCode /> {d.payment.status === "review" ? "Periksa QRIS" : "QRIS aktif"}
                    </button>
                  )}
                  <a href="#wallet" className="discussion-link">
                    <Wallet /> Topup Saldo
                  </a>
                  <a href="#rekber" className="discussion-link">
                    <ShieldCheck /> Rekber
                  </a>
                </>
              )}
              {kind === "seller" && <a href="#seller"><Store /> Dashboard Seller</a>}
              {kind === "admin" && <a href="#admin"><LayoutGrid /> Dashboard Admin</a>}
              <a href="#discussion" className="discussion-link">
                <Users /> Diskusi Publik
                {d.unreadDiscussion && <span className="discussion-new">Baru</span>}
              </a>
              <a href="#account" className="discussion-link"><Settings /> Pengaturan akun</a>
              <a href="#support" className="discussion-link"><Headphones /> Tiket bantuan</a>
              <button className="sign-out" onClick={logout}><LogOut /> Keluar</button>
            </div>
          )}
        </nav>
      </header>
      <main className="market-main" data-page={path || "home"} onClick={() => M(false)}>
        {d.payment && (openPayment === d.payment.ref || (canResume && ["orders", "wallet", "rekber", "checkout"].includes(path))) && (
          <PaymentStatus key={d.payment.ref} payment={d.payment}
            open={openPayment === d.payment.ref}
            onOpen={() => setOpenPayment(d.payment.ref)}
            onUpdate={result => {
              D(old => old?.user?.name === result.user?.name && old.version <= result.version ? result : old);
              if (result.payment?.status === "cancel") notify("Pembayaran dibatalkan.");
            }}
            onDismiss={() => setOpenPayment(null)} />
        )}
        {content || (
          <div className="panel narrow blank-state">
            <BrandIcon />
            <h1 className="page-title">{["product", "checkout"].includes(path) ? "Produk tidak tersedia" : "Halaman tidak ditemukan"}</h1>
            <a className="button-link" href="#home">Kembali ke katalog</a>
          </div>
        )}
      </main>
      {(!kind || kind === "buyer") &&
        ["", "home", "product", "store", "favorites", "orders", "wallet", "rekber"].includes(path) && (
          <footer className="market-footer">
            <div className="foot-links">
              <div>
                {brand}
                <p>Marketplace produk digital dan jasa dengan pilihan pembayaran langsung atau rekening bersama.</p>
              </div>
              <div>
                <strong>Jelajahi</strong>
                <a href="#home" onClick={home}>Semua produk</a>
                <a href="#favorites">Favorit saya</a>
                <a href="#discussion">Diskusi publik</a>
              </div>
              <div>
                <strong>Transaksi</strong>
                <a href="#orders">Pesanan saya</a>
                <a href="#rekber">Rekber</a>
                <a href="#wallet">Top up saldo</a>
              </div>
              <div>
                <strong>Bantuan</strong>
                <a href="#support">Tiket bantuan</a>
                <a href="#chat">Pesan</a>
                <a href="#chat/order">Chat pesanan</a>
              </div>
            </div>
            <div className="foot-base">
              <span>&copy; {new Date().getFullYear()} GoDigiBuy</span>
              <a href="#terms">Ketentuan layanan</a>
              <a href="#privacy">Privasi</a>
              <button onClick={() => { document.querySelector("header .logo")?.focus(); window.scrollTo(0, 0); }}>Kembali ke atas <ArrowUp size={16}/></button>
            </div>
          </footer>
        )}
      {(!kind || kind==="buyer") && ["","home","orders","rekber","chat","account","favorites","store","wallet"].includes(path) && id!=="buat" && <MobileNav path={path} home={home} unread={d.unreadDiscussion}/>}
      {msg && <output>{msg}</output>}
    </>
  );
}
function WarrantyControl({ value, change, variant }) {
  const inherited = variant && value.warrantyEnabled === undefined && !value.warranty;
  const label = variant ? "Garansi variasi " + variant : "Garansi produk";
  if (value.warranty && value.warrantyEnabled === undefined)
    return <div className="warranty-control full-field">
      <p>Ketentuan lama · {value.warranty}</p>
      <button type="button" onClick={() => change(warrantyFields(false))}>Ganti pengaturan garansi</button>
    </div>;
  const enabled = !!value.warrantyEnabled;
  return <div className="warranty-control full-field">
    {variant && <button type="button" className="variant-switch" role="switch"
      aria-checked={!inherited} onClick={() => change(inherited ? warrantyFields(false) : {})}>
      <span aria-hidden="true"/> Garansi khusus variasi {variant}
    </button>}
    {!inherited && <>
      <button type="button" className="variant-switch" role="switch" aria-label={label}
        aria-checked={enabled} onClick={() => change({warrantyEnabled:!enabled, warrantyDays:null})}>
        <span aria-hidden="true"/> {enabled ? "Dengan garansi" : "Tanpa garansi"}
      </button>
      {enabled && <label>Durasi garansi (hari)
        <input name={variant ? "variantWarranty" + variant : "warrantyDays"} type="number"
          required min="1" step="1" max={Number.MAX_SAFE_INTEGER} inputMode="numeric"
          placeholder="Contoh 7" value={value.warrantyDays ?? ""}
          onInvalid={e => {
            const details = e.target.closest("details");
            if (details) details.open = true;
            e.target.setCustomValidity("Isi durasi garansi dengan bilangan bulat positif.");
          }}
          onChange={e => {
            e.target.setCustomValidity("");
            change({warrantyEnabled:true, warrantyDays:e.target.value});
          }} />
      </label>}
    </>}
  </div>;
}

function savedWarranty(value) {
  return value.warrantyEnabled === undefined ? value :
    warrantyFields(value.warrantyEnabled, Number(value.warrantyDays));
}

function Editor({ p = {}, seller, d, save, finish, notify }) {
  const [warranty, setWarranty] = useState(() => readWarranty(p) || warrantyFields(false));
  const [photo, selectPhoto] = useState(null);
  const [removed, removePhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [dragging, setDragging] = useState(false);
  const photoInput = React.useRef(null);
  const existing = removed ? "" : p.photo;
  function choosePhoto(file) {
    if (!file) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || !file.size || file.size > maxUploadBytes) {
      setPhotoError("Pilih satu foto JPG, PNG atau WebP hingga 5 MB.");
      return;
    }
    setPhotoError("");
    selectPhoto(file);
  }
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!photo) { setPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  const [expectedStock, syncStock] = useState(p.stock);
  const [expectedRevision] = useState(p.revision ?? 0);
  const stockField = React.useRef(null);
  const inventory = productOptions(p).map(o=>o.stock ?? null);
  const [expectedInventory, syncInventory] = useState(inventory);
  const stockChanged = p.stock !== expectedStock || JSON.stringify(inventory)!==JSON.stringify(expectedInventory);
  const edited = (p.revision ?? 0) !== expectedRevision;
  const [c, C] = useState(categoryId(p)),
    [busy, B] = useState(false);
  const [options, setOptions] = useState(() => productOptions(p).map(option => {
    const {warranty, warrantyEnabled, warrantyDays, ...fields} = option;
    return {...fields, guarantee:readWarranty(option, true) || {}};
  }));
  const [multiple, setMultiple] = useState(options.length > 1);
  const [variantError, setVariantError] = useState("");
  function addVariant() {
    setOptions((prev) => [...prev, { v: "", price: "", guarantee:{} }]);
    setVariantError("");
  }
  // Harga ditampilkan dengan titik ribuan (10.000); server menerima angka biasa.
  const rupiahInput = (value) => {
    const digits = String(value ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  };
  function updateVariant(index, field, value) {
    setOptions((prev) =>
      prev.map((o, i) => (i === index ? { ...o, [field]: value } : o)),
    );
    setVariantError("");
  }
  function variantRow(option, i) {
    return (
      <React.Fragment key={i}><div className="variant-row">
        <label>
          {!multiple ? "Nama paket (opsional)" : i === 0
            ? c === 6
              ? "Paket jasa"
              : c === 7 ? "Variasi produk game" : "Variasi produk digital"
            : "Variasi " + (i + 1)}
          <input
            required={multiple}
            name={i === 0 ? "v" : undefined}
            maxLength={150}
            placeholder={["Reguler", "Pro", "Max"][i] || "Nama variasi"}
            value={option.v}
            onChange={(e) => updateVariant(i, "v", e.target.value)}
          />
        </label>
        {i > 0 && <label>
          Harga (Rp)
          <input
            required
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={["10.000", "100.000", "200.000"][i] || "Harga"}
            value={rupiahInput(option.price)}
            onChange={(e) => updateVariant(i, "price", rupiahInput(e.target.value))}
          />
        </label>}
        {i > 0 && (
          <button
            type="button"
            aria-label={"Hapus variasi " + (i + 1)}
            onClick={() => {
              setOptions(options.filter((_, j) => j !== i));
              if (options.length === 2) setMultiple(false);
              setVariantError("");
            }}
          >
            <Trash2 />
          </button>
        )}
      </div>
      <details className="option-fields">
        <summary>Detail variasi {i+1} <ChevronDown aria-hidden="true" /></summary>
        <div>
          {[["duration","Durasi",100],["desc","Deskripsi khusus",2000],["stock","Stok variasi",12]].map(([key,label,length])=>
            <label key={key}>{label}
              <input value={option[key]??""} type={key==="stock"?"number":"text"} maxLength={length} min={0} max={maxAmount}
                placeholder={key==="stock"?"Ikuti stok bersama":"Opsional"}
                onChange={e=>updateVariant(i,key,e.target.value)}/>
            </label>)}
          <WarrantyControl variant={i+1} value={option.guarantee}
            change={value => updateVariant(i, "guarantee", value)} />
        </div>
      </details></React.Fragment>
    );
  }
  const perVariant = (multiple?options:options.slice(0,1)).some(o=>o.stock!=null && o.stock!=="");
  return (
    <form
      className="product-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        if (edited || stockChanged || busy) return;
        let f = e.target,
          a = Object.fromEntries(new FormData(f));
        if (photoError || (!photo && !existing && (!p.id || removed))) {
          setPhotoError(photoError || "Pilih foto produk sebelum mengajukan.");
          photoInput.current.focus();
          return;
        }
        const activeOptions = multiple ? options : options.slice(0, 1);
        const coverage = savedWarranty(warranty);
        if (!coverage || activeOptions.some(o => !savedWarranty(o.guarantee))) {
          setVariantError("Durasi garansi harus berupa bilangan bulat positif.");
          return;
        }
        const variants = activeOptions.map(({guarantee,...o}) => ({
          ...o, ...savedWarranty(guarantee), v:o.v.trim() || "Reguler", price:Number(String(o.price).replaceAll(".", "")),
          stock:o.stock==null || o.stock==="" ? undefined : Number(o.stock)
        }));
        const error = validateOptions(variants);
        if (error) {
          setVariantError(error);
          return;
        }
        B(true);
        try {
          let x = {
            ...p,
            ...a,
            ...coverage,
            c,
            variants,
            price: +a.price,
            stock: perVariant ? variants.reduce((s,o)=>s+o.stock,0) : +a.stock,
            expectedStock,
            expectedInventory,
            expectedRevision,
            photo: photo ? await upload(photo) : existing,
            id: p.id || now(),
            s: seller,
            status: "Pending",
            moderationReason: "",
          };
          if (await save({ product: x }, "Produk dikirim untuk moderasi"))
            finish();
        } catch {
          notify("Periksa foto, maksimal 5 MB");
        } finally {
          B(false);
        }
      }}
    >
      <fieldset className="editor-section">
        <legend>Informasi Produk</legend>
        <label>
        Kategori
        <select value={c} onChange={(e) => C(+e.target.value)}>
          {categories.map(({ id, name }) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nama produk
        <input
          name="name"
          required
          maxLength={160}
          pattern=".*\S.*"
          defaultValue={p.name}
        />
      </label>
      {c===7 && <label>Subkategori game<select name="game" required defaultValue={gameType(p)}>
        {games.map(g=><option key={g}>{g}</option>)}</select></label>}
      <label>Estimasi pengiriman<input name="eta" defaultValue={p.eta} placeholder="Contoh 15–30 menit" maxLength={100}/></label>
        <label className="full-field">Deskripsi
          <textarea name="desc" defaultValue={p.desc} rows={4} maxLength={8000} required
            placeholder="Jelaskan isi produk, cara penggunaan, dan batasannya"
            onChange={e => e.target.setCustomValidity(e.target.value.trim() ? "" : "Isi deskripsi produk.")} />
        </label>
        <label className="full-field">Ketentuan produk (opsional)
          <textarea name="terms" maxLength={4000} rows={2} defaultValue={p.terms} />
        </label>
      </fieldset>
      <fieldset className="editor-section">
        <legend>Harga &amp; Stok</legend>
        <label>{multiple ? "Harga variasi pertama (Rp)" : "Harga (Rp)"}
          <input required name="price" type="text" inputMode="numeric" autoComplete="off"
            placeholder="10.000" value={rupiahInput(options[0].price)} onChange={e => updateVariant(0, "price", rupiahInput(e.target.value))} />
        </label>
        <label>{perVariant ? "Stok dihitung per variasi" : multiple ? "Stok bersama semua variasi" : "Stok"}
          <input required min="0" type={perVariant ? "hidden" : "number"} name="stock" inputMode="numeric" ref={stockField}
            disabled={perVariant} max={maxAmount} defaultValue={p.stock} placeholder="0" />
          {perVariant && <output className="stock-total">{(multiple ? options : options.slice(0,1)).reduce((n,o) => n + Number(o.stock || 0),0)}</output>}
        </label>
      </fieldset>
      <fieldset className="editor-section variant-editor">
        <legend>Variasi Produk</legend>
        {variantRow(options[0], 0)}
        <button
          className="variant-switch"
          type="button"
          role="switch"
          aria-checked={multiple}
          onClick={() => {
            if (!multiple && options.length === 1) addVariant();
            setMultiple(!multiple);
            setVariantError("");
          }}
        >
          <span aria-hidden="true" /> Harga berbeda per variasi
        </button>
        {multiple && options.slice(1).map((o, i) => variantRow(o, i + 1))}
        <button type="button" className="add-variant" onClick={() => {
          if (multiple || options.length === 1) addVariant();
          setMultiple(true);
        }}>
          <Plus /> Tambah variasi
        </button>
        {variantError && <div role="alert">{variantError}</div>}
      </fieldset>
      <fieldset className="editor-section">
        <legend>Garansi</legend>
        <WarrantyControl value={warranty} change={setWarranty}/>
        {warranty.warrantyEnabled && <small className="full-field warranty-note">Masa garansi dimulai saat penerimaan dikonfirmasi atau pesanan selesai otomatis.</small>}
      </fieldset>
      <fieldset className="editor-section">
        <legend>Media Produk</legend>
        <div className={"full-field media-field" + (dragging ? " dragging" : "")}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
          onDrop={e => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length !== 1) return setPhotoError("Pilih satu foto saja.");
            choosePhoto(e.dataTransfer.files[0]);
          }}>
          {(preview || existing) && <img src={preview || existing} alt="Pratinjau foto produk" />}
          <span>
            <strong>{photo?.name || (existing ? "Foto produk" : <>Unggah foto produk<span className="drop-hint"> atau tarik ke sini</span></>)}</strong>
            <small>JPG, PNG atau WebP hingga 5 MB</small>
            <span className="photo-actions">
              <label className="editor-file">
                <input ref={photoInput} aria-label="Foto produk" type="file" accept="image/jpeg,image/png,image/webp" name="photo"
                  onChange={e => { choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
                {photo || existing ? "Ganti foto" : "Pilih foto"}
              </label>
              {(photo || existing) && <button type="button" onClick={() => {
                selectPhoto(null); removePhoto(true); setPhotoError("");
              }}><Trash2 size={15}/> Hapus foto</button>}
            </span>
            {photoError && <small role="alert">{photoError}</small>}
          </span>
        </div>
      </fieldset>
      {edited ? (
        <div className="full-field" role="alert">
          Produk sudah diedit di tempat lain. Salin perubahanmu sebelum memuat ulang.
          <button type="button" onClick={() => location.reload()}>Muat ulang produk</button>
        </div>
      ) : stockChanged && (
        <div className="full-field" role="alert">
          Stok berubah {expectedStock!==p.stock ? "dari "+expectedStock+" menjadi "+p.stock : "pada variasi produk"}. Periksa jumlahnya sebelum menyimpan.
          <button type="button" onClick={() => {
            stockField.current.value = String(p.stock);
            syncStock(p.stock);
            syncInventory(inventory);
            if(p.variants?.some(o=>o.stock!=null)) setOptions(current=>current.map((o,i)=>({...o,stock:p.variants[i]?.stock??""})));
            stockField.current.focus();
          }}>Gunakan stok terbaru</button>
        </div>
      )}
      <button disabled={busy || stockChanged || edited} className="active">
        Ajukan Produk
      </button>
    </form>
  );
}
window.addEventListener("hashchange", () =>
  history.replaceState({ market: true }, ""),
);
createRoot(document.getElementById("root")).render(<App />);
