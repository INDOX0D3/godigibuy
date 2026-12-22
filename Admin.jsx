export function statusLabel(value) {
  switch (value) {
    case "Approved": return "Disetujui";
    case "Rejected": return "Ditolak";
    case "Pending": return "Menunggu";
    default: return value;
  }
}
import { transferAmount } from "./payout.js";
import React, { useState } from "react";
import {
  Store,
  Package,
  ClipboardCheck,
  MessagesSquare,
  Scale,
  MessageSquareWarning,
  SlidersHorizontal,
  History,
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  Search,
  ShieldCheck,
  Menu,
  X,
  Inbox,
  Layers,
  ArrowDownUp,
  Wallet,
  UserPlus,
  Users,
  Headphones,
  Settings,
} from "lucide-react";
import "./admin.css";
import { releasable, awaitingSeller, activeReport } from "./orders.js";
import { logout } from "./auth.jsx";
import { maxAmount, transactionCost } from "./limits.js";
import { username } from "./accounts.js";

export const adminPages = [
  {
    key: "sellers",
    title: "Seller",
    icon: Store,
    group: "Marketplace",
    hint: "nama atau username seller",
  },
  {
    key: "products",
    title: "Produk",
    icon: Package,
    hint: "nama atau variasi produk",
  },
  {
    key: "approval",
    title: "Antrean approval",
    icon: ClipboardCheck,
    hint: "produk atau seller",
    empty: "Semua pengajuan produk sudah ditinjau.",
  },
  {
    key: "users",
    title: "Pengguna terdaftar",
    icon: Users,
    hint: "username atau email",
    empty: "Belum ada akun buyer atau seller yang terdaftar.",
  },
  {
    key: "orders",
    title: "Langsung Bayar",
    icon: ClipboardCheck,
    group: "Transaksi",
    hint: "nomor pesanan, produk, atau pengguna",
    empty: "Belum ada pesanan masuk.",
  },
  {
    key: "qris",
    title: "Pembayaran QRIS",
    icon: Wallet,
    hint: "username, ID gateway, referensi atau nominal",
    empty: "Belum ada transaksi QRIS.",
  },
  {
    key: "escrow",
    title: "Rekber",
    icon: ShieldCheck,
    hint: "nomor pesanan, produk, atau pengguna",
    empty: "Belum ada transaksi Rekber.",
  },
  {
    key: "rooms",
    title: "Chat Order",
    icon: MessagesSquare,
    hint: "produk, pembeli, atau seller",
    empty: "Belum ada pesanan masuk.",
  },
  {
    key: "dispute",
    title: "Dispute",
    icon: Scale,
    hint: "produk, pembeli, atau seller",
    empty: "Tidak ada dispute aktif.",
  },
  {
    key: "complaints",
    title: "Komplain",
    icon: MessageSquareWarning,
    hint: "produk, pembeli, atau seller",
    empty: "Tidak ada komplain aktif.",
  },
  {
    key: "withdraw",
    title: "Antrean withdraw",
    icon: Wallet,
    hint: "seller atau rekening",
    empty: "Belum ada pengajuan withdraw.",
  },
  {
    key: "fees",
    title: "Pengaturan biaya",
    icon: SlidersHorizontal,
    group: "Sistem",
  },
  {
    key: "audit",
    title: "Audit log",
    icon: History,
    hint: "waktu atau aktivitas",
    empty: "Belum ada aktivitas tercatat.",
  },
  { key: "support", title: "Tiket bantuan", icon: Headphones },
  { key: "promo", title:"Promosi beranda", icon:Layers },
  { key: "account", title: "Pengaturan akun", icon: Settings },
];

