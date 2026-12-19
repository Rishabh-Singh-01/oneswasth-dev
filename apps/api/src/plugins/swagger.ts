import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import fp from "fastify-plugin";
import { jsonSchemaTransform } from "fastify-type-provider-zod";
import type { ApiEnv } from "../config/env";

export const swaggerPlugin = fp<{ env: ApiEnv }>(async (app, { env }) => {
  await app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      // Fixed version string keeps the generated spec stable (no drift from git SHAs).
      info: { title: "OneSwasth API", version: "0.0.0" },
      components: {
        securitySchemes: {
          // A Supabase access token; the clinic always comes from the user's membership.
          bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  if (env.APP_ENV !== "prod") {
    app.get("/v1/openapi.json", { schema: { hide: true } }, async () => app.swagger());
  }
  if (env.APP_ENV === "local") {
    await app.register(swaggerUi, { routePrefix: "/docs" });
  }
});
