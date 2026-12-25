import type { MyQueueResponse, QueueBoard } from "@oneswasth/shared";

const day = { clinicDate: "2026-12-25", serverTime: "2026-12-25T05:00:00.000Z" };
const doctorId = "00000000-0000-7000-8000-0000000000d1";

/** A day on which nobody has come in yet. */
export const QUEUE_BOARD: QueueBoard = {
  ...day,
  doctors: [],
  arrived: [],
  earlier: [],
  finished: [],
  expected: [],
};

export const MY_QUEUE: MyQueueResponse = {
  ...day,
  queue: {
    doctorId,
    fullName: "Dr. Rajesh Kulkarni",
    isActive: true,
    availability: { doctorId, status: "available" },
    waiting: [],
    completedCount: 0,
  },
};
