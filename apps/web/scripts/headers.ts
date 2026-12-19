/**
 * The Cloudflare Pages `_headers` file, built from the build-time env. Pure, so it is unit-tested.
 * With `strict` (a Cloudflare Pages build), a missing API or Supabase URL fails the build instead
 * of silently emitting a CSP that blocks every request.
 */
export type HeaderEnv = {
  VITE_API_URL?: string | undefined;
  VITE_SUPABASE_URL?: string | undefined;
};

const origin = (u: string) => (u ? new URL(u).origin : "");
const wss = (u: string) => (u ? `wss://${new URL(u).host}` : "");

export function buildHeaders(env: HeaderEnv, opts: { strict: boolean }): string {
  const apiUrl = env.VITE_API_URL ?? "";
  const supabaseUrl = env.VITE_SUPABASE_URL ?? "";
  if (opts.strict) {
    const missing = [
      ...(apiUrl ? [] : ["VITE_API_URL"]),
      ...(supabaseUrl ? [] : ["VITE_SUPABASE_URL"]),
    ];
    if (missing.length > 0) {
      throw new Error(`Cannot build the CSP: ${missing.join(", ")} is not set for this build.`);
    }
  }

  const connect = ["'self'", origin(apiUrl), origin(supabaseUrl), wss(supabaseUrl)].filter(Boolean);
  const img = ["'self'", "data:", "blob:", origin(supabaseUrl)].filter(Boolean);

  const csp = [
    "default-src 'self'",
    `connect-src ${connect.join(" ")}`,
    `img-src ${img.join(" ")}`,
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  return `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Cross-Origin-Opener-Policy: same-origin
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
`;
}
