import { RatingStar } from "./RatingStar.jsx";
import React, { useRef, useState } from "react";
import {
  ShoppingBag,
  ShieldCheck,
  ShieldOff,
  Package,
  Expand,
  X,
  MessageCircle,
  ChevronRight,
  Search,
  ArrowRight,
  ChevronDown,
  Check,
} from "lucide-react";
import { Identity } from "./Shops.jsx";
import { activeReport, orderStatus } from "./orders.js";
import { username } from "./accounts.js";

const imageSizes = new Map();
export function rememberProductSize(image) {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) return;
  const key = image.getAttribute("src");
  if (imageSizes.size >= 200) imageSizes.delete(imageSizes.keys().next().value);
  const size = { width, height };
  imageSizes.set(key, size);
  return size;
}

export function ProductImage({ p, children }) {
  const src = p.photo || (p.art === "dota" ? "/dota.jpg" : null);
  return src ? <ProductPhoto key={src} src={src} name={p.name} /> :
    <div className="product-media">{children}</div>;
}

function ProductPhoto({ src, name }) {
  const modal = useRef(null);
  const [size, setSize] = useState(() => imageSizes.get(src));
  const [failed, setFailed] = useState(false);
  if (failed) return <div className="product-media photo-unavailable">Foto produk tidak tersedia.</div>;
  return (
    <div className="product-media product-photo" aria-busy={!size}
      style={size ? { "--photo-ratio": size.width / size.height } : undefined}>
      <button
        className="image-expand"
        aria-label="Perbesar foto produk"
        onClick={() => modal.current.showModal()}
      >
        <img src={src} alt={name} width={size?.width} height={size?.height}
          fetchPriority="high" decoding="async"
          onLoad={event => setSize(rememberProductSize(event.currentTarget))}
          onError={() => setFailed(true)} />
        <span>
          <Expand />
        </span>
      </button>
      <dialog ref={modal} className="photo-dialog" aria-label={name}>
        <button onClick={() => modal.current.close()} aria-label="Tutup foto">
          <X />
        </button>
        <img src={src} alt={name} />
      </dialog>
    </div>
  );
}

export function ProductFacts({ sales, warranty, stock, onReviews }) {
  const ratings = sales.filter((x) => x.rating);
  const score = ratings.length
    ? (
        ratings.reduce((total, x) => total + x.rating, 0) / ratings.length
      ).toLocaleString("id-ID", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })
    : "Belum ada";
  return (
    <div className="product-facts">
      <button
        onClick={onReviews}
        title="Lihat ulasan di profil seller"
      >
        <span>Rating</span>
        <b>
          <RatingStar filled={ratings.length > 0} />
          {score}
        </b>
      </button>
      <div>
        <span>Terjual</span>
        <b>
          <ShoppingBag />
          {sales.length}
        </b>
      </div>
      <div>
        <span>Stok</span>
        <b>
          <Package />
          {stock || "Habis"}
        </b>
      </div>
      <div>
        <span>Perlindungan</span>
        <b>
          {warranty === "Tanpa garansi" || warranty.includes("belum") ? (
            <ShieldOff />
          ) : (
            <ShieldCheck />
          )}
          {warranty}
        </b>
      </div>
    </div>
  );
}

export function ProductText({ product }) {
  const [full, set] = useState(false);
  const long = product.desc.length > 320 || product.desc.split("\n").length > 6;
  return (
    <div className="panel product-copy">
      <h3>Deskripsi produk</h3>
      <p>
        {long && !full
          ? product.desc
              .slice(0, 320)
              .split("\n")
              .slice(0, 6)
              .join("\n")
              .trimEnd() + "…"
          : product.desc}
      </p>
      {long && (
        <button type="button" aria-expanded={full} onClick={() => set(!full)}>
          {full ? "Tampilkan lebih sedikit" : "Baca selengkapnya"}
          <ChevronDown />
        </button>
      )}
      {product.terms && (
        <>
          <h3>Ketentuan produk</h3>
          <p>{product.terms}</p>
        </>
      )}
    </div>
  );
}

