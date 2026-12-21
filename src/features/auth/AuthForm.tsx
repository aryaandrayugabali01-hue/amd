"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect,useState, type FormEvent } from "react";

type AuthMode = "login" | "register";

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isRegister = mode === "register";

  useEffect(()=>{
    const code=new URLSearchParams(window.location.search).get("error");
    const messages:Record<string,string>={
      google_not_configured:"Google login belum dikonfigurasi di server.",
      google_cancelled:"Proses login Google dibatalkan.",
      google_state_invalid:"Sesi Google tidak valid. Silakan ulangi.",
      google_token_exchange_failed:"Google tidak dapat menyelesaikan proses login.",
      google_identity_invalid:"Identitas Google tidak dapat diverifikasi.",
      account_disabled:"Akun ini sedang dinonaktifkan. Hubungi admin.",
      google_auth_failed:"Login Google gagal. Silakan coba kembali.",
      admin_required:"Panel admin hanya dapat dibuka oleh akun admin."
    };
    if(code&&messages[code])setError(messages[code]);
  },[]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          ...(isRegister ? { displayName } : {}),
          email,
          password,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(typeof payload.error === "string" ? payload.error : "Permintaan gagal.");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi dan konfigurasi backend.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-brand">
        <div className="brand-mark">AQ</div>
        <div className="brand-copy">
          <strong>AMD Quantum</strong>
          <span>INVESTMENT MARKETPLACE</span>
        </div>
      </div>

      <section className="auth-card">
        <p className="eyebrow">{isRegister ? "BUAT AKUN" : "SELAMAT DATANG KEMBALI"}</p>
        <h1>{isRegister ? "Buat akun investor" : "Masuk ke AMD Quantum"}</h1>
        <p className="auth-intro">
          {isRegister
            ? "Daftar untuk melihat produk, valuasi, dan mengelola portofolio Anda."
            : "Masuk untuk melihat portofolio, subscription, dan aktivitas akun Anda."}
        </p>

        <a className="google-auth-button" href="/api/auth/google">
          <span className="google-g-mark" aria-hidden="true">G</span>
          {isRegister ? "Daftar dengan Google" : "Masuk dengan Google"}
        </a>
        <div className="auth-divider"><span>atau dengan email</span></div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister && (
            <label className="form-field">
              <span>Nama lengkap</span>
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="name"
                minLength={2}
                maxLength={100}
                required
                placeholder="Nama Anda"
              />
            </label>
          )}

          <label className="form-field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={254}
              required
              placeholder="nama@email.com"
            />
          </label>

          <label className="form-field">
            <span>Kata sandi</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isRegister ? "new-password" : "current-password"}
              minLength={isRegister ? 12 : 1}
              maxLength={128}
              required
              placeholder={isRegister ? "Minimal 12 karakter" : "Masukkan kata sandi"}
            />
            {isRegister && <small>Gunakan minimal 12 karakter.</small>}
          </label>

          {error && <p className="form-error" role="alert">{error}</p>}

          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? "Memproses..." : isRegister ? "Buat akun" : "Masuk"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister ? "Sudah memiliki akun?" : "Belum memiliki akun?"}{" "}
          <Link href={isRegister ? "/masuk" : "/daftar"}>
            {isRegister ? "Masuk" : "Daftar"}
          </Link>
        </p>
      </section>

      <p className="auth-footnote">
        Identitas Google diverifikasi di server sebelum akun dibuat atau dihubungkan.
      </p>
    </div>
  );
}