function AddSeller({ save, busy, unlinked = [] }) {
  const [store, setStore] = useState("");
  const dialog = React.useRef(null);
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="ops-add"
        onClick={() => {
          setError("");
          setStore("");
          dialog.current.showModal();
        }}
      >
        <UserPlus /> Tambah seller
      </button>
      <dialog
        className="ops-create"
        ref={dialog}
        aria-labelledby="new-seller"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={(e) => e.currentTarget.querySelector("form").reset()}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const data = new FormData(e.currentTarget);
            const name = data.get("name").trim().replace(/^@/, "");
            setError("");
            if (
              await save(
                {
                  createSeller: {
                    store,
                    name,
                    email: data.get("email").trim(),
                    password: data.get("password"),
                  },
                },
                "Seller @" + name + " ditambahkan",
                null,
                setError,
              )
            )
              dialog.current?.close();
          }}
        >
          <h2 id="new-seller">Tambah seller</h2>
          <p>
            Seller bisa masuk dengan username atau email setelah akun disimpan.
          </p>
          {unlinked.length > 0 && (
            <label>
              Toko
              <select value={store} onChange={(e) => setStore(e.target.value)}>
                <option value="">Buat toko baru</option>
                {unlinked.map((s) => (
                  <option key={s} value={s}>
                    Aktifkan login {s}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Username
            <input
              key={store}
              defaultValue={store.toLowerCase().replaceAll(" ", "")}
              readOnly={!!store}
              name="name"
              required
              minLength={3}
              maxLength={33}
              placeholder="contoh_toko"
              autoComplete="off"
            />
          </label>
          <label>
            Email
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              placeholder="seller@example.com"
              autoComplete="off"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
            />
          </label>
          {error && <span role="alert">{error}</span>}
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current.close()}
            >
              Batal
            </button>
            <button className="ops-add" disabled={busy}>
              Simpan seller
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function AdminLayout({ d, tab, children, msg, chat, save, busy }) {
  const [show, setShow] = useState(false);
  const counts = {
    support: (d.tickets || []).filter(t => !t.closed && !t.messages.at(-1)?.admin).length,
    orders: d.rooms.filter((r) => !r.esc && awaitingSeller(r)).length,
    escrow: d.rooms.filter(releasable).length,
    withdraw: d.withdraw.filter((w) => w.status === "Menunggu").length,
    approval: d.products.filter((x) => x.status === "Pending").length,
    complaints: d.rooms.filter((r) => !r.esc && activeReport(r)).length,
    dispute: d.rooms.filter((r) => r.esc && activeReport(r)).length,
  };
  const page = adminPages[tab];
  const group = adminPages
    .slice(0, tab + 1)
    .filter((x) => x.group)
    .at(-1).group;
  return (
    <div
      className="ops"
      onKeyDown={(e) => {
        if (e.key === "Escape") setShow(false);
      }}
    >
      <div className="ops-rail">
        <div className="ops-brand">
          <Layers />
          <b>SilkPort</b>
          <span>Admin</span>
          <button
            aria-label="Menu admin"
            aria-controls="ops-links"
            aria-expanded={show}
            onClick={() => setShow(!show)}
          >
            {show ? <X /> : <Menu />}
          </button>
        </div>
        <div
          id="ops-links"
          role="navigation"
          aria-label="Dashboard admin"
          className={show ? "visible" : ""}
        >
          {adminPages.map(({ key, title, icon: Icon, group }, i) => (
            <React.Fragment key={key}>
              {group && <div className="ops-group">{group}</div>}
              <a
                aria-current={i === tab ? "page" : undefined}
                href={"#admin/" + key}
                onClick={() => setShow(false)}
              >
                <Icon />
                {title}
                {counts[key] > 0 && <b>{counts[key]}</b>}
              </a>
            </React.Fragment>
          ))}
          <a href="#discussion">
            <MessagesSquare /> Diskusi Publik
            {d.unreadDiscussion && <b>Baru</b>}
          </a>
          <a className="ops-exit" href="#home">
            Buka marketplace
            <ArrowUpRight />
          </a>
        </div>
      </div>
      <div className="ops-body">
        <div className="ops-bar">
          <span>{group}</span>
          <ChevronRight />
          {page.title}
          <div>
            <ShieldCheck />
            {username(d.user.name)}
            <button onClick={logout}>Keluar</button>
          </div>
        </div>
        <main>
          {chat ? (
            children
          ) : (
            <>
              <div className="ops-title">
                <h1>{page.title}</h1>
                {tab === 0 && (
                  <AddSeller
                    save={save}
                    busy={busy}
                    unlinked={d.unlinkedStores}
                  />
                )}
              </div>
              {page.key === "sellers" && !Object.hasOwn(d, "sellerBadges") && (
                <p role="alert" className="badge-version-note">
                  Backend yang aktif belum mendukung pengaturan badge. Jalankan ulang server SilkPort terbaru, lalu masuk kembali sebagai admin.
                </p>
              )}
              {page.key === "fees" ? (
                <div className="ops-fees">
                  <h2>Biaya transaksi</h2>
                  <p>
                    Perubahan berlaku untuk transaksi baru. Biaya platform
                    dihitung dari harga produk atau jasa.
                  </p>
                  {children}
                </div>
              ) : (
                children
              )}
            </>
          )}
        </main>
      </div>
      {msg && <output>{msg}</output>}
    </div>
  );
}

export function DecisionDialog({ decision, busy, close, submit }) {
  const dialog = React.useRef(null);
  const [failed, setFailed] = useState(false);
  React.useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      className="ops-create"
      ref={dialog}
      aria-labelledby="decision-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const reason = e.currentTarget.elements.reason.value.trim();
          if (await submit(reason)) close();
          else setFailed(true);
        }}
      >
        <h2 id="decision-title">{decision.title}</h2>
        <p>{decision.detail}</p>
        <label>
          {decision.status === "Revisi" ? "Catatan revisi" : "Alasan penolakan"}{" "}
          (opsional)
          <textarea
            name="reason"
            rows={4}
            maxLength={500}
            placeholder="Jelaskan keputusan atau hal yang perlu diperbaiki…"
          />
        </label>
        <p>Catatan akan ditampilkan kepada {decision.recipient}.</p>
        {failed && (
          <span role="alert">
            Keputusan belum tersimpan. Periksa status pengajuan dan coba lagi.
          </span>
        )}
        <div>
          <button type="button" disabled={busy} onClick={close}>
            Batal
          </button>
          <button className="ops-confirm" disabled={busy}>
            {decision.action}
          </button>
        </div>
      </form>
    </dialog>
  );
}

const rupiah = (n) => "Rp" + n.toLocaleString("id-ID");
function WorkSummary({ section, data }) {
  const total = (rows, key) => rupiah(rows.reduce((n, r) => n + r[key], 0));
  let values;
  if (section === "withdraw") {
    const pending = data.withdraw.filter((w) => w.status === "Menunggu");
    values = [
      ["Menunggu transfer", pending.length],
      ["Total perlu ditransfer", rupiah(pending.reduce((sum, w) => sum + transferAmount(w), 0))],
      [
        "Sudah ditransfer",
        data.withdraw.filter((w) => w.status === "Disetujui").length,
      ],
    ];
  } else if (section === "escrow" || section === "orders") {
    const escrow = section === "escrow";
    const orders = data.rooms.filter((r) => r.price && !!r.esc === escrow);
    const ongoing = orders.filter(
      (r) => !["Selesai", "Dibatalkan", "Dana dikembalikan"].includes(r.status),
    );
    values = escrow
      ? [
          ["Dana ditahan", total(ongoing, "price")],
          [
            "Buyer sudah konfirmasi",
            orders.filter((r) => r.status === "Menunggu rilis admin").length,
          ],
          ["Dispute aktif", orders.filter(activeReport).length],
        ]
      : [
          ["Pesanan berjalan", ongoing.length],
          [
            "Menunggu konfirmasi",
            ongoing.filter((r) => r.status === "Dikirim").length,
          ],
          ["Selesai", orders.filter((r) => r.status === "Selesai").length],
        ];
  } else if (section === "products") {
    const products = data.products;
    values = [
      ["Disetujui", products.filter((p) => p.status === "Approved").length],
      [
        "Stok habis",
        products.filter((p) => p.status === "Approved" && !p.stock).length,
      ],
      [
        "Menunggu tinjauan",
        products.filter((p) => p.status === "Pending").length,
      ],
    ];
  } else return null;
  return (
    <dl className="ops-summary" aria-label="Ringkasan keseluruhan">
      {values.map(([label, n]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{n}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FeeEditor({ data, save, busy }) {
  const [percent, change] = useState(String(data.platformPercent)),
    [esc, set] = useState(String(data.esc));
  const fee = transactionCost(100000, {platformPercent:Number(percent)}, false).platformFee;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(
          { fees: { platformPercent: Number(percent), esc: Number(esc) } },
          "Biaya diperbarui",
        );
      }}
    >
      <label>
        Biaya platform (%)
        <input
          required
          type="number"
          name="platform"
          min="0"
          max="100"
          step="0.01"
          value={percent}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <label>
        Biaya Rekber (Rp)
        <input
          required
          type="number"
          name="esc"
          min="0"
          max={maxAmount}
          value={esc}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {percent !== "" &&
        esc !== "" &&
        +esc >= 0 &&
        +esc <= maxAmount &&
        +percent >= 0 &&
        +percent <= 100 && (
          <div className="ops-example" aria-live="polite">
            <b>Contoh pembelian Rp100.000</b>
            <div>
              Biaya platform <span>{rupiah(fee)}</span>
            </div>
            <div>
              Total Langsung Bayar <strong>{rupiah(100000 + fee)}</strong>
            </div>
            <div>
              Total Rekber <strong>{rupiah(100000 + fee + Number(esc))}</strong>
            </div>
          </div>
        )}
      <button disabled={busy}>Simpan perubahan</button>
    </form>
  );
}

export function UserDirectory({ data, tab, save, busy, money }) {
  const dialog = React.useRef(null);
  const [target, select] = useState(null);
  const [mode, change] = useState("add");
  const [amount, edit] = useState("");
  const [reason, explain] = useState("");
  const [review, confirm] = useState(false);
  const [error, fail] = useState("");
  const users = data.directory || [];
  function open(user, operation) {
    select(user);
    change(operation);
    edit("");
    explain("");
    confirm(false);
    fail("");
    dialog.current.showModal();
  }
  const rows = users.map(u => {
    const suspended = data.blocked.includes(u.name);
    const buyer = u.role === "buyer";
    return [
      <div data-search={u.name + " @" + u.name.toLowerCase().replaceAll(" ", "") + " " + u.email}>
        <b>{username(u.name)}</b>
        <small>{u.email}</small>
        <small>{u.verified ? "Email terverifikasi" : "Email belum diverifikasi"}</small>
      </div>,
      buyer ? "Buyer" : "Seller",
      money(u.available),
      suspended ? "Nonaktif" : "Aktif",
      <div className="account-tools">
        <button onClick={() => open(u, "add")}>Kelola saldo</button>
        {buyer && (
          <button className={suspended ? "" : "ops-danger"}
            onClick={() => open(u, suspended ? "restore" : "suspend")}>
            {suspended ? "Aktifkan" : "Suspend"}
          </button>
        )}
      </div>,
    ];
  });
  const funds = mode === "add" || mode === "set";
  const title = funds ? "Koreksi saldo" : mode === "suspend" ? "Suspend buyer" : "Aktifkan buyer";
  const value = Number(amount);
  const after = mode === "add" ? target?.available + value : value;
  const current = users.find(u => u.name === target?.name);
  const stale = target && (!current || (funds
    ? current.available !== target.available
    : data.blocked.includes(target.name) !== (mode === "restore")));
  async function submit(event) {
    event.preventDefault();
    if (busy || stale) return;
    if (!reason.trim()) return fail("Tulis alasan tindakan ini.");
    if (funds && (!/^\d+$/.test(amount) || value > maxAmount || !Number.isSafeInteger(after) ||
      after === target.available)) return fail("Periksa nominal. Saldo akhir harus berbeda.");
    fail("");
    if (!review) return confirm(true);
    const details = { account: target.name, reason: reason.trim() };
    const patch = funds
      ? { adjustBalance: { ...details, mode, value, expected: target.available } }
      : { buyerStatus: { ...details, suspend: mode === "suspend" } };
    if (await save(patch, title + " berhasil untuk " + target.name, null, fail))
      dialog.current?.close();
  }
  return (
    <>
      <AdminTable headers={["Pengguna", "Peran", "Saldo tersedia", "Status", "Aksi"]}
        rows={rows} tab={tab} data={data} />
      <dialog className="ops-create account-dialog" ref={dialog}
        aria-label={title} onCancel={e => { if (busy) e.preventDefault(); }}>
        {target && (
          <form onSubmit={submit}>
            <h2>{title}</h2>
            <p><b>{username(target.name)}</b> · {target.role === "buyer" ? "Buyer" : "Seller"}<br />{target.email}</p>
            {funds ? (
              <>
                <p>Khusus kondisi darurat. {target.role === "seller" &&
                  "Koreksi hanya berlaku untuk saldo yang bisa ditarik. Dana tertahan tidak berubah."}</p>
                {!review && <>
                  <label>Jenis koreksi
                    <select value={mode} onChange={e => { change(e.target.value); edit(""); fail(""); }}>
                      <option value="add">Tambah saldo</option>
                      <option value="set">Atur saldo akhir</option>
                    </select>
                  </label>
                  <label>{mode === "add" ? "Nominal tambahan (Rp)" : "Saldo akhir (Rp)"}
                    <input type="text" required inputMode="numeric" maxLength={13}
                      value={amount} onChange={e => edit(e.target.value)} />
                  </label>
                </>}
                <dl>
                  <dt>Saldo saat ini</dt><dd>{money(target.available)}</dd>
                  <dt>Saldo setelah koreksi</dt><dd>{amount && /^\d+$/.test(amount) && value <= maxAmount ? money(after) : "—"}</dd>
                </dl>
              </>
            ) : <p>{mode === "suspend" ?
              "Semua sesi buyer akan berakhir. Pesanan dan saldo tetap tersimpan." :
              "Buyer dapat masuk kembali dengan akun ini."}</p>}
            {review ? <p><b>Alasan</b><br />{reason}</p> :
              <label>Alasan tindakan
                <textarea required rows={3} maxLength={300} value={reason}
                  onChange={e => explain(e.target.value)} />
              </label>}
            <p>Identitas admin dan alasan dicatat di audit log.</p>
            {(stale || error) && <p role="alert">{stale ? "Data berubah. Tutup dan periksa ulang akun." : error}</p>}
            <div>
              <button type="button" disabled={busy} onClick={() => dialog.current.close()}>Batal</button>
              {review && <button type="button" disabled={busy} onClick={() => confirm(false)}>Ubah</button>}
              <button className="ops-add" disabled={busy || stale}>{review ? "Konfirmasi" : "Periksa"}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

export function AdminTable({ headers, rows, tab, data }) {
  const [role, setRole] = useState("");
  const [payment, setPayment] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [reverse, setReverse] = useState(false);
  const idx = headers.indexOf("Status");
  const options = [...new Set(rows.map((r) => r[idx]))];
  const active = tab === 0 || options.includes(status) ? status : "";
  const matches = rows.filter(
    (r) =>
      (!role || r[1] === role) &&
      (!payment || r[0].props?.["data-payment"] === payment) &&
      (!active || r[idx] === active) &&
      r
        .map(
          (x) => x?.props?.["data-search"] ?? (typeof x === "object" ? "" : x),
        )
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (reverse) matches.reverse();
  const size = 8;
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const current = Math.min(page, pages - 1);
  const start = current * size;
  const meta = adminPages[tab];
  if (!rows.length) {
    const Icon = meta.icon;
    const dest =
      meta.key === "approval"
        ? ["products", "Lihat produk"]
        : ["dispute", "complaints"].includes(meta.key)
          ? ["rooms", "Buka Chat Order"]
          : null;
    return (
      <div className="ops-table">
        <div className="ops-empty">
          <Icon />
          <b>{meta.empty || "Belum ada data."}</b>
          {dest && (
            <a href={"#admin/" + dest[0]}>
              {dest[1]} <ArrowUpRight />
            </a>
          )}
        </div>
      </div>
    );
  }
  return (
    <>
      <WorkSummary section={meta.key} data={data} />
      {tab === 0 && (
        <div className="ops-metrics">
          {["", "Aktif", "Nonaktif"].map((value) => (
            <button
              key={value}
              aria-pressed={active === value}
              onClick={() => {
                setStatus(value);
                setPage(0);
                setQuery("");
              }}
            >
              {value || "Semua seller"}
              <strong>
                {rows.filter((r) => !value || r[idx] === value).length}
              </strong>
            </button>
          ))}
        </div>
      )}
      <div className="ops-table">
        <div className="ops-tools">
          <label>
            <Search />
            <input
              type="search"
              value={query}
              aria-label="Cari data"
              placeholder={"Cari " + meta.hint}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          {meta.key === "users" && (
            <select aria-label="Filter peran" value={role}
              onChange={e => { setRole(e.target.value); setPage(0); }}>
              <option value="">Semua peran</option>
              <option>Buyer</option>
              <option>Seller</option>
            </select>
          )}
          {meta.key === "rooms" && (
            <select
              aria-label="Jenis transaksi"
              value={payment}
              onChange={(e) => {
                setPayment(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Semua transaksi</option>
              <option>Rekber</option>
              <option>Langsung Bayar</option>
            </select>
          )}
          {idx >= 0 && tab !== 0 && options.length > 1 && (
            <select
              aria-label="Filter status"
              value={active}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Semua status</option>
              {options.map((option) => (
                <option key={option} value={option}>{statusLabel(option)}</option>
              ))}
            </select>
          )}
          {meta.key === "audit" && (
            <button
              onClick={() => {
                setReverse(!reverse);
                setPage(0);
              }}
            >
              <ArrowDownUp />
              {reverse ? "Terlama" : "Terbaru"}
            </button>
          )}
        </div>
        <table aria-label={meta.title}>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matches.slice(start, start + size).map((r, i) => (
              <tr
                key={[
                  tab,
                  query,
                  active,
                  current,
                  i,
                  r[0]?.props?.["data-search"],
                ].join("-")}
              >
                {r.map((x, j) => (
                  <td key={j} data-label={headers[j]}>
                    {j === idx ? (
                      <span className="ops-status" data-state={x}>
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
        {!matches.length && (
          <div className="ops-empty">
            <Inbox />
            {query || active || payment || role
              ? "Tidak ada hasil yang cocok."
              : meta.empty || "Belum ada data."}
            {(query || active || payment || role) && (
              <button
                onClick={() => {
                  setQuery("");
                  setStatus("");
                  setPayment("");
                  setRole("");
                  setPage(0);
                }}
              >
                Hapus filter
              </button>
            )}
          </div>
        )}
        {matches.length > 0 && (
          <div className="ops-pager">
            <span>
              {start + 1}–{Math.min(start + size, matches.length)} dari{" "}
              {matches.length}
            </span>
            {pages > 1 && (
              <>
                <button
                  aria-label="Sebelumnya"
                  disabled={!current}
                  onClick={() => setPage(current - 1)}
                >
                  <ChevronLeft />
                </button>
                {current + 1} / {pages}
                <button
                  aria-label="Berikutnya"
                  disabled={current + 1 >= pages}
                  onClick={() => setPage(current + 1)}
                >
                  <ChevronRight />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