export function ChatRetention() {
  return (
    <div className="chat-retention">
      Pesan di chat umum otomatis dihapus setelah 14 hari. Hanya riwayat chat pesanan yang tetap disimpan.
    </div>
  );
}
export function BuyerThreads({
  rooms,
  me,
  current,
  group = "",
  embedded = false,
}) {
  const [search, set] = useState(""),
    [filter, pick] = useState(
      { general: "general", order: "order", disputed: "reports" }[group] || "",
    );
  const [limit, more] = useState(20);
  const Title = embedded ? "h2" : "h1";
  const recipient = (r) => (r.s === me ? r.buyer : r.s);
  const latest = (r) => r.messages.at(-1)?.t || r.id;
  const visible = rooms
    .filter(
      (r) =>
        (!filter ||
          (filter === "reports"
            ? activeReport(r)
            : filter === "general"
              ? !r.price
              : !!r.price)) &&
        [
          recipient(r),
          username(recipient(r)),
          r.name,
          r.v,
          r.id,
          r.messages.at(-1)?.text,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => latest(b) - latest(a));
  return (
    <div className={"threads" + (embedded ? " thread-rail" : "")}>
      <div className="thread-head">
        <Title className="page-title">Pesan</Title>
        <a href="#discussion">
          <MessageCircle />
          Diskusi publik
        </a>
      </div>
      <label className="local-search">
        <Search />
        <input
          type="search"
          aria-label="Cari percakapan"
          placeholder="Cari toko, produk, atau pesan terakhir"
          value={search}
          onChange={(e) => {
            set(e.target.value);
            more(20);
          }}
        />
      </label>
      <div className="thread-filters">
        {[
          ["", "Semua"],
          ["general", "Umum"],
          ["order", "Pesanan"],
          ["reports", "Laporan"],
        ].map(([k, v]) => (
          <button
            key={k}
            aria-pressed={filter === k}
            onClick={() => {
              pick(k);
              more(20);
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {!embedded && <ChatRetention />}
      <div className="thread-list">
        {visible.slice(0, limit).map((r) => {
          const last = r.messages.at(-1),
            name = recipient(r),
            date = new Date(latest(r));
          const stamp =
            date.toDateString() === new Date().toDateString()
              ? date.toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : date.toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                });
          return (
            <div
              className="thread-row"
              key={r.id}
              data-current={current === r.id}
            >
              <Identity name={name} avatar />
              <a
                href={"#room/" + r.id}
                aria-current={current === r.id ? "page" : undefined}
                className="thread-body"
              >
                <time dateTime={date.toISOString()}>{stamp}</time>
                <span>
                  {r.name}
                  {r.v && r.v !== "Umum" ? " · " + r.v : ""}
                  {r.price ? " · " + orderStatus(r) : ""}
                </span>
                <span>
                  {last?.who === me && <Check />}
                  {last?.who === "Admin" ? "Admin · " : ""}
                  {last?.text || (last?.url ? "Lampiran" : "Mulai percakapan")}
                </span>
              </a>
            </div>
          );
        })}
        {!visible.length && (
          <div className="thread-empty">
            <MessageCircle />
            <b>
              {search
                ? "Pesan tidak ditemukan"
                : filter === "reports"
                  ? "Tidak ada laporan aktif"
                  : "Belum ada percakapan"}
            </b>
            {search || filter ? (
              <button
                onClick={() => {
                  set("");
                  pick("");
                }}
              >
                Lihat semua pesan
              </button>
            ) : (
              <a href="#home">
                Jelajahi produk <ArrowRight />
              </a>
            )}
          </div>
        )}
        {visible.length > limit && (
          <button onClick={() => more(limit + 20)}>
            Tampilkan lebih banyak
          </button>
        )}
      </div>
    </div>
  );
}

export function SuggestedQuestions({ order }) {
  const prompts = order.price
    ? ["Kapan pesanan saya diproses?", "Bagaimana cara menggunakan produk ini?"]
    : order.shopChat
      ? ["Halo, apakah toko sedang buka?", "Boleh tanya rekomendasi produk?"]
      : [
          "Apakah produk ini tersedia?",
          "Berapa lama prosesnya?",
          "Bagaimana ketentuan garansinya?",
        ];
  return (
    <div className="quick-questions">
      <b>Mulai percakapan</b>
      <span>Pilih pertanyaan untuk mengisi pesan.</span>
      {prompts.map((q) => (
        <button
          key={q}
          onClick={(e) => {
            const input = e.currentTarget
              .closest(".conversation")
              .querySelector("input[name=text]");
            input.value = q;
            input.focus();
          }}
        >
          {q}
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
