import {
  CorrectDocumentRequest,
  CreateDocumentRequest,
  CreateUploadUrlRequest,
  Document,
  DocumentDetail,
  DocumentUrlQuery,
  DocumentUrlResponse,
  MarkDocumentErrorRequest,
  PatientDocumentListQuery,
  PatientDocumentListResponse,
  Problem,
  ReplaceDocumentFileRequest,
  RestoreDocumentRequest,
  UploadUrlResponse,
  Uuid,
} from "@oneswasth/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { guardedSchema, requireRole } from "../../plugins/auth";
import { perUserLimit } from "../../plugins/rate-limit";
import { correctDocument, markDocumentError, restoreDocument } from "./documents.changes";
import { getDocument, listPatientDocuments } from "./documents.lists";
import { openDocument } from "./documents.open";
import { createUploadUrl, type DocumentStorage } from "./documents.storage";
import { createDocument, replaceDocumentFile } from "./documents.upload";

const tags = ["documents"];
const config = { access: requireRole("receptionist", "doctor") };
const params = z.object({ documentId: Uuid });

/** Upload links a minute per user: six dialogs full of files (SEC-RATE-1). */
const UPLOADS_PER_MINUTE = 60;

/** Every command on one document answers the same way. */
const command = <B extends z.ZodType>(summary: string, body: B) =>
  guardedSchema({
    tags,
    summary,
    params,
    body,
    response: { 200: Document, 404: Problem, 409: Problem },
  });

type Deps = { storage: DocumentStorage };

export const documentReadRoutes =
  ({ storage }: Deps): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/patients/:patientId/documents",
      {
        config,
        schema: guardedSchema({
          tags,
          summary: "A patient's documents, newest first; those entered in error only when asked",
          params: z.object({ patientId: Uuid }),
          querystring: PatientDocumentListQuery,
          response: { 200: PatientDocumentListResponse, 404: Problem },
        }),
      },
      async (req) => listPatientDocuments(req.ctx, req.params.patientId, req.query),
    );

    app.get(
      "/documents/:documentId",
      {
        config,
        schema: guardedSchema({
          tags,
          summary: "A document with the versions of its file and its history",
          params,
          response: { 200: DocumentDetail, 404: Problem },
        }),
      },
      async (req) => getDocument(req.ctx, req.params.documentId),
    );

    app.get(
      "/documents/:documentId/url",
      {
        config,
        schema: guardedSchema({
          tags,
          summary: "A link that opens the file for a minute; the opening is audited",
          params,
          querystring: DocumentUrlQuery,
          response: {
            200: DocumentUrlResponse,
            404: Problem,
            409: Problem.describe("invalid_transition: it was entered in error"),
          },
        }),
      },
      async (req) => openDocument(req.ctx, storage, { ...req.params, ...req.query }),
    );
  };

export const documentUploadRoutes =
  ({ storage }: Deps): FastifyPluginAsyncZod =>
  async (app) => {
    app.post(
      "/documents/upload-url",
      {
        config: { ...config, rateLimit: perUserLimit(UPLOADS_PER_MINUTE) },
        schema: guardedSchema({
          tags,
          summary: "Where to put one file; the document exists only once it is confirmed",
          body: CreateUploadUrlRequest,
          response: { 200: UploadUrlResponse, 404: Problem },
        }),
      },
      async (req) => createUploadUrl(req.ctx, storage, req.body),
    );

    app.post(
      "/documents",
      {
        config,
        schema: guardedSchema({
          tags,
          summary: "Confirm an upload: checks the stored file and records the document",
          body: CreateDocumentRequest,
          response: {
            200: Document.describe("The id was already created (a retry)"),
            201: Document,
            404: Problem,
            409: Problem.describe("upload_missing"),
          },
        }),
      },
      async (req, reply) => {
        const { document, created } = await createDocument(req.ctx, storage, req.body);
        return reply.code(created ? 201 : 200).send(document);
      },
    );

    app.post(
      "/documents/:documentId/files",
      {
        config,
        schema: command("Replace the file; the earlier one is kept", ReplaceDocumentFileRequest),
      },
      async (req) => replaceDocumentFile(req.ctx, storage, { ...req.params, ...req.body }),
    );
  };

export const documentChangeRoutes: FastifyPluginAsyncZod = async (app) => {
  app.patch(
    "/documents/:documentId",
    { config, schema: command("Correct the type, name, date or visit", CorrectDocumentRequest) },
    async (req) => correctDocument(req.ctx, req.params.documentId, req.body),
  );

  app.post(
    "/documents/:documentId/mark-error",
    { config, schema: command("Mark as entered in error", MarkDocumentErrorRequest) },
    async (req) => markDocumentError(req.ctx, req.params.documentId, req.body),
  );

  app.post(
    "/documents/:documentId/restore",
    { config, schema: command("Undo the marking as an error", RestoreDocumentRequest) },
    async (req) => restoreDocument(req.ctx, req.params.documentId, req.body),
  );
};
