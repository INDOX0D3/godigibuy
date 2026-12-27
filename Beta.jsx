import React from "react";
import {
  BadgeCheck,
  CircleCheck,
  House,
  ShoppingBag,
  ShieldCheck,
  MessageCircle,
  CircleUserRound,
  Store,
  ChevronRight,
} from "lucide-react";
import { minimumPrice } from "./variants.js";
import { newestFirst, productLink, publishedTime } from "./catalog.js";
import { username } from "./accounts.js";

const badges = {
  none: "Tanpa badge",
  new: "New Seller",
  trusted: "Trusted",
  verified: "Verified",
};

function badgeOf(data, name) {
  return data.verifiedStores?.includes(name)
    ? "verified"
    : data.sellerBadges?.[name] || "none";
}

export function SellerBadge({ data, name }) {
  const badge = badgeOf(data, name);
  if (badge === "none" || data.blocked.includes(name)) return null;
  if (badge === "new") return <span className="new-seller">New Seller</span>;
  const Icon = badge === "trusted" ? ShieldCheck : BadgeCheck;
  return (
    <Icon
      className={badge + "-store"}
      size={16}
      role="img"
      aria-label={badges[badge]}
    >
      <title>{badges[badge]}</title>
    </Icon>
  );
}

export function BadgePicker({ data, name, busy, save }) {
  if (!Object.hasOwn(data, "sellerBadges")) return <small>Perlu pembaruan</small>;
  const current = badgeOf(data, name);
  const suspended = data.blocked.includes(name);
  return (
    <select
      className="badge-picker"
      aria-label={"Badge " + username(name)}
      value={current}
      disabled={busy || (suspended && current === "none")}
      onChange={(e) => {
        const badge = e.target.value;
        const message =
          badge === "none" ? "Hapus badge" : "Tetapkan badge " + badges[badge];
        const review =
          badge === "verified"
            ? " Pastikan identitas seller sudah diperiksa."
            : "";
        if (confirm(message + " untuk " + username(name) + "?" + review))
          save(
            { verifyStore: { s: name, badge } },
            "Badge " + username(name) + " diperbarui",
          );
      }}
    >
      {Object.entries(badges).map(([id, label]) => (
        <option key={id} value={id} disabled={suspended && id !== "none"}>
          {label}
        </option>
      ))}
    </select>
  );
}

export function Reputation({ data, name }) {
  const stats = data.reputation?.[name];
  const joined = data.joined?.[name];
  return (
    <div className="shop-summary trust-line">
      {joined && (
        <span>
          Bergabung{" "}
          {new Date(joined).toLocaleDateString("id-ID", {
            month: "long",
            year: "numeric",
          })}
        </span>
      )}
      <span title="Pesanan selesai dibanding semua pesanan yang sudah berakhir">
        {stats?.finished
          ? Math.round((stats.success * 100) / stats.finished) +
            "% berhasil dari " +
            stats.finished +
            " pesanan berakhir"
          : "Belum ada hasil transaksi"}
      </span>
      {stats?.replies > 0 && (
        <span>
          Balasan pertama rata-rata{" "}
          {Math.ceil(stats.minutes / stats.replies) || 1} menit
        </span>
      )}
    </div>
  );
}

function relativeSaleTime(timestamp, now) {
  const minutes = Math.floor((now - timestamp) / 60000);
  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return minutes + " menit lalu";
  if (minutes < 1440) return Math.floor(minutes / 60) + " jam lalu";
  if (minutes < 10080) return Math.floor(minutes / 1440) + " hari lalu";
  return new Date(timestamp).toLocaleDateString("id-ID", { day:"numeric", month:"short", year:"numeric" });
}

