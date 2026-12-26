import * as repo from "./calendar.repo";

/** Who is still expected, for the queue's screens, closing the day and the deactivation warning. */
export const listExpected = repo.selectExpected;
export const nextExpected = repo.selectNext;
export const countComing = repo.countComing;
