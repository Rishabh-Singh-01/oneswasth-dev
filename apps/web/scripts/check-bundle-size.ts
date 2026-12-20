import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkBudget, gzipKb, initialScripts } from "./bundle-size";

/**
 * PERF-WEB-1: fails when the gzipped initial JS is over `bundle-budget.json`. Run after
 * `vite build`. The budget is only ever lowered, as routes become lazy chunks.
 */
const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const budget = JSON.parse(readFileSync(resolve(root, "bundle-budget.json"), "utf8")) as {
  initialJsGzipKb: number;
};

const files = initialScripts(readFileSync(resolve(dist, "index.html"), "utf8"));
if (files.length === 0) {
  throw new Error("No initial scripts found in dist/index.html: did `vite build` run?");
}
const sizes = files.map((file) => ({ file, kb: gzipKb(readFileSync(resolve(dist, file))) }));
for (const { file, kb } of sizes) {
  console.log(`${kb.toFixed(2).padStart(8)} kB gzip  ${file}`);
}
const result = checkBudget(
  sizes.map((s) => s.kb),
  budget.initialJsGzipKb,
);
console.log(
  `initial JS: ${result.totalKb.toFixed(2)} kB gzip, budget ${result.budgetKb} kB (${result.ok ? "ok" : "OVER"})`,
);
if (!result.ok) {
  console.error("Initial JS is over budget. Lazy-load a route or drop a dependency (PERF-WEB-1).");
  process.exit(1);
}
