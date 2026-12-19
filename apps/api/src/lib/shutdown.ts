/** Run `stop` once on SIGINT/SIGTERM, then exit 0 (or 1 if it rejects). */
export function onShutdown(
  log: { info: (obj: object, msg: string) => void },
  stop: () => Promise<unknown>,
): void {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      log.info({ signal }, "shutting down");
      stop().then(
        () => process.exit(0),
        () => process.exit(1),
      );
    });
  }
}
