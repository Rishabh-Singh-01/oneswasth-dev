import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { shareData } from "./data";

const API = resolve(import.meta.dirname, "../../api");

/** Builds this run's clinics and logins; the returned function removes them again. */
// biome-ignore lint/style/noDefaultExport: Playwright loads the setup from the default export
export default async function globalSetup() {
  const child = spawn(resolve(API, "node_modules/.bin/tsx"), ["test/e2e/serve-data.ts"], {
    cwd: API,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exited = once(child, "exit");
  const firstLine = once(createInterface({ input: child.stdout }), "line");
  const json = await Promise.race([
    firstLine.then(([line]) => String(line)),
    exited.then(() => Promise.reject(new Error("The e2e data could not be created (see above)."))),
  ]);
  shareData(json);
  return async () => {
    child.stdin.end();
    await exited;
  };
}
