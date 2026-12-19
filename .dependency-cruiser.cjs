/** Architecture guardrails (P0 WP7). See CLAUDE.md. */
module.exports = {
  forbidden: [
    {
      name: "no-db-client-outside-db",
      comment:
        "Only src/db/**, src/app.ts and src/cli/** (initDb/closeDb only) may import the raw db client. Everything else uses withClinicTx or db/health.ts.",
      severity: "error",
      from: { path: "^apps/api/src/", pathNot: "^apps/api/src/(db/|cli/|app\\.ts$)" },
      to: { path: "^apps/api/src/db/client\\.ts$" },
    },
    {
      name: "admin-tx-cli-only",
      comment:
        "withAdminTx (platform-admin actor) is for support tooling: modules/platform, the CLI and tests. Routes and other modules must use withClinicTx.",
      severity: "error",
      from: {
        path: "^apps/api/",
        pathNot: "^apps/api/(src/(db/|cli/|modules/platform/)|test/)",
      },
      to: { path: "^apps/api/src/db/with-admin-tx\\.ts$" },
    },
    {
      name: "module-public-api-only",
      comment: "A module may import another module only through its index.ts.",
      severity: "error",
      from: { path: "^apps/api/src/modules/([^/]+)/" },
      to: {
        path: "^apps/api/src/modules/([^/]+)/",
        pathNot: ["^apps/api/src/modules/$1/", "^apps/api/src/modules/[^/]+/index\\.ts$"],
      },
    },
    {
      name: "shared-is-leaf",
      severity: "error",
      from: { path: "^packages/shared/" },
      to: { path: "^apps/" },
    },
    {
      name: "web-not-api",
      severity: "error",
      from: { path: "^apps/web/" },
      to: { path: "^apps/api/" },
    },
    {
      name: "api-not-web",
      severity: "error",
      from: { path: "^apps/api/" },
      to: { path: "^apps/web/" },
    },
    {
      name: "web-lib-is-leaf",
      comment:
        "apps/web/src/lib/** is plumbing: it imports only lib/ and @oneswasth/shared, never auth, app, pages or components.",
      severity: "error",
      from: { path: "^apps/web/src/lib/" },
      to: { path: "^apps/web/src/(auth|app|pages|components)/" },
    },
    {
      name: "web-ui-primitives",
      comment:
        "components/ui/** are design-system primitives: they import only lib/ (and each other).",
      severity: "error",
      from: { path: "^apps/web/src/components/ui/" },
      to: { path: "^apps/web/src/", pathNot: "^apps/web/src/(lib|components/ui)/" },
    },
    {
      name: "web-pages-are-leaves",
      comment:
        "Only app/router.tsx imports pages/**. A page never imports another page; shared pieces live in components/ or auth/.",
      severity: "error",
      from: { path: "^apps/web/src/", pathNot: "^apps/web/src/app/router\\.tsx$" },
      to: { path: "^apps/web/src/pages/" },
    },
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
    {
      name: "no-orphans",
      severity: "warn",
      from: {
        orphan: true,
        pathNot: [
          "(^|/)\\.[^/]+\\.(js|cjs|mjs|ts|json)$",
          "\\.d\\.ts$",
          "(^|/)(tsconfig|vite\\.config|vitest\\.config|drizzle\\.config|tsup\\.config)[^/]*$",
          "^apps/api/src/(server|worker|migrate)\\.ts$",
          "^apps/api/src/cli/index\\.ts$",
          "^apps/web/src/main\\.tsx$",
          "^apps/web/scripts/",
          "^apps/api/scripts/",
          "(^|/)test/",
        ],
      },
      to: {},
    },
  ],
  options: {
    tsConfig: { fileName: "tsconfig.base.json" },
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|node_modules)/" },
  },
};
