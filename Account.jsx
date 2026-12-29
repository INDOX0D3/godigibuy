import React, { useState, useEffect } from "react";
import { ArrowLeft, CheckCircle, Mail, Eye, EyeOff, ChevronDown, Search, Inbox, Send } from "lucide-react";
import { Brand } from "./auth.jsx";
import { username } from "./accounts.js";

function Secret({ name, label }) {
  const [visible, show] = useState(false);
  return <label>{label}
    <div className="secret-input">
      <input type={visible ? "text" : "password"} name={name} required
        minLength={name === "current" ? 1 : 8} maxLength={128}
        autoComplete={name === "current" ? "current-password" : "new-password"} />
      <button type="button" aria-label={(visible ? "Sembunyikan " : "Tampilkan ") + label.toLowerCase()}
        onClick={() => show(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
    </div>
  </label>;
}
function PasswordFields({ current }) {
  return <>
    {current && <Secret name="current" label="Kata sandi saat ini" />}
    <Secret name="password" label="Kata sandi baru" />
    <Secret name="repeat" label="Ulangi kata sandi baru" />
  </>;
}

export function Account({ path, token, data, post, refresh, admin = false }) {
  const [error, fail] = useState("");
  const [message, note] = useState("");
  const [busy, lock] = useState(false);
  const [done, finish] = useState(false);
  const [passwordAction, setPasswordAction] = useState(false);
  const user = data.user;
  const [alerts, toggle] = useState(!!user?.alerts);
  useEffect(() => { toggle(!!user?.alerts); }, [user?.alerts]);
  const local = data.localMail;
  const forgot = path === "forgot";
  const verify = path === "verify";
  const settings = path === "account";
  const home = user?.role === "seller" ? "#seller" : user?.role === "admin" ? "#admin" : "#home";
  useEffect(() => {
    if (!verify) return;
    let active = true;
    post({ token }, "/api/verify").then(() => {
      if (!active) return;
      note("Email berhasil diverifikasi.");
      refresh();
    }).catch(e => { if (active) fail(e.message); });
    return () => { active = false; };
  }, [token, verify]);
  async function run(endpoint, payload, success) {
    if (busy) return;
    setPasswordAction(endpoint === "password");
    lock(true); fail(""); note("");
    try {
      await post(payload, "/api/" + endpoint);
      if (["reset", "password"].includes(endpoint)) {
        location.replace("/#login");
        location.reload();
        return;
      }
      if (forgot) finish(true);
      note(success);
      await refresh();
    } catch (e) {
      if (endpoint === "alerts") toggle(!!user?.alerts);
      fail(e.message);
    }
    finally { lock(false); }
  }
  function submit(e) {
    e.preventDefault();
    note("");
    setPasswordAction(settings);
    const { email, password, repeat, current } = Object.fromEntries(new FormData(e.currentTarget));
    if (forgot) return run("forgot", { email }, "Jika email terdaftar, tautan reset berlaku selama 30 menit. Periksa kotak masuk.");
    if (repeat !== password) return fail("Konfirmasi kata sandi belum sama.");
    if (password.trim().length < 8) return fail("Gunakan minimal 8 karakter.");
    run(settings ? "password" : "reset", settings ? { current, password } : { token, password });
  }
  const feedback = <>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </>;
  const localNote = local && <p className="local-note">Mode lokal · Email masuk ke kotak uji di server.</p>;
  const passwordForm = <form className="security-fields" onSubmit={submit}>
    {settings && <h3>Ganti kata sandi</h3>}
    <PasswordFields current={settings} />
    <p>Gunakan minimal 8 karakter. Setelah kata sandi berubah, masuk kembali di semua perangkat.</p>
    {(passwordAction || !settings) && feedback}
    <button className="active" disabled={busy}>Simpan kata sandi baru</button>
  </form>;
  if (!settings) return <div className="panel account-page access-card">
    {!done && <a href={forgot && !user ? "#login" : home}><ArrowLeft /> {forgot && !user ? "Kembali ke login" : "Kembali"}</a>}
    <Brand />
    <h1 className="page-title">{verify ? "Verifikasi email" : forgot ? "Lupa kata sandi" : "Atur ulang kata sandi"}</h1>
    {verify ? <>
      {!message && !error && <p>Memeriksa tautan…</p>}
      {feedback}
      <a className="account-cta" href={error ? "#account" : home}>{error ? "Buka pengaturan akun" : "Lanjutkan"}</a>
    </> : forgot ? <>
      {!done && <p>Masukkan email akunmu untuk menerima tautan reset kata sandi.</p>}
      {feedback}
      {!done && <form onSubmit={submit}>
        <label>Email<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
        <button className="active" disabled={busy}>Kirim tautan reset</button>
      </form>}
      {localNote}
      {done && <a href={user ? home : "#login"} className="account-cta">{user ? "Kembali" : "Masuk ke akun"}</a>}
    </> : <>
      {passwordForm}
      {error && <a href="#forgot">Minta tautan baru</a>}
    </>}
  </div>;
  return <div className="account-page account-layout">
    {!admin && <h1 className="page-title">Pengaturan akun</h1>}
    {user?.email && <div className="panel profile-settings">
      <div className="profile-band">
        <span aria-hidden="true">{user.name[0].toUpperCase()}</span>
        <div><h3>{username(user.name)}</h3><p>{user.email}</p></div>
      </div>
      <div className="profile-setting">
        {user.verified ? <h3 className="verified"><CheckCircle /> Email terverifikasi</h3> :
          <>
            <h3>Verifikasi email</h3>
            <p>Verifikasi opsional. Kamu tetap bisa menggunakan akun ini.</p>
            <button disabled={busy} onClick={() => run("resend", {}, "Tautan verifikasi baru berlaku 24 jam.")}>
              <Mail /> Kirim ulang tautan
            </button>
          </>}
      </div>
      <div className="profile-setting">
        <label className="alert-toggle">Notifikasi email
          <input type="checkbox" role="switch" checked={alerts} disabled={busy}
            onChange={e => {
              toggle(e.target.checked);
              run("alerts", { enabled: e.target.checked }, "Preferensi email disimpan.");
            }} />
        </label>
        <p>Chat pribadi, pesanan, saldo dan tiket bantuan. Notifikasi Diskusi Publik hanya muncul di website.</p>
        {!user.verified && <p>Verifikasi email untuk menerima detail dan tautan langsung.</p>}
        {!passwordAction && feedback}
        {localNote}
      </div>
    </div>}
    <div className="panel password-panel">{passwordForm}</div>
  </div>;
}

export function Support({ applying=false, data, save, busy, admin = false }) {
  const [error, fail] = useState("");
  const [search, filter] = useState("");
  const [openOnly, limit] = useState(admin);
  const tickets = (data.tickets || []).filter(t =>
    (!openOnly || !t.closed) && [t.subject, username(t.owner), t.owner, t.id].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a,b) => b.updated - a.updated);
  async function send(event, id) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    if (!fields.text.trim() || (!id && !fields.subject.trim())) return fail("Lengkapi kolom yang diperlukan.");
    fail("");
    if (await save({ ticket: { ...fields, id } }, "Tiket diperbarui", null, fail)) form.reset();
  }
  return <div className="account-page help-page">
    {!admin && <>
      <h1 className="page-title">Tiket bantuan</h1>
      <div className="panel ticket-create">
        <h3>{applying?"Daftar sebagai seller":"Buat tiket baru"}</h3>
        {applying && <p>Admin akan memeriksa pengajuan dan menghubungi kamu lewat tiket ini. Akun seller dibuat terpisah setelah disetujui.</p>}
        <p>Untuk masalah pesanan, ajukan Komplain atau Dispute di <a href="#chat/order">chat pesanan</a> sebelum batas waktunya.</p>
        <form onSubmit={e => send(e)}>
          <label>Subjek<input required readOnly={applying} defaultValue={applying?"Pendaftaran seller":""} name="subject" placeholder="Ringkasan kendala" maxLength={100} /></label>
          <label>{applying?"Rencana toko":"Detail kendala"}<textarea rows={4} name="text" placeholder={applying?"Username toko, produk yang dijual dan cara pengiriman":"Ceritakan apa yang terjadi"} required maxLength={2000} /></label>
          <p>Jangan sertakan kata sandi atau nomor rekening.</p>
          <button disabled={busy} className="active">{applying?"Kirim pengajuan":"Buat tiket"}</button>
        </form>
      </div>
    </>}
    <div className="panel ticket-list">
      {!admin && <h3>Riwayat tiket</h3>}
      {error && <p role="alert">{error}</p>}
      <div className="ticket-filter">
        <label><Search /><input type="search" aria-label="Cari tiket" placeholder={admin ? "Cari tiket atau pengguna" : "Cari tiket"} value={search} onChange={e => filter(e.target.value)} /></label>
        <label><input type="checkbox" checked={openOnly} onChange={e => limit(e.target.checked)} />Hanya terbuka</label>
      </div>
      {!tickets.length && <div className="ticket-empty">
        <Inbox />
        <b>{!data.tickets?.length ? "Belum ada tiket" : "Tiket tidak ditemukan"}</b>
        {!data.tickets?.length ? <p>{admin ? "Tiket pengguna akan muncul di sini." : "Balasan admin akan muncul di sini."}</p> :
          <button onClick={() => {filter("");limit(false);}}>Tampilkan semua tiket</button>}
      </div>}
      {tickets.map(t => <details key={t.id}>
        <summary>
          <div><b>{t.subject}</b>
            <time dateTime={new Date(t.updated).toISOString()}>
              {admin && username(t.owner) + " · "}{new Date(t.updated).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"})}
            </time>
          </div>
          <span data-state={t.closed ? "closed" : t.messages.at(-1)?.admin ? "answered" : "waiting"}>{t.closed ? "Ditutup" : t.messages.at(-1)?.admin ? "Dijawab" : "Menunggu admin"}</span>
          <ChevronDown />
        </summary>
        <div className="ticket-thread">
          {t.messages.map((m,i) => <div className="support-entry" data-staff={m.admin} key={i}>
            <div><b>{m.admin ? "Admin GoDigiBuy" : username(t.owner)}</b>
              <time>{new Date(m.t).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"})}</time></div>
            <p>{m.text}</p>
          </div>)}
          {!t.closed && <form onSubmit={e => send(e, t.id)}>
            <label>Balasan<textarea rows={2} name="text" required maxLength={2000} /></label>
            <div className="ticket-actions">
              {admin && <button disabled={busy} type="button" onClick={() => {
                if (confirm("Tutup tiket ini? Pengguna tidak bisa membalas lagi.")) save({ ticket: { id: t.id, close: true } }, "Tiket ditutup");
              }}>Tutup tiket</button>}
              <button disabled={busy} className="active"><Send />Kirim balasan</button>
            </div>
          </form>}
        </div>
      </details>)}
    </div>
  </div>;
}

export function Policy({ privacy }) {
  return <div className="account-page policy-page panel">
    <div className="policy-links">
      <a href="#terms" aria-current={!privacy ? "page" : undefined}>Ketentuan layanan</a>
      <a href="#privacy" aria-current={privacy ? "page" : undefined}>Privasi</a>
    </div>
    <h1 className="page-title">{privacy ? "Kebijakan privasi" : "Ketentuan layanan"}</h1>
    <p className="local-note">Draf versi lokal. Gunakan data uji dan jangan lakukan transfer uang asli.</p>
    {privacy ? <>
      <h3>Data akun dan transaksi</h3>
      <p>GoDigiBuy menyimpan username, email, hash kata sandi, riwayat pesanan, saldo, chat, lampiran dan tiket bantuan. Rekening seller digunakan untuk penarikan manual. Data tersimpan di database server lokal.</p>
      <h3>Siapa yang bisa melihatnya?</h3>
      <p>Diskusi publik terlihat oleh pengguna yang masuk. Admin dapat memantau chat pesanan, menangani tiket dan melihat data akun serta rekening tujuan withdraw. Username pengulas disamarkan.</p>
      <h3>Penyimpanan pesan dan email</h3>
      <p>Pesan publik dihapus setelah 7 hari dan chat umum setelah 14 hari. Riwayat pesanan tetap disimpan. Email digunakan untuk verifikasi, reset kata sandi dan notifikasi yang bisa dinonaktifkan di pengaturan akun.</p>
    </> : <>
      <h3>Akun dan pembelian</h3>
      <p>Verifikasi email bersifat opsional. Jaga kata sandi dan periksa deskripsi, variasi, garansi, ketentuan serta total pembayaran sebelum membeli.</p>
      <h3>Langsung Bayar</h3>
      <p>Dana tersedia bagi seller saat pembeli mengonfirmasi atau 72 jam setelah pengiriman. Komplain dapat diajukan dalam 7 hari sejak pengiriman untuk ditindaklanjuti admin.</p>
      <h3>Rekber dan pengembalian dana</h3>
      <p>Dana ditahan sampai admin merilisnya. Dispute tersedia mulai 30 menit hingga 30 hari sejak pengiriman. Pembatalan dan refund yang disetujui dikreditkan ke saldo pembeli.</p>
    </>}
    <a href="#support">Hubungi admin melalui tiket bantuan</a>
  </div>;
}
