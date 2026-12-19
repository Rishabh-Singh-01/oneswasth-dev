# Supabase

Local stack only (staging and prod are managed in the Supabase dashboard). Start it with `pnpm db:start`; stop it with `pnpm db:stop`.

- Configuration lives in `config.jsonc`.
- The `app` schema is deliberately **not** exposed in `[api] schemas`: all data access goes through the API, never PostgREST.
- Migrations are in `apps/api/db/migrations/`, not here. Roles and schemas come from `apps/api/db/bootstrap/bootstrap.sql`.
