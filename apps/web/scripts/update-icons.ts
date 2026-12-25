import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ICONS } from "../src/components/ui/icon-names";

/**
 * Downloads a Material Symbols font that holds only the icons in `ICONS`, and writes it to
 * `src/assets/icons` with the list of its names. Run by hand after changing `ICONS`; builds and CI
 * use the committed files. Only `opsz` stays variable, so icons keep adjusting to their size.
 */
const OUT_DIR = resolve(import.meta.dirname, "../src/assets/icons");
const FAMILY = "Material+Symbols+Outlined:opsz@20..48";
/** Google answers with woff2 only to a browser it knows. */
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

async function download(url: string): Promise<Response> {
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT } });
  if (!res.ok) {
    throw new Error(`${res.status} for ${url}: does every name in ICONS exist?`);
  }
  return res;
}

const names = [...ICONS].sort();
const css = await (
  await download(`https://fonts.googleapis.com/css2?family=${FAMILY}&icon_names=${names.join(",")}`)
).text();
const fontUrl = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\) format\('woff2'\)/.exec(css)?.[1];
if (!fontUrl) {
  throw new Error("No woff2 font in Google's answer");
}
const font = new Uint8Array(await (await download(fontUrl)).arrayBuffer());

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(resolve(OUT_DIR, "material-symbols.woff2"), font);
writeFileSync(resolve(OUT_DIR, "material-symbols.json"), `${JSON.stringify(names, null, 2)}\n`);
console.log(`${names.length} icons, ${font.length} bytes`);
