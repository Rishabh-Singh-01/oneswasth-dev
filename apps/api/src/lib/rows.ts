import { AppError } from "./errors";

/** The one row of a query by key, or `undefined`. Use as `.then(firstRow)`. */
export const firstRow = <T>(rows: T[]): T | undefined => rows[0];

/** The row, or `not_found`: also for another clinic's row, which the query does not return. */
export function foundOr404<T>(row: T | undefined): T {
  if (row === undefined) {
    throw new AppError("not_found");
  }
  return row;
}
