/* Tailwind (CDN) is used for layout utilities only; components live in midnight.css.
   Colours point at the CSS variables so the dark rail scope re-points them too. */
const v = name => `var(--${name})`;
tailwind.config = {
  corePlugins: { preflight: false },
  theme: {
    extend: {
      fontFamily: { sans: ["Geist", "Noto Sans Devanagari", "ui-sans-serif", "system-ui", "sans-serif"] },
      colors: Object.fromEntries([
        "surface", "surface-container-lowest", "surface-container-low", "surface-container",
        "surface-container-high", "surface-container-highest", "on-surface", "on-surface-variant",
        "outline", "outline-variant", "panel-border", "primary", "on-primary", "primary-container",
        "on-primary-container", "success", "success-container", "on-success-container",
        "warning", "warning-container", "on-warning-container", "error", "error-container",
        "on-error-container", "info", "info-container", "on-info-container",
      ].map(n => [n, v(n)])),
      borderRadius: { md: "6px", lg: "8px", xl: "12px", "2xl": "16px" },
      screens: { "2xl": "1536px" },
    },
  },
};
