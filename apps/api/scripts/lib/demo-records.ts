import { addDays, type DocumentType, newId } from "@oneswasth/shared";
import postgres from "postgres";
import type { ClinicCtx } from "../../src/db/with-clinic-tx";
import {
  createDocument,
  createUploadUrl,
  type DocumentStorage,
  listPatientDocuments,
} from "../../src/modules/documents";
import {
  cancelFollowUp,
  completeFollowUp,
  createFollowUp,
  listFollowUps,
} from "../../src/modules/follow-ups";
import { getBoard } from "../../src/modules/queue";
import { demoPdf, demoPicture } from "./demo-files";
import { LOCAL_ADMIN_URL } from "./local-db";

const PAGE = { limit: 1 };
const INSTRUCTIONS = [
  "Bring the blood report.",
  undefined,
  "Check the blood pressure again.",
  "Come fasting for the sugar test.",
];

/** The API takes no due date in the past, so an overdue one is made due earlier afterwards. */
async function makeOverdue(id: string, dueDate: string) {
  const admin = postgres(LOCAL_ADMIN_URL, { max: 1 });
  try {
    await admin`update app.follow_ups set due_date = ${dueDate} where id = ${id}`;
  } finally {
    await admin.end();
  }
}

/** Follow-ups in every state. Skipped while the clinic has any that are active. */
export async function seedFollowUps(ctx: ClinicCtx, patientIds: readonly string[]): Promise<void> {
  const { doctors, clinicDate } = await getBoard(ctx);
  const { counts } = await listFollowUps(ctx, { ...PAGE, view: "due" });
  if (counts.overdue + counts.dueToday + counts.upcoming > 0) {
    console.log("exists  demo: follow-ups");
    return;
  }
  const dueIn = [0, 0, 0, 3, 7, 30, 0, 0];
  const ids: string[] = [];
  for (const [i, patientId] of patientIds.slice(0, dueIn.length).entries()) {
    const doctorId = doctors[i % (doctors.length + 1)]?.doctorId; // some have no doctor
    const instructions = INSTRUCTIONS[i % INSTRUCTIONS.length];
    const { followUp } = await createFollowUp(ctx, {
      id: newId(),
      patientId,
      dueDate: addDays(clinicDate, dueIn[i] ?? 0),
      reminderChannel: i % 2 ? "whatsapp" : "phone",
      ...(doctorId ? { assignedDoctorId: doctorId } : {}),
      ...(instructions ? { instructions } : {}),
    });
    ids.push(followUp.id);
  }
  const [overdue, , , , , , completed, cancelled] = ids;
  if (overdue) {
    await makeOverdue(overdue, addDays(clinicDate, -4));
  }
  if (completed) {
    await completeFollowUp(ctx, completed, { expectedVersion: 1 });
  }
  if (cancelled) {
    await cancelFollowUp(ctx, cancelled, { expectedVersion: 1, reason: "Moved to another city" });
  }
  console.log(`created demo: ${ids.length} follow-ups`);
}

const DOCUMENTS: { type: DocumentType; title?: string; daysAgo?: number; isPdf: boolean }[] = [
  { type: "prescription", daysAgo: 40, isPdf: false },
  { type: "medical_report", title: "Lipid panel", daysAgo: 38, isPdf: true },
  { type: "other", title: "Referral letter", isPdf: true },
];

type DemoDocument = (typeof DOCUMENTS)[number] & { patientId: string; clinicDate: string };

/** The three steps the browser takes: ask for a URL, put the file there, confirm. */
async function addDocument(ctx: ClinicCtx, storage: DocumentStorage, d: DemoDocument) {
  const { patientId, type, title } = d;
  const file = d.isPdf ? demoPdf([title ?? type, "Made up for the demo clinic"]) : demoPicture();
  const [id, fileId] = [newId(), newId()];
  const { signedUrl, headers } = await createUploadUrl(ctx, storage, {
    patientId,
    documentId: id,
    fileId,
    mimeType: d.isPdf ? "application/pdf" : "image/png",
    sizeBytes: file.length,
  });
  const res = await fetch(signedUrl, { method: "PUT", headers, body: Uint8Array.from(file) });
  if (!res.ok) {
    throw new Error(`Storage refused a demo file (${res.status})`);
  }
  await createDocument(ctx, storage, {
    id,
    fileId,
    patientId,
    type,
    ...(title ? { title } : {}),
    ...(d.daysAgo ? { documentDate: addDays(d.clinicDate, -d.daysAgo) } : {}),
  });
}

/** A few made-up papers for the first patients. Skipped once the first one has any. */
export async function seedDocuments(
  ctx: ClinicCtx,
  storage: DocumentStorage,
  patientIds: readonly string[],
): Promise<void> {
  const [first] = patientIds;
  const { clinicDate } = await getBoard(ctx);
  if (!first || (await listPatientDocuments(ctx, first, PAGE)).count > 0) {
    console.log("exists  demo: documents");
    return;
  }
  for (const patientId of patientIds.slice(0, 2)) {
    for (const document of DOCUMENTS) {
      await addDocument(ctx, storage, { ...document, patientId, clinicDate });
    }
  }
  console.log("created demo: documents");
}
