import React, { useState } from "react";
import { ArrowLeft, LockKeyhole, Eye, EyeOff } from "lucide-react";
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
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <main className="auth-screen">
      <div className="panel">
        <a href="#home">
          <ArrowLeft /> Kembali ke katalog
        </a>
        <Brand />
        <h2>{register ? "Buat akun" : "Masuk ke akun"}</h2>
        <form
          key={String(register)}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              const user = await post(
                Object.fromEntries(new FormData(e.currentTarget)),
                register ? "/api/register" : "/api/login",
              );
              const next =
                register ? "home" : /^room\/\d+$/.test(route) ? route : user.role === "admin"
                  ? "admin"
                  : user.role === "seller"
                    ? ["support", "account", "seller/withdraw"].includes(route) ? route : "seller"
                    : /^login\/(store|product)\/\d+(\/\d+)?$/.test(route)
                      ? route.slice(6)
                      : /^(product|checkout|favorites|wallet|discussion|chat|orders|rekber|support|account|room)(\/|$)/.test(
                            route,
                          )
                        ? route
                        : "home";
              if (register) {
                try { sessionStorage.setItem("silkport-welcome", user.name); } catch {}
              }
              location.replace("/#" + next);
              location.reload();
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
              <p>Gunakan minimal 8 karakter. Verifikasi email lewat tautan bersifat opsional.</p>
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
