/** The file of a page could not be downloaded: no network, or a deploy has replaced it. */
export class PageLoadError extends Error {
  constructor(cause: unknown) {
    super("The page could not be loaded", { cause });
    this.name = "PageLoadError";
  }
}

/** Every screen but sign-in is split out of the initial bundle (PERF-WEB-2). */
export const lazyPage =
  <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  async () => {
    try {
      return { Component: (await load())[name] };
    } catch (error) {
      throw new PageLoadError(error);
    }
  };
