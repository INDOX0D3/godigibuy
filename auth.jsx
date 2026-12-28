import React, { useEffect, useState } from "react";
import { ArrowLeft, LockKeyhole, Eye, EyeOff, MailCheck, RotateCw } from "lucide-react";
export function Brand({home}) {
  return (
          <a href="#home" className="logo" onClick={home}>
            <svg viewBox="0 0 40 40">
              <path
                fill="#111c28"
                d="M20 1 37 10 29 15 20 10 12 15 36 27 20 37 3 28 11 23 20 28 22 27 2 17 2 11Z"
              />
              <path
                fill="#c9a66b"
                d="M37 13 37 23 20 15 25 12 29 18Z M3 32 16 39 3 38Z"
              />
            </svg>
            SilkPort<span>Market</span>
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
        <h1 className="page-title">{register ? "Buat akun" : "Masuk ke akun"}</h1>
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
