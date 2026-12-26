import { describe, expect, it } from "vitest";
import {
  CorrectDocumentRequest,
  CreateUploadUrlRequest,
  DOCUMENT_MAX_BYTES,
  newId,
  sniffDocumentType,
} from "../src";

const bytes = (...parts: (string | number)[]) =>
  Uint8Array.from(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : [p])),
  );

describe("sniffDocumentType", () => {
  it.each([
    ["a JPEG", bytes(0xff, 0xd8, 0xff, 0xe1, 0, 0), "image/jpeg"],
    ["a PNG", bytes(0x89, "PNG", 13, 10, 26, 10, 0), "image/png"],
    ["a WebP", bytes("RIFF", 1, 2, 3, 4, "WEBPVP8 "), "image/webp"],
    ["a PDF", bytes("%PDF-1.7"), "application/pdf"],
    ["a Windows program", bytes("MZ", 0x90, 0, 3, 0, 0, 0), undefined],
    ["a web page", bytes("<!DOCTYPE html>"), undefined],
    ["a sound file, also RIFF", bytes("RIFF", 1, 2, 3, 4, "WAVEfmt "), undefined],
    ["a cut-off header", bytes(0xff, 0xd8), undefined],
    ["an empty file", bytes(), undefined],
  ])("%s", (_name, head, expected) => {
    expect(sniffDocumentType(head)).toBe(expected);
  });
});

describe("contracts", () => {
  const upload = { patientId: newId(), documentId: newId(), fileId: newId() };
  it.each([
    ["image/jpeg", DOCUMENT_MAX_BYTES, true],
    ["image/jpeg", DOCUMENT_MAX_BYTES + 1, false],
    ["image/jpeg", 0, false],
    ["image/heic", 1000, false],
    ["text/html", 1000, false],
  ])("an upload of %s with %d bytes", (mimeType, sizeBytes, ok) => {
    expect(CreateUploadUrlRequest.safeParse({ ...upload, mimeType, sizeBytes }).success).toBe(ok);
  });
  it("a correction must change something, and null clears", () => {
    expect(CorrectDocumentRequest.safeParse({ expectedVersion: 1 }).success).toBe(false);
    const cleared = { expectedVersion: 1, visitId: null, documentDate: null, title: null };
    expect(CorrectDocumentRequest.parse(cleared)).toEqual(cleared);
  });
});
