import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { documentChangeRoutes, documentReadRoutes, documentUploadRoutes } from "./documents.routes";
import type { DocumentStorage } from "./documents.storage";

export { documentCountsOf } from "./documents.counts";
// Used by the demo data (`scripts/seed-local.ts`).
export { listPatientDocuments } from "./documents.lists";
export { createUploadUrl } from "./documents.storage";
export { createDocument } from "./documents.upload";
export type { DocumentStorage };

/** The documents module's public surface: `/v1/documents*` and a patient's documents. */
export const documentsModule =
  (deps: { storage: DocumentStorage }): FastifyPluginAsyncZod =>
  async (app) => {
    await app.register(documentReadRoutes(deps), { prefix: "/v1" });
    await app.register(documentUploadRoutes(deps), { prefix: "/v1" });
    await app.register(documentChangeRoutes, { prefix: "/v1" });
  };
