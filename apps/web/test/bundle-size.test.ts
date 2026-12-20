import { describe, expect, it } from "vitest";
import { checkBudget, gzipKb, initialScripts } from "../scripts/bundle-size";

const html = `<!doctype html><html><head>
<script type="module" crossorigin src="/assets/index-abc.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vendor-def.js">
<link rel="modulepreload" href="/assets/index-abc.js">
<link rel="stylesheet" crossorigin href="/assets/index-xyz.css">
</head><body></body></html>`;

describe("initialScripts", () => {
  it("lists scripts and modulepreloads once each, without the leading slash", () => {
    expect(initialScripts(html)).toEqual(["assets/index-abc.js", "assets/vendor-def.js"]);
  });
  it("ignores stylesheets and returns nothing for a page without scripts", () => {
    expect(initialScripts('<link rel="stylesheet" href="/a.css">')).toEqual([]);
  });
});

describe("gzipKb", () => {
  it("measures gzip size in kB of 1000 bytes", () => {
    const kb = gzipKb("a".repeat(100_000));
    expect(kb).toBeGreaterThan(0);
    expect(kb).toBeLessThan(1);
  });
});

describe("checkBudget", () => {
  it("passes at or under the budget and fails over it", () => {
    expect(checkBudget([100, 100], 200).ok).toBe(true);
    expect(checkBudget([100, 100.01], 200).ok).toBe(false);
  });
  it("sums the chunks", () => {
    expect(checkBudget([1.5, 2.5], 10).totalKb).toBe(4);
  });
});
