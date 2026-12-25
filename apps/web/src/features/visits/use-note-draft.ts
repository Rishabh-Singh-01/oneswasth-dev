import { type AddNoteRequest, newId } from "@oneswasth/shared";
import { useRef, useState } from "react";
import { whenSaved } from "../../lib/when-saved";
import { useAddNote } from "./api";

/**
 * The note being written. The text lives only here, never in browser storage (SEC-STORE-1), and
 * goes away only once the API has saved it or the doctor discards it.
 */
export function useNoteDraft(visitId: string) {
  const [text, setText] = useState("");
  const lastTry = useRef<AddNoteRequest>(undefined);
  const add = useAddNote(visitId);
  const body = text.trim();
  const clear = () => {
    setText("");
    lastTry.current = undefined;
    add.reset();
  };
  return {
    text,
    setText,
    clear,
    /** There is something to lose. */
    dirty: body !== "",
    saving: add.isPending,
    error: add.error,
    save: (done: () => void) => {
      if (!body || add.isPending) {
        return;
      }
      // Sending the same text again is a retry and keeps its id, so it is stored once. A changed
      // text is another note: with the old id the API would answer with the first text.
      if (lastTry.current?.body !== body) {
        lastTry.current = { id: newId(), body };
      }
      // Refused: `error` says why, and the text stays.
      whenSaved(add.mutateAsync(lastTry.current), () => {
        clear();
        done();
      });
    },
  };
}
export type NoteDraft = ReturnType<typeof useNoteDraft>;
