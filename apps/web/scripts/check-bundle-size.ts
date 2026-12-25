import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { assetSizes, checkBudget, gzipKb, initialScripts } from "./bundle-size";

/**
 * PERF-WEB-1 and PERF-WEB-6: fails when the gzipped initial JS, the largest font or all built files
 * together are over `bundle-budget.json`. Run after `vite build`.
 */
const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const budget = JSON.parse(readFileSync(resolve(root, "bundle-budget.json"), "utf8")) as {
  initialJsGzipKb: number;
  largestFontKb: number;
  totalAssetsKb: number;
};

const files = initialScripts(readFileSync(resolve(dist, "index.html"), "utf8"));
if (files.length === 0) {
  throw new Error("No initial scripts found in dist/index.html: did `vite build` run?");
}
const sizes = files.map((file) => ({ file, kb: gzipKb(readFileSync(resolve(dist, file))) }));
for (const { file, kb } of sizes) {
  console.log(`${kb.toFixed(2).padStart(8)} kB gzip  ${file}`);
}
const assetsDir = resolve(dist, "assets");
const assets = assetSizes(
  readdirSync(assetsDir).map((name) => ({ name, bytes: statSync(resolve(assetsDir, name)).size })),
);

const checks = [
  {
    label: "initial JS (gzip)",
    result: checkBudget(
      sizes.map((s) => s.kb),
      budget.initialJsGzipKb,
    ),
    hint: "Lazy-load a route or drop a dependency (PERF-WEB-1).",
  },
  {
    label: "largest font",
    result: checkBudget([assets.largestFontKb], budget.largestFontKb),
    hint: "Ship only the characters that are used (PERF-WEB-6).",
  },
  {
    label: "all built files",
    result: checkBudget([assets.totalKb], budget.totalAssetsKb),
    hint: "Look for a new large file in dist/assets (PERF-WEB-6).",
  },
];
for (const { label, result } of checks) {
  console.log(
    `${label}: ${result.totalKb.toFixed(2)} kB, budget ${result.budgetKb} kB (${result.ok ? "ok" : "OVER"})`,
  );
}
const over = checks.filter(({ result }) => !result.ok);
if (over.length > 0) {
  for (const { label, hint } of over) {
    console.error(`${label} is over budget. ${hint}`);
  }
  process.exit(1);
}
