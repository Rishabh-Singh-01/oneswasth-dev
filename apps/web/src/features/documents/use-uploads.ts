import {
  type CreateDocumentRequest,
  DOCUMENTS_PER_UPLOAD_MAX,
  type DocumentType,
  newId,
} from "@oneswasth/shared";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../lib/api/client";
import { createDocument, useCommand } from "./api";
import type { DocumentDraft } from "./document-form";
import { storeFile } from "./transfer";

/** More would only make each one slower on a clinic's connection. */
const AT_ONCE = 2;

export type Upload = {
  /** The document's id: the same for every attempt, so a retry cannot create two. */
  id: string;
  file: File;
  state: "ready" | "waiting" | "working" | "saved" | "failed";
  /** Stored already; only the confirmation is missing. */
  fileId?: string | undefined;
  error?: unknown;
};

type Details = DocumentDraft & { type: DocumentType };

const requestOf = (
  ids: { id: string; fileId: string; patientId: string },
  { type, documentDate, visitId, title }: Details,
): CreateDocumentRequest => ({
  ...ids,
  type,
  ...(title.trim() ? { title: title.trim() } : {}),
  ...(documentDate ? { documentDate } : {}),
  ...(visitId ? { visitId } : {}),
});

/** The stored file cannot become a document: the next attempt has to send it again. */
const mustResend = (error: unknown) =>
  error instanceof ApiError && (error.code === "upload_missing" || error.code === "file_invalid");

/** Runs `work` on each item, a few at a time, until all are done or `signal` stops it. */
async function eachOf<T>(
  items: readonly T[],
  signal: AbortSignal,
  work: (item: T) => Promise<void>,
) {
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item && !signal.aborted; item = queue.shift()) {
      await work(item);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

/** The files chosen in one dialog, and sending them: each on its own, two at a time. */
export function useUploads(patientId: string) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const running = useRef<AbortController>(undefined);
  useEffect(() => () => running.current?.abort(), []);

  const patch = (id: string, change: Partial<Upload>) =>
    setUploads((all) => all.map((u) => (u.id === id ? { ...u, ...change } : u)));

  const send = useCommand(
    async ({
      upload,
      details,
      signal,
    }: {
      upload: Upload;
      details: Details;
      signal: AbortSignal;
    }) => {
      const { id, file } = upload;
      const fileId =
        upload.fileId ?? (await storeFile({ patientId, documentId: id, file }, signal));
      patch(id, { fileId });
      return createDocument(requestOf({ id, fileId, patientId }, details));
    },
  );

  /** Sends what is not saved yet. Resolves to how many are saved, and how many are not. */
  const run = async (details: Details): Promise<{ saved: number; failed: number }> => {
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    const unsaved = uploads.filter((u) => u.state !== "saved");
    let saved = 0;
    setIsRunning(true);
    for (const { id } of unsaved) {
      patch(id, { state: "waiting", error: undefined });
    }
    await eachOf(unsaved, signal, async (upload) => {
      const { id } = upload;
      patch(id, { state: "working" });
      try {
        await send.mutateAsync({ upload, details, signal });
        saved += 1;
        patch(id, { state: "saved" });
      } catch (error) {
        patch(id, { state: "failed", error, ...(mustResend(error) ? { fileId: undefined } : {}) });
      }
    });
    setIsRunning(false);
    return { saved, failed: unsaved.length - saved };
  };

  return {
    uploads,
    isRunning,
    run,
    /** Files beyond the limit are left out. */
    add: (files: readonly File[]) =>
      setUploads((all) =>
        [...all, ...files.map((file) => ({ id: newId(), file, state: "ready" as const }))].slice(
          0,
          DOCUMENTS_PER_UPLOAD_MAX,
        ),
      ),
    remove: (id: string) => setUploads((all) => all.filter((u) => u.id !== id)),
    stop: () => running.current?.abort(),
  };
}
export type Uploads = ReturnType<typeof useUploads>;
