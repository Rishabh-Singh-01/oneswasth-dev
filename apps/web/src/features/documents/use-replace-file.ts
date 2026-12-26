import type { Document } from "@oneswasth/shared";
import { useEffect, useRef } from "react";
import { replaceFile, useCommand } from "./api";
import { storeFile } from "./transfer";

/** Stores a new file and puts it in place of the current one. Gives up when the dialog closes. */
export function useReplaceFile() {
  const running = useRef<AbortController>(undefined);
  useEffect(() => () => running.current?.abort(), []);
  return useCommand(async ({ document, file }: { document: Document; file: File }) => {
    const controller = new AbortController();
    running.current = controller;
    const { id, patientId, version } = document;
    const fileId = await storeFile({ patientId, documentId: id, file }, controller.signal);
    return replaceFile({ id, body: { expectedVersion: version, fileId } });
  });
}
