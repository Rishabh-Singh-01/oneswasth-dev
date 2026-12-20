/**
 * Run `stop` once on SIGINT/SIGTERM, then exit 0 (or 1 if it rejects). If `stop` hangs, exit 1
 * after `forceAfterMs` so a stuck `app.close()` cannot keep the process alive.
 */
export function onShutdown(
  log: { info: (obj: object, msg: string) => void },
  stop: () => Promise<unknown>,
  forceAfterMs = 10_000,
): void {
  let started = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      if (started) {
        return;
      }
      started = true;
      log.info({ signal }, "shutting down");
      setTimeout(() => process.exit(1), forceAfterMs).unref();
      stop().then(
        () => process.exit(0),
        () => process.exit(1),
      );
    });
  }
}
