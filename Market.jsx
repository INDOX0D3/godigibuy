import { Heart, ArrowRight } from "lucide-react";
import { RatingStar } from "./RatingStar.jsx";
import React, { useEffect, useState, useRef } from "react";
import {
  Clock,
  ChevronDown,
  Share2,
  Check,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  X,
} from "lucide-react";
import { days, shopClock, validInfo } from "./shopHours.js";
import { productOptions } from "./variants.js";
import { newestFirst } from "./catalog.js";
import { Identity } from "./Shops.jsx";

export function Share({ label }) {
  const [copied, set] = useState(false),
    [fallback, show] = useState(false);
  const modal = useRef(null);
  async function copy() {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      set(true);
      setTimeout(() => set(false), 1800);
    } catch {
      show(true);
      modal.current.showModal();
    }
  }
  return (
    <>
      <button className="share-link" onClick={copy}>
        {copied ? <Check /> : <Share2 />}
        {copied ? "Tersalin" : label}
      </button>
      <dialog ref={modal} className="delivery-dialog" aria-label="Salin tautan">
        <div className="row">
          <b>Salin tautan</b>
          <button aria-label="Tutup" onClick={() => modal.current.close()}>
            <X />
          </button>
        </div>
        {fallback && (
          <input
            readOnly
            value={location.href}
            onFocus={(e) => e.target.select()}
            autoFocus
          />
        )}
      </dialog>
    </>
  );
}

