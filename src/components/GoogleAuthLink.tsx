type GoogleAuthLinkProps = {
  className: string;
  label?: string;
};

function GoogleMark() {
  return (
    <svg
      className="google-auth-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
    >
      <path fill="#4285F4" d="M23.49 12.27c0-.78-.07-1.53-.2-2.25H12v4.26h6.47c-.28 1.37-1.07 2.53-2.28 3.31v2.77h3.68c2.16-1.99 3.62-4.92 3.62-8.09z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.68-2.77c-1.07.72-2.43 1.15-4.27 1.15-3.28 0-6.06-2.21-7.05-5.18H1.15v2.87C3.18 21.26 7.21 24 12 24z" />
      <path fill="#FBBC05" d="M4.95 14.3c-.24-.72-.38-1.49-.38-2.3s.14-1.58.38-2.3V6.83H1.15A11.96 11.96 0 0 0 0 12c0 1.87.43 3.64 1.15 5.17l3.8-2.87z" />
      <path fill="#EA4335" d="M12 4.77c1.77 0 3.36.61 4.61 1.8l3.45-3.45C17.96 1.14 15.24 0 12 0 7.21 0 3.18 2.74 1.15 6.83l3.8 2.87C5.94 6.98 8.72 4.77 12 4.77z" />
    </svg>
  );
}

export function GoogleAuthLink({
  className,
  label = "Masuk / daftar dengan Google",
}: GoogleAuthLinkProps) {
  return (
    <a href="/api/auth/google" className={`${className} google-auth-link`}>
      <GoogleMark />
      <span>{label}</span>
    </a>
  );
}
