import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, LockKeyhole, Eye, EyeOff, MailCheck, RotateCw } from "lucide-react";
import { wordmark } from "./wordmark.js";
export function BrandIcon() {
  return (
    <svg className="brand-icon" viewBox="0 0 685 687" aria-hidden="true">
      <rect width="685" height="687" rx="140" fill="#03112E" />
      <g transform="translate(-624 -500)"><path fill="#fff" d="M1130 698A218.5 218.5 0 1 0 849 1027L910 965A133 133 0 1 1 1070 758Z"/>
      <path className="brand-arrow" fill="#F5B82E" d="M900 1052L1052 899H926L1003 821H1183V1055H1106V958L1007 1057Q954 1068 900 1052Z"/></g>
    </svg>
  );
}
// Jalur terbang panah: lewat atas tulisan, putar di ujung kanan, balik lewat bawah.
// Animasi hanya sekali tiap halaman dibuka atau di-refresh.
let introPlayed = false;
function useFlight() {
  const link = useRef(null);
  useLayoutEffect(() => {
    const el = link.current;
    if (introPlayed || !el.closest(".market-header, .auth-screen")) return;
    const finish = (event) => {
      if (event.animationName !== "brand-flight") return;
      introPlayed = true;
      delete el.dataset.fly;
    };
    const update = () => {
      const [icon, flyer, word] = el.children;
      const x = icon.getBoundingClientRect().left - el.getBoundingClientRect().left;
      const y = icon.getBoundingClientRect().top - el.getBoundingClientRect().top;
      const size = icon.getBoundingClientRect().width;
      if (!size) return;
      const px = x + size * 0.61, py = y + size * 0.646;
      const right = word.getBoundingClientRect().right - el.getBoundingClientRect().left;
      // Lintasan menempel ke tulisan.
      const box = word.getBoundingClientRect(), base = el.getBoundingClientRect().top;
      const top = box.top - base - 6, bottom = box.bottom - base + 6;
      flyer.style.width = (size * 283) / 685 + "px";
      flyer.style.height = (size * 247) / 685 + "px";
      // Tiap sambungan searah dengan garis sebelumnya supaya tidak patah.
      const turn = ((bottom - top) * 2) / 3, end = right - 7;
      flyer.style.offsetPath = `path("M${px} ${py} C${px + 6} ${py - 6} ${px + 10} ${top} ${px + 28} ${top} L${end} ${top} C${end + turn} ${top} ${end + turn} ${bottom} ${end} ${bottom} L${px + 22} ${bottom} C${x + 2} ${bottom} ${px - 14} ${py + 14} ${px} ${py}")`;
      if (!introPlayed) el.dataset.fly = "";
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("animationend", finish);
    return () => {
      observer.disconnect();
      el.removeEventListener("animationend", finish);
      // Pindah halaman saat animasi berjalan juga dihitung sudah main.
      if (el.dataset.fly !== undefined) introPlayed = true;
    };
  }, []);
  return link;
}
export function Brand({home}) {
  const link = useFlight();
  return (
    <a ref={link} href="#home" className="logo" onClick={home} aria-label="godigibuy.com, beranda">
      <BrandIcon />
      <svg className="brand-flyer" viewBox="900 821 283 247" aria-hidden="true">
        <path transform="translate(0 0)" fill="#F5B82E" d="M900 1052L1052 899H926L1003 821H1183V1055H1106V958L1007 1057Q954 1068 900 1052Z" />
      </svg>
      <svg className="wordmark" viewBox={wordmark.viewBox} aria-hidden="true">
        <path fill="currentColor" fillRule="evenodd" d={wordmark.ink} />
        <path fill="#F5B82E" fillRule="evenodd" d={wordmark.gold} />
      </svg>
    </a>
  );
}
export async function logout() {
  const res = await fetch("/api/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (res.ok) location.replace("/#login");
  location.reload();
}
export function Auth({ post, route }) {
  const [register, setRegister] = useState(route === "register");
  const [pending, setPending] = useState(null);
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  function finishLogin(user, isRegister) {
    const next = isRegister
      ? "home"
      : /^room\/\d+$/.test(route)
        ? route
        : user.role === "admin"
          ? "admin"
          : user.role === "seller"
            ? ["support", "account", "seller/withdraw"].includes(route)
              ? route
              : "seller"
            : /^login\/(store|product)\/\d+(\/\d+)?$/.test(route)
              ? route.slice(6)
              : /^(product|checkout|favorites|wallet|discussion|chat|orders|rekber|support|account|room)(\/|$)/.test(
                    route,
                  )
                ? route
                : "home";
    if (isRegister) {
      try {
        sessionStorage.setItem("silkport-welcome", user.name);
      } catch {}
    }
    location.replace("/#" + next);
    location.reload();
  }
  if (pending) {
    return (
      <main className="auth-screen">
        <div className="panel otp-card">
          <a href="#home">
            <ArrowLeft /> Kembali ke katalog
          </a>
          <Brand />
          <h1 className="page-title">Verifikasi kode OTP</h1>
          <p className="otp-desc">
            Kami telah mengirim kode OTP 6 digit ke{" "}
            <strong>{pending.email}</strong>. Kode berlaku 10 menit.
          </p>
          {pending.local && (
            <p className="otp-local">
              Mode lokal · Kode OTP tersimpan di antrean uji server.
            </p>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              if (!/^\d{6}$/.test(otp)) {
                setError("Masukkan 6 digit angka kode OTP.");
                return;
              }
              setBusy(true);
              setError("");
              setNotice("");
              try {
                const user = await post(
                  { email: pending.email, code: otp },
                  "/api/register/verify",
                );
                finishLogin(user, true);
              } catch (err) {
                setError(err.message);
                setBusy(false);
              }
            }}
          >
            <label>
              Kode OTP (6 digit)
              <input
                className="otp-input"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                autoFocus
                required
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </label>
            {notice && <div role="status" className="otp-status">{notice}</div>}
            {error && <div role="alert">{error}</div>}
            <button className="active" disabled={busy || otp.length !== 6}>
              <MailCheck />
              Verifikasi & Aktifkan Akun
            </button>
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={async () => {
                setBusy(true);
                setError("");
                setNotice("");
                try {
                  const res = await post(
                    { email: pending.email },
                    "/api/register/resend",
                  );
                  setCooldown(res.resendIn || 60);
                  setOtp("");
                  setNotice("Kode OTP baru telah dikirim ke email kamu.");
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <RotateCw />
              {cooldown > 0
                ? `Kirim ulang kode (${cooldown}d)`
                : "Kirim ulang kode OTP"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPending(null);
                setOtp("");
                setError("");
                setNotice("");
              }}
            >
              Ganti email atau daftar ulang
            </button>
          </form>
        </div>
      </main>
    );
  }
  return (
    <main className="auth-screen">
      <div className="panel">
        <a href="#home">
          <ArrowLeft /> Kembali ke katalog
        </a>
        <Brand />
        <h1 key={"title-" + register} className="page-title">{register ? "Buat akun" : "Masuk ke akun"}</h1>
        <form
          key={String(register)}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            setNotice("");
            try {
              const result = await post(
                Object.fromEntries(new FormData(e.currentTarget)),
                register ? "/api/register" : "/api/login",
              );
              if (register && result.pending) {
                setPending(result);
                setOtp("");
                setCooldown(result.resendIn || 60);
                setBusy(false);
                return;
              }
              finishLogin(result, register);
            } catch (e) {
              setError(e.message);
              setBusy(false);
            }
          }}
        >
          <label>
            {register ? "Username" : "Username atau email"}
            <input
              autoComplete="username"
              name="name"
              required
              maxLength={register ? 32 : 254}
            />
          </label>
          {register && (
            <label>
              Email
              <input name="email" type="email" required autoComplete="email" />
            </label>
          )}
          <label>
            Kata sandi
            <div>
              <input
                required
                name="password"
                type={visible ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                minLength={register ? 8 : 1}
                maxLength={128}
              />
              <button
                type="button"
                aria-label={
                  visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                }
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {register && (
            <div>
              <p>Gunakan minimal 8 karakter. Kode OTP 6 digit akan dikirim ke email untuk mengaktifkan akun.</p>
              <a href="#terms">Ketentuan layanan</a>
              <a href="#privacy">Privasi</a>
            </div>
          )}
          {!register && <a href="#forgot">Lupa kata sandi?</a>}
          {error && <div role="alert">{error}</div>}
          <button className="active" disabled={busy}>
            <LockKeyhole />
            {register ? "Daftar" : "Masuk"}
          </button>
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              setVisible(false);
              setRegister(!register);
            }}
          >
            {register ? "Sudah punya akun? Masuk" : "Daftar akun"}
          </button>
        </form>
      </div>
    </main>
  );
}
