import { gzipSync } from "node:zlib";

/** The sizes in this file are in kB of 1000 bytes, like Vite's build report. */
const BYTES_PER_KB = 1000;

/**
 * The JS files the browser needs for the first screen: every `<script src>` and
 * `<link rel="modulepreload">` in the built `index.html`, as paths relative to `dist/`.
 */
export function initialScripts(html: string): string[] {
  const scriptSrcs = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].flatMap(
    (m) => m[1] ?? [],
  );
  const preloadHrefs = [...html.matchAll(/<link\b[^>]*\brel="modulepreload"[^>]*>/g)].flatMap(
    (m) => /\bhref="([^"]+)"/.exec(m[0])?.[1] ?? [],
  );
  const files = [...scriptSrcs, ...preloadHrefs]
    .filter((path) => path.endsWith(".js"))
    .map((path) => path.replace(/^\//, ""));
  return [...new Set(files)];
}

export const gzipKb = (content: Uint8Array | string): number =>
  gzipSync(content).length / BYTES_PER_KB;

const FONT = /\.woff2?$/;

/** The built files by raw size (fonts are already compressed). Source maps are not downloaded. */
export function assetSizes(files: ReadonlyArray<{ name: string; bytes: number }>) {
  const shipped = files.filter((f) => !f.name.endsWith(".map"));
  const kb = (list: typeof shipped) => list.map((f) => f.bytes / BYTES_PER_KB);
  return {
    totalKb: kb(shipped).reduce((sum, size) => sum + size, 0),
    largestFontKb: Math.max(0, ...kb(shipped.filter((f) => FONT.test(f.name)))),
  };
}

export type BudgetResult = { totalKb: number; budgetKb: number; ok: boolean };

export function checkBudget(chunkKb: readonly number[], budgetKb: number): BudgetResult {
  const totalKb = chunkKb.reduce((sum, kb) => sum + kb, 0);
  return { totalKb, budgetKb, ok: totalKb <= budgetKb };
}
