import { AppError } from "../../lib/errors";

/** Nobody can hold a paper that was written tomorrow. `today` is the clinic's. */
export function assertNotFuture(documentDate: string | null | undefined, today: string): void {
  if (documentDate && documentDate > today) {
    throw new AppError("validation_failed", {
      detail: "The document date is in the future",
      errors: [{ path: "documentDate", message: "in_future" }],
    });
  }
}
