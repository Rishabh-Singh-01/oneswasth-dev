import { describe, expect, it } from "vitest";
import { buildHeaders } from "../scripts/headers";

const env = {
  VITE_API_URL: "https://api.example.com/",
  VITE_SUPABASE_URL: "https://abc.supabase.co",
};

describe("buildHeaders", () => {
  it("derives connect-src from the API and Supabase origins", () => {
    const h = buildHeaders(env, { strict: true });
    expect(h).toContain(
      "connect-src 'self' https://api.example.com https://abc.supabase.co wss://abc.supabase.co",
    );
  });

  it("sets HSTS, COOP and object-src 'none'", () => {
    const h = buildHeaders(env, { strict: true });
    expect(h).toContain("Strict-Transport-Security: max-age=31536000; includeSubDomains");
    expect(h).toContain("Cross-Origin-Opener-Policy: same-origin");
    expect(h).toContain("object-src 'none'");
    expect(h).toContain("frame-ancestors 'none'");
  });

  it("lets browsers keep the built files, and only those", () => {
    const [everything, assets] = buildHeaders(env, { strict: true }).split("\n/assets/*\n");
    expect(everything).not.toContain("Cache-Control");
    expect(assets).toBe("  Cache-Control: public, max-age=604800\n");
  });

  it("strict builds fail when an origin is missing", () => {
    expect(() => buildHeaders({ VITE_API_URL: "https://a.example" }, { strict: true })).toThrow(
      /VITE_SUPABASE_URL/,
    );
    expect(() => buildHeaders({}, { strict: true })).toThrow(/VITE_API_URL, VITE_SUPABASE_URL/);
  });

  it("lenient builds (CI, local) still emit headers", () => {
    expect(buildHeaders({}, { strict: false })).toContain("connect-src 'self';");
  });
});