export function InfoEditor({ info, save, busy }) {
  const [bio, write] = useState(info?.bio || ""),
    [enabled, toggle] = useState(!!info?.hours.length);
  const [hours, change] = useState(
    info?.hours.length
      ? info.hours
      : days.map(() => ({ mode: "range", start: "09:00", end: "18:00" })),
  );
  const [error, fail] = useState("");
  function edit(i, patch) {
    change(hours.map((day, j) => (j === i ? { ...day, ...patch } : day)));
    fail("");
  }
  return (
    <form
      className="info-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = { bio: bio.trim(), hours: enabled ? hours : [] };
        if (!validInfo(data))
          return fail(
            "Jam tutup harus lebih akhir dari jam buka pada hari yang sama.",
          );
        fail("");
        await save({ shopInfo: data }, "Informasi toko disimpan");
      }}
    >
      <h3>Informasi toko</h3>
      <label>
        Tentang toko
        <textarea
          rows={3}
          maxLength={600}
          value={bio}
          onChange={(e) => write(e.target.value)}
          placeholder="Jelaskan layanan, proses pesanan, dan dukungan toko."
        />
      </label>
      <label className="market-check">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            toggle(e.target.checked);
            fail("");
          }}
        />
        Tampilkan jam operasional (WIB)
      </label>
      {enabled && (
        <>
          <small>
            Jadwal untuk informasi pembeli. Pesanan tetap bisa masuk saat toko
            tutup.
          </small>
          {hours.map((day, i) => (
            <div className="hours-edit" key={i}>
              <b>{days[i]}</b>
              <select
                aria-label={"Jadwal " + days[i]}
                value={day.mode}
                onChange={(e) => edit(i, { mode: e.target.value })}
              >
                <option value="range">Atur jam</option>
                <option value="all">24 jam</option>
                <option value="closed">Tutup</option>
              </select>
              {day.mode === "range" && (
                <>
                  <input
                    type="time"
                    required
                    aria-label={"Buka " + days[i]}
                    value={day.start}
                    onChange={(e) => edit(i, { start: e.target.value })}
                  />
                  <input
                    type="time"
                    required
                    aria-label={"Tutup " + days[i]}
                    value={day.end}
                    onChange={(e) => edit(i, { end: e.target.value })}
                  />
                </>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              change(days.map(() => ({ ...hours[0] })));
              fail("");
            }}
          >
            Terapkan jadwal Senin ke semua hari
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="active">
        Simpan informasi toko
      </button>
    </form>
  );
}

function dayLabel(d) {
  return d.mode === "closed"
    ? "Tutup"
    : d.mode === "all"
      ? "24 jam"
      : d.start + " – " + d.end;
}
export function StoreInfo({ info, availability, compact = false }) {
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    if (!info?.hours.length) return;
    const timer = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(timer);
  }, [info?.hours.length]);
  const { index } = shopClock(info?.hours, now);
  const open = availability === "open";
  const detail = availability === "suspended" ? "Akun ditangguhkan" :
    availability === "manual" ? "Ditutup seller" :
    availability === "inactive" ? "Seller tidak aktif" :
    info?.hours.length ? days[index] + " " + dayLabel(info.hours[index]) + " WIB" : "";
  const status = (
    <span className="market-hours" data-open={open} title={compact && detail || undefined}>
      {!compact && <Clock />}
      {compact ? (open ? "Toko buka" : "Toko tutup") : (open ? "Buka" : "Tutup")}
      {!compact && detail && " · " + detail}
    </span>
  );
  if (compact || !info || (!info.bio && !info.hours.length)) return status;
  return (
    <details className="store-info">
      <summary>
        <b>Tentang toko</b>
        {status}
        <ChevronDown />
      </summary>
      <div>
        {info.bio && <p>{info.bio}</p>}
        {info.hours.length > 0 && (
          <div>
            {info.hours.map((d, i) => (
              <div key={i} className="row" data-today={i === index}>
                <span>{days[i]}</span>
                {dayLabel(d)}
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

export const initialFilters = { min: "", max: "", stock: false, rated: false };
function Filters({ value, apply }) {
  const ref = useRef(null),
    [draft, set] = useState(value),
    [error, fail] = useState("");
  const count = Object.values(value).filter(Boolean).length;
  return (
    <>
      <button
        className="filter-open"
        onClick={() => {
          set(value);
          fail("");
          ref.current.showModal();
        }}
      >
        <SlidersHorizontal />
        Filter{count > 0 && " (" + count + ")"}
      </button>
      <dialog
        className="delivery-dialog market-filter"
        ref={ref}
        aria-label="Filter produk"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.max !== "" && +draft.min > +draft.max)
              return fail(
                "Harga maksimum harus sama atau lebih besar dari harga minimum.",
              );
            apply(draft);
            ref.current.close();
          }}
        >
          <div className="row">
            <h2>Filter produk</h2>
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => ref.current.close()}
            >
              <X />
            </button>
          </div>
          <div className="price-pair">
            {["min", "max"].map((k) => (
              <label key={k}>
                {k === "min" ? "Harga minimum" : "Harga maksimum"}
                <input
                  type="number"
                  min="0"
                  max="1000000000000"
                  step="1"
                  inputMode="numeric"
                  placeholder={k === "min" ? "Rp 0" : "Tanpa batas"}
                  value={draft[k]}
                  onChange={(e) => {
                    set({ ...draft, [k]: e.target.value });
                    fail("");
                  }}
                />
              </label>
            ))}
          </div>
          <small>Produk tampil jika ada variasi dalam rentang harga ini.</small>
          {["stock", "rated"].map((k) => (
            <label className="market-check" key={k}>
              <input
                type="checkbox"
                checked={draft[k]}
                onChange={(e) => set({ ...draft, [k]: e.target.checked })}
              />
              {k === "stock" ? "Stok tersedia" : "Rating 4 ke atas"}
            </label>
          ))}
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button
              type="button"
              onClick={() => {
                set(initialFilters);
                fail("");
              }}
            >
              Reset
            </button>
            <button className="active">Terapkan filter</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function CategoryChips({ label, options, value, select, secondary = false }) {
  const strip = useRef(null);
  useEffect(() => {
    const row = strip.current;
    const chip = row.querySelector('[aria-pressed="true"]');
    if (!chip) return;
    const left = chip.offsetLeft - row.scrollLeft;
    if (left < 0) row.scrollLeft += left;
    else if (left + chip.offsetWidth > row.clientWidth)
      row.scrollLeft += left + chip.offsetWidth - row.clientWidth;
  }, [value]);
  return (
    <div ref={strip} role="group" aria-label={label}
      className={"category-chips " + (secondary ? "game-chips" : "cats")}>
      {options.map(({ id, name, icon: Icon }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => select(id)}>
          {Icon && <Icon aria-hidden="true" />}
          {name}
        </button>
      ))}
    </div>
  );
}

export function Catalog({
  recommendations,
  latestByDefault = false,
  list,
  done,
  grid,
  heading,
  query = "",
  stores = [],
  external,
  reset,
  title: Title = "h2",
}) {
  const [local, set] = useState(""),
    [localSort, sortBy] = useState("Rekomendasi"),
    [localFilters, update] = useState(initialFilters);
  const [sort, S] = external?.sort || [localSort, sortBy],
    [filters, apply] = external?.filters || [localFilters, update];
  const key = (external ? query : local).trim().toLowerCase();
  const [page,change] = useState(0);
  useEffect(()=>change(0),[sort,key,filters]);
  const tokens = key.split(/\s+/);
  const totals = new Map();
  for (const r of done) {
    const summary = totals.get(r.pid) || { sales: 0, ratings: 0, sum: 0 };
    summary.sales++;
    if (r.rating) {
      summary.sum += r.rating;
      summary.ratings++;
    }
    totals.set(r.pid, summary);
  }
  const results = list
    .map((p) => {
      const productText = [p.name, p.s, "@" + p.s.replaceAll(" ", "")]
        .join(" ")
        .toLowerCase();
      const options = productOptions(p)
        .map((v, i) => ({ ...v, i }))
        .filter((v) => {
          const text = productText + " " + v.v.toLowerCase() + " " + (p.game || "").toLowerCase();
          return (
            (!filters.stock || (v.stock ?? p.stock)>0) && tokens.every((word) => text.includes(word)) &&
            v.price >= +filters.min &&
            (!filters.max || v.price <= +filters.max)
          );
        })
        .sort((a, b) => a.price - b.price);
      const total = totals.get(p.id);
      return {
        p,
        options,
        price: options[0]?.price,
        sold: total?.sales || 0,
        rating: total?.ratings ? total.sum / total.ratings : 0,
      };
    })
    .filter(
      (x) =>
        Number.isFinite(x.price) &&
        (!filters.stock || x.p.stock > 0) &&
        (!filters.rated || x.rating >= 4),
    );
  results.sort((a, b) =>
    sort === "Terbaru" || (sort === "Rekomendasi" && latestByDefault)
      ? newestFirst(a.p,b.p)
      : sort === "Harga terendah"
        ? a.price - b.price
        : sort === "Harga tertinggi"
          ? b.price - a.price
          : sort === "Terpopuler"
            ? b.sold - a.sold
            : sort === "Rating tertinggi"
              ? b.rating - a.rating
              : Number(b.p.stock > 0) - Number(a.p.stock > 0),
  );
  const pages = Math.ceil(results.length/20), current=Math.max(0,Math.min(page,pages-1));
  const matches = key
    ? stores
        .filter(
          (n) =>
            n.toLowerCase().includes(key) ||
            ("@" + n.toLowerCase().replaceAll(" ", "")).includes(key),
        )
        .slice(0, 5)
    : [];
  const active = Object.values(filters).some(Boolean);
  return (
    <>
      {matches.length > 0 && (
        <div className="matching-shops">
          <b>Toko</b>
          {matches.map((n) => (
            <Identity name={n} avatar key={n} />
          ))}
        </div>
      )}
      <div className="catalog-bar">
        {external ? (
          <Title tabIndex={-1}>
            {heading} <span>{results.length}</span>
          </Title>
        ) : (
          <label className="local-search">
            <Search />
            <input
              type="search"
              placeholder="Cari produk di toko ini"
              aria-label="Cari produk di toko ini"
              value={local}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
        <div>
          <Filters value={filters} apply={apply} />
          <label className="sort">
            <ArrowUpDown />
            <select
              aria-label="Urutkan"
              value={sort}
              onChange={(e) => S(e.target.value)}
            >
              {[
                "Rekomendasi",
                "Terpopuler",
                "Terbaru",
                "Rating tertinggi",
                "Harga terendah",
                "Harga tertinggi",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
      </div>
      {active && (
        <div className="filter-state">
          <span>
            {[
              filters.min &&
                "Min Rp" + Number(filters.min).toLocaleString("id-ID"),
              filters.max &&
                "Maks Rp" + Number(filters.max).toLocaleString("id-ID"),
              filters.stock && "Stok tersedia",
              filters.rated && "Rating 4+",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <button onClick={() => apply(initialFilters)}>Hapus filter</button>
        </div>
      )}
      {!list.length && heading === "Favorit" && !key && !active ? (
        <div className="panel fav-blank">
          <Heart />
          <h3>Belum ada produk favorit</h3>
          <p>Tekan ikon hati pada produk untuk menyimpannya di sini.</p>
          <a href="#home" onClick={reset}>
            Jelajahi produk <ArrowRight />
          </a>
        </div>
      ) : results.length ? (
        grid(
          results.slice(current*20,current*20+20).map((x) => x.p),
          new Map(results.map((x) => [x.p.id, x.options])),
        )
      ) : (
        <div className="panel market-empty">
          <b>{list.length ? "Produk tidak ditemukan" : "Belum ada produk"}</b>
          {(active || key || reset) && (
            <button
              onClick={() => {
                apply(initialFilters);
                set("");
                reset?.();
              }}
            >
              Reset pencarian
            </button>
          )}
        </div>
      )}
      {pages>1 && <div className="catalog-pages">
        <button disabled={!current} onClick={()=>{change(current-1);document.querySelector(".catalog-bar")?.scrollIntoView()}}>Sebelumnya</button>
        <span>{current+1} / {pages}</span>
        <button disabled={current+1>=pages} onClick={()=>{change(current+1);document.querySelector(".catalog-bar")?.scrollIntoView()}}>Berikutnya</button>
      </div>}
      {!key && !active && recommendations?.()}
    </>
  );
}

export function ReviewList({ items, children }) {
  const [search, set] = useState(""),
    [rating, choose] = useState(""),
    [sort, order] = useState("Terbaru");
  const rows = items
    .filter(
      (r) =>
        (!rating || r.rating === +rating) &&
        [r.review, r.name, r.v]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Tertinggi"
        ? b.rating - a.rating
        : sort === "Terendah"
          ? a.rating - b.rating
          : (b.reviewedAt || b.id) - (a.reviewedAt || a.id),
    );
  return (
    <>
      <div className="review-tools">
        <b>
          <RatingStar />
          {(items.reduce((s, r) => s + r.rating, 0) / items.length).toFixed(
            1,
          )}{" "}
          / 5
        </b>
        <label className="local-search">
          <Search />
          <input
            type="search"
            placeholder="Cari ulasan"
            aria-label="Cari ulasan"
            value={search}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter bintang"
          value={rating}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Semua bintang</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} bintang ({items.filter((r) => r.rating === n).length})
            </option>
          ))}
        </select>
        <select
          aria-label="Urutkan ulasan"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Terbaru", "Tertinggi", "Terendah"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {rows.length ? children(rows) : <p>Tidak ada ulasan yang cocok.</p>}
    </>
  );
}
