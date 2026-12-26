import Fastify, { type RouteOptions } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type { ApiEnv } from "./config/env";
import { closeDb, initDb } from "./db/client";
import { createVerifier, supabaseAuthUrls } from "./lib/jwt";
import { loggerOptions } from "./lib/logger";
import { createAuthClient } from "./lib/supabase-auth";
import { createStorageClient } from "./lib/supabase-storage";
import { type AccountAuth, accountModule } from "./modules/account";
import { appointmentsModule } from "./modules/appointments";
import { clinicModule } from "./modules/clinic";
import { type DocumentStorage, documentsModule } from "./modules/documents";
import { followUpsModule } from "./modules/follow-ups";
import { patientsModule } from "./modules/patients";
import { queueModule } from "./modules/queue";
import { staffModule } from "./modules/staff";
import { systemModule } from "./modules/system";
import { visitsModule } from "./modules/visits";
import { type AuthDeps, authPlugin } from "./plugins/auth";
import { errorsPlugin } from "./plugins/errors";
import { inputGuardPlugin } from "./plugins/input-guard";
import { rateLimitPlugin } from "./plugins/rate-limit";
import { genReqId, requestIdPlugin } from "./plugins/request-id";
import { securityPlugin } from "./plugins/security";
import { swaggerPlugin } from "./plugins/swagger";

/** Factory used by server.ts, integration tests and OpenAPI generation. Does not listen. */
/** Requests are small JSON: the largest, a full note, stays under 32 KiB however it is escaped. */
const BODY_LIMIT = 128 * 1024;

type Overrides = Partial<AuthDeps> & {
  authClient?: AccountAuth;
  storage?: DocumentStorage;
  /** Test seam: sees every route as it is registered (the cross-tenant and role suites). */
  onRoute?: (route: RouteOptions) => void;
};

export async function buildApp(env: ApiEnv, overrides: Overrides = {}) {
  const app = Fastify({
    logger: loggerOptions(env.LOG_LEVEL),
    requestIdHeader: false, // handled by genReqId (validates inbound ids)
    genReqId,
    bodyLimit: BODY_LIMIT,
    // Trust only the last N proxy hops (hop 0 is the socket peer): `req.ip` is then the first
    // address the nearest trusted proxy saw, never a client-supplied left-most entry.
    trustProxy: (_address, hop) => hop < env.TRUST_PROXY_HOPS,
  }).withTypeProvider<ZodTypeProvider>();

  if (overrides.onRoute) {
    app.addHook("onRoute", overrides.onRoute);
  }

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // DB pool is lazy (connects on first query), so building the app needs no live DB.
  initDb(env.DATABASE_URL_API, {
    onWarning: (warning) => app.log.error(warning, "database warning"),
  });
  app.addHook("onClose", async () => closeDb());

  await app.register(requestIdPlugin);
  await app.register(securityPlugin, { env });
  await app.register(rateLimitPlugin);
  await app.register(errorsPlugin);
  await app.register(inputGuardPlugin);
  await app.register(swaggerPlugin, { env });
  // After `errors`, before any module: its onRoute hook must see every module's routes.
  const { authClient, storage, onRoute: _onRoute, ...authOverrides } = overrides;
  await app.register(authPlugin, {
    verifier: createVerifier(supabaseAuthUrls(env.SUPABASE_URL)),
    ...authOverrides,
  });

  // Modules. Each is a Fastify plugin; versioned routes are prefixed with /v1 inside the module.
  await app.register(systemModule(env));
  await app.register(clinicModule);
  await app.register(staffModule);
  await app.register(patientsModule);
  await app.register(queueModule);
  await app.register(visitsModule);
  await app.register(appointmentsModule);
  await app.register(followUpsModule);
  const supabase = { url: env.SUPABASE_URL, publishableKey: env.SUPABASE_PUBLISHABLE_KEY };
  const auth = createAuthClient(supabase);
  await app.register(
    documentsModule({
      storage:
        storage ??
        createStorageClient({ ...supabase, password: env.SUPABASE_STORAGE_PASSWORD, auth }),
    }),
  );
  await app.register(accountModule({ auth: authClient ?? auth }));

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
