import { maxUploadBytes } from "./limits.js";
import React, { useState, useContext, createContext, useEffect } from "react";
import {
  ChevronRight,
  Package,
  Search,
  ImagePlus,
  Trash2,
  ShoppingBag,
  ShieldCheck,
} from "lucide-react";
import { username } from "./accounts.js";
import { activeReport, orderStatus } from "./orders.js";

export const Shops = createContext({ names: [], photos: {} });
export function Avatar({ name, preview }) {
  const { photos } = useContext(Shops);
  const url = preview || photos[name];
  return url ? (
    <img className="seller-avatar" alt="" src={url} />
  ) : (
    <span className="seller-avatar" aria-hidden="true">
      {name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Identity({ name, avatar = false }) {
  const { names } = useContext(Shops);
  const i = names.indexOf(name);
  if (i < 0) return <span className="buyer-handle">{username(name)}</span>;
  return (
    <a className="shop-identity" href={"#store/" + i}>
      {avatar && <Avatar name={name} />}
      <span>{username(name)}</span>
      <ChevronRight />
    </a>
  );
}

export function ShopEditor({ name, upload, busy, save }) {
  const { photos } = useContext(Shops);
  const [file, select] = useState(null),
    [url, setURL] = useState(""),
    [error, fail] = useState(""),
    [working, setWorking] = useState(false);
  useEffect(() => {
    if (!file) {
      setURL("");
      return;
    }
    const src = URL.createObjectURL(file);
    setURL(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  async function change(remove) {
    if (busy || working) return;
    setWorking(true);
    fail("");
    try {
      const photo = remove ? null : await upload(file);
      if (
        await save(
          { shopPhoto: { photo } },
          remove ? "Foto toko dihapus" : "Foto toko disimpan",
        )
      )
        select(null);
    } catch {
      fail("Gagal mengunggah foto. Coba lagi.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className="shop-editor">
      <div>
        <Avatar name={name} preview={url} />
        <div>
          <strong>{username(name)}</strong>
          <p>Foto ini tampil di profil publik, pesanan, dan chat.</p>
        </div>
      </div>
      <label className="shop-upload">
        <span className="shop-upload-name">{file?.name || "Foto profil toko"}</span>
        <span className="shop-photo-picker">
          <ImagePlus size={16} aria-hidden="true" />
          {working ? "Memeriksa…" : file || photos[name] ? "Ganti foto" : "Pilih foto"}
        </span>
        <input aria-label="Pilih foto profil toko"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={working || busy}
          onChange={async (e) => {
            const f = e.target.files[0];
            e.target.value = "";
            if (!f) return;
            fail("");
            select(null);
            if (
              !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
              f.size > maxUploadBytes
            )
              return fail("Pilih JPG, PNG, atau WebP maksimal 5 MB.");
            setWorking(true);
            try {
              const image = await createImageBitmap(f);
              const pixels = image.width * image.height;
              image.close();
              if (pixels > 40000000) return fail("Resolusi foto maksimal 40 megapiksel.");
              select(f);
            } catch {
              fail("Foto tidak bisa dibaca.");
            } finally {
              setWorking(false);
            }
          }}
        />
      </label>
      <small>JPG, PNG, atau WebP hingga 5 MB. Gunakan foto persegi.</small>
      {error && <p role="alert">{error}</p>}
      <div>
        <button
          className="active"
          disabled={busy || working || !file}
          onClick={() => change(false)}
        >
          <ImagePlus />
          Simpan foto
        </button>
        {file ? (
          <button disabled={working} onClick={() => select(null)}>
            Batal
          </button>
        ) : (
          photos[name] && (
            <button disabled={busy || working} onClick={() => change(true)}>
              <Trash2 />
              Hapus foto
            </button>
          )
        )}
      </div>
    </div>
  );
}

export function OrderThumb({ product }) {
  const src =
    product?.photo ||
    (product?.art &&
      (product.art === "dota" ? "/dota.jpg" : "/" + product.art + ".svg"));
  return (
    <span className="order-thumb">
      {src ? (
        <img
          alt=""
          loading="lazy"
          src={src}
          className={product.photo || product.art === "dota" ? "cover" : ""}
        />
      ) : (
        <Package />
      )}
    </span>
  );
}

export function OrderHistory({ rooms, products, me, money, time }) {
  const [filter, choose] = useState(""),
    [query, search] = useState(""),
    [limit, more] = useState(10);
  const group = (r) =>
    activeReport(r)
      ? "Laporan"
      : r.status === "Selesai"
        ? "Selesai"
        : ["Dibatalkan", "Dana dikembalikan"].includes(r.status)
          ? "Dibatalkan"
          : "Berjalan";
  const rows = rooms
    .filter(
      (r) =>
        (!filter || group(r) === filter) &&
        [r.name, r.id, r.s, r.buyer, r.v]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.id - a.id);
  return (
    <section className="my-orders">
      <div className="history-heading">
        <h1 className="page-title">Pesanan saya</h1>
        <label>
          <Search />
          <input
            type="search"
            aria-label="Cari pesanan"
            placeholder="Cari produk atau nomor pesanan"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              more(10);
            }}
          />
        </label>
      </div>
      <div className="history-tabs">
        {["", "Berjalan", "Selesai", "Dibatalkan", "Laporan"].map((k) => (
          <button
            key={k}
            aria-pressed={k === filter}
            onClick={() => {
              choose(k);
              more(10);
            }}
          >
            {k || "Semua"}
          </button>
        ))}
      </div>
      {rows.slice(0, limit).map((r) => {
        const incoming = r.s === me;
        return (
          <article key={r.id} className="order-slip">
            <div className="order-parties">
              <Identity avatar name={incoming ? r.buyer : r.s} />
              <span data-group={group(r)}>
                {activeReport(r)
                  ? r.esc
                    ? "Dispute"
                    : "Komplain"
                  : orderStatus(r)}
              </span>
            </div>
            <a href={"#room/" + r.id}>
              <OrderThumb product={products.find((p) => p.id === r.pid)} />
              <div>
                <strong>{r.name}</strong>
                <small>{r.v}</small>
                <small>
                  #{r.id} · {time(r.id)}
                </small>
              </div>
              <div className="order-price">
                <small>{incoming ? "Nilai pesanan" : "Total pembayaran"}</small>
                <b>{money(incoming ? r.price : r.total)}</b>
              </div>
              <footer>
                <span>
                  {r.esc ? <ShieldCheck /> : <ShoppingBag />}
                  {r.esc ? "Rekber" : "Langsung Bayar"} · {r.method || "QRIS"}
                </span>
                <b>
                  Buka chat <ChevronRight />
                </b>
              </footer>
            </a>
          </article>
        );
      })}
      {!rows.length && (
        <div className="panel">
          {rooms.length ? (
            "Tidak ada pesanan yang cocok."
          ) : (
            <a href="#home">Belum ada pesanan. Jelajahi produk</a>
          )}
        </div>
      )}
      {rows.length > limit && (
        <button onClick={() => more(limit + 10)}>Tampilkan lebih banyak</button>
      )}
    </section>
  );
}
