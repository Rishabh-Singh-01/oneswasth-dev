type Navigate = (to: string, opts?: { replace?: boolean }) => void;

let navigator: Navigate = (to) => {
  window.location.assign(to);
};

/**
 * Lets non-component code (the global problem handler, logout) change route. `main.tsx` plugs in
 * the router's `navigate`; tests plug in their own. Falls back to a full page load.
 */
export const setNavigator = (fn: Navigate): void => {
  navigator = fn;
};
export const navigateTo: Navigate = (to, opts) => navigator(to, opts);
