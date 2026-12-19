/**
 * The only reader of `import.meta.env`. Everything else imports from here, so the settings the
 * app has are listed in one typed place.
 */

/** Dev-only routes (component sheet): always in `vite dev`, otherwise only when asked for. */
export const devRoutesEnabled = (isDev: boolean, flag: string | undefined): boolean =>
  isDev || flag === "1" || flag === "true";

const env = import.meta.env;

export const config = {
  apiUrl: env.VITE_API_URL ?? "",
  supabase: {
    url: env.VITE_SUPABASE_URL,
    publishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    isConfigured: Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY),
  },
  support: { email: env.VITE_SUPPORT_EMAIL, phone: env.VITE_SUPPORT_PHONE },
  showDevRoutes: devRoutesEnabled(env.DEV, env.VITE_SHOW_DEV_ROUTES),
} as const;