function RecentSales({ recent, products, Art, live }) {
  const [now, update] = React.useState(Date.now);
  React.useEffect(() => {
    const timer = setInterval(() => update(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section className="recent-sales" aria-labelledby="recent-title">
      <div className="highlight-heading">
        <h2 id="recent-title">Transaksi Terbaru</h2>
        {live && <span className="sales-live">Diperbarui otomatis</span>}
      </div>
      <ol>
        {recent.map((sale, i) => {
          const product = products.get(sale.pid);
          return (
            <li key={sale.pid + "-" + sale.completedAt + "-" + i}>
              <Art p={product} />
              <div>
                <span>{sale.buyerAlias || sale.reviewer || "Pembeli"}</span>
                <a href={productLink(product)}>{sale.name || product.name}</a>
              </div>
              <time dateTime={new Date(sale.completedAt).toISOString()}
                title={new Date(sale.completedAt).toLocaleString("id-ID")}>
                {relativeSaleTime(sale.completedAt, now)}
              </time>
              <CircleCheck aria-label="Transaksi berhasil" role="img" />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function Highlights({ data, list, Art, money, live, showAll }) {
  const sold = new Map();
  for (const r of data.completed) sold.set(r.pid, (sold.get(r.pid) || 0) + 1);
  const products = new Map(list.map(p => [p.id, p]));
  const recent = data.completed
    .filter(r => r.completedAt > 0 && Number.isFinite(new Date(r.completedAt).getTime()) && products.has(r.pid))
    .sort((a, b) => b.completedAt - a.completedAt)
    .slice(0, 5);
  const newest = list.filter(p => publishedTime(p) > 1e12).sort(newestFirst);
  const best = list.filter(p => sold.has(p.id)).sort((a, b) => sold.get(b.id) - sold.get(a.id));
  if (!list.length) return null;
  return (
    <div className="highlights">
      {[
        ["Produk Terbaru", newest, "Terbaru"],
        ["Produk Terlaris", best, "Terpopuler"],
      ].map(([label, items, sort]) => (
        <section key={label} aria-label={label}>
          <div className="highlight-heading">
            <h2>{label}</h2>
            {items.length > 0 && <button onClick={() => showAll(sort)} aria-label={"Lihat semua " + label}>
              Lihat semua <ChevronRight aria-hidden="true" />
            </button>}
          </div>
          {items.length ? (
            <ul className="highlight-products">
              {items.slice(0, 4).map(p => (
                <li key={p.id}>
                  <a href={productLink(p)}>
                    <Art p={p} />
                    <div>
                      <b>{p.name}</b>
                      <span>{money(minimumPrice(p))}</span>
                      <small>{sold.get(p.id) || 0} terjual</small>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          ) : <p>{sort === "Terbaru" ? "Belum ada produk baru dari seller." : "Belum ada penjualan selesai."}</p>}
        </section>
      ))}
      {recent.length > 0 && <RecentSales recent={recent} products={products} Art={Art} live={live} />}
    </div>
  );
}

export function SellerCTA({ data }) {
  if (data.user && data.user.role !== "buyer") return null;
  return (
    <a className="join-shop" href="#support/seller">
      <Store size={18} />
      Daftar sebagai seller
      <ChevronRight size={16} />
    </a>
  );
}

export function PromoEditor({ data, busy, save }) {
  const products = data.products.filter(
    (p) => p.status === "Approved" && !data.blocked.includes(p.s),
  );
  return (
    <form
      className="panel promo-editor"
      onSubmit={(e) => {
        e.preventDefault();
        const values = new FormData(e.currentTarget);
        save(
          {
            promo: {
              enabled: true,
              title: values.get("title"),
              pid: Number(values.get("pid")),
            },
          },
          "Promosi ditayangkan",
        );
      }}
    >
      <h2>Banner beranda</h2>
      <p>
        Promosi menggunakan foto produk. Hanya produk yang disetujui dari toko
        aktif yang bisa ditampilkan.
      </p>
      <label>
        Judul promosi
        <input
          name="title"
          required
          maxLength={80}
          defaultValue={data.promo?.title}
        />
      </label>
      <label>
        Produk
        <select name="pid" required defaultValue={data.promo?.pid || ""}>
          <option value="">Pilih produk</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {username(p.s)}
            </option>
          ))}
        </select>
      </label>
      <button className="active" disabled={busy || !products.length}>
        Tayangkan promosi
      </button>
      {data.promo && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            save({ promo: { enabled: false } }, "Promosi dihentikan")
          }
        >
          Hentikan promosi
        </button>
      )}
    </form>
  );
}

export function MobileNav({ path, home, unread }) {
  return (
    <nav className="mobile-dock" aria-label="Navigasi pembeli">
      {[
        ["home", "Beranda", House],
        ["orders", "Pesanan", ShoppingBag],
        ["rekber", "Rekber", ShieldCheck],
        ["chat", "Chat", MessageCircle],
        ["account", "Akun", CircleUserRound],
      ].map(([id, text, Icon]) => (
        <a
          key={id}
          aria-current={(path || "home") === id ? "page" : undefined}
          href={"#" + id}
          onClick={id === "home" ? home : undefined}
        >
          <Icon size={19} />
          {text}
          {id === "account" && unread && <span className="discussion-dot" title="Pesan baru di Diskusi Publik" />}
        </a>
      ))}
    </nav>
  );
}

import { warrantyPeriod } from "./orders.js";

export function Timeline({ r, time }) {
  const period = warrantyPeriod(r);
  const steps = [
    ["Pembayaran dicatat", r.createdAt || r.id],
    ["Diterima penjual", r.acceptedAt],
    ["Dikirim", r.delivery?.t],
    ["Penerimaan dikonfirmasi", r.confirmedAt],
    [r.report?.type, r.report?.openedAt],
    ["Laporan ditutup", r.report?.closedAt],
    [r.esc ? "Dana dirilis admin" : "Selesai", r.completedAt],
    ["Refund ke saldo pembeli", r.refundedAt],
  ]
    .filter(([, t]) => Number.isFinite(t))
    .sort((a, b) => a[1] - b[1]);
  return (
    <details className="deal-note order-history-detail">
      <summary>Riwayat & rincian transaksi</summary>
      {steps.map(([label, t]) => (
        <p key={label}>
          {label} · {time(t)}
        </p>
      ))}
      {r.warranty && <p>Ketentuan garansi · {r.warranty}</p>}
      {period && <p>{period.pending ? "Garansi dimulai setelah penerimaan dikonfirmasi atau pesanan selesai." :
        "Masa garansi · " + time(period.start) + " – " + time(period.end)}</p>}
      {r.eta && <p>Estimasi pengiriman · {r.eta}</p>}
      {Number.isFinite(r.platformFee) && (
        <p>
          Harga Rp{r.price.toLocaleString("id-ID")} · Biaya platform Rp
          {r.platformFee.toLocaleString("id-ID")} · Biaya Rekber Rp
          {(r.escFee || 0).toLocaleString("id-ID")}
        </p>
      )}
    </details>
  );
}
