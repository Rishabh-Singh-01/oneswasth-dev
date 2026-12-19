import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildHeaders } from "./headers";

/** Emits dist/_headers (Cloudflare Pages) after `vite build`. CSP is derived from build-time env. */
const headers = buildHeaders(process.env, { strict: Boolean(process.env.CF_PAGES) });

writeFileSync(resolve(import.meta.dirname, "../dist/_headers"), headers);
