import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

/** Emits dist/_headers (Cloudflare Pages) after `vite build`. CSP is derived from build-time env. */
const apiUrl = process.env.VITE_API_URL ?? "";
const supabaseUrl = process.env.VITE_SUPABASE_URL ?? "";

const origin = (u: string) => (u ? new URL(u).origin : "");
const wss = (u: string) => (u ? `wss://${new URL(u).host}` : "");

const connect = ["'self'", origin(apiUrl), origin(supabaseUrl), wss(supabaseUrl)].filter(Boolean);
const img = ["'self'", "data:", "blob:", origin(supabaseUrl)].filter(Boolean);

const csp = [
  "default-src 'self'",
  `connect-src ${connect.join(" ")}`,
  `img-src ${img.join(" ")}`,
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const headers = `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
`;

writeFileSync(resolve(import.meta.dirname, "../dist/_headers"), headers);
