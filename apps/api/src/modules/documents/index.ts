import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { documentChangeRoutes, documentReadRoutes, documentUploadRoutes } from "./documents.routes";
import type { DocumentStorage } from "./documents.storage";

export { documentCountsOf } from "./documents.counts";
export type { DocumentStorage };

/** The documents module's public surface: `/v1/documents*` and a patient's documents. */
export const documentsModule =
  (deps: { storage: DocumentStorage }): FastifyPluginAsyncZod =>
  async (app) => {
    await app.register(documentReadRoutes(deps), { prefix: "/v1" });
    await app.register(documentUploadRoutes(deps), { prefix: "/v1" });
    await app.register(documentChangeRoutes, { prefix: "/v1" });
  };
