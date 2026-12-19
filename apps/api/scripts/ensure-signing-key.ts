import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { exportJWK, generateKeyPair } from "jose";

/**
 * Local GoTrue signs access tokens with the ES256 key in `supabase/signing_keys.json`
 * (`auth.signing_keys_path` in supabase/config.jsonc), so the API can verify them against the
 * JWKS exactly as it does on staging and prod. The file holds a PRIVATE key: it is per machine,
 * gitignored, and CI generates a fresh one on every run. Run by `pnpm db:start`; a no-op when the
 * file already exists, so tokens stay valid across restarts.
 */
const here = dirname(fileURLToPath(import.meta.url));
const target =
  process.env.SIGNING_KEYS_PATH ?? resolve(here, "../../../supabase/signing_keys.json");

if (existsSync(target)) {
  console.log(`signing key present: ${target}`);
} else {
  const { privateKey } = await generateKeyPair("ES256", { extractable: true });
  const jwk = {
    ...(await exportJWK(privateKey)),
    kid: randomUUID(),
    use: "sig",
    key_ops: ["sign", "verify"],
    alg: "ES256",
    ext: true,
  };
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify([jwk], null, 2)}\n`, { mode: 0o600 });
  console.log(`generated ES256 signing key: ${target}`);
}
