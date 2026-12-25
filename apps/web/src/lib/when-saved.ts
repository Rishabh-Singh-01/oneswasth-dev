/**
 * Runs `done` once a command was saved; a refusal is shown from the mutation's `error`. The
 * callbacks of `mutate` do not fit here: by the time the answer is in, the queues were read again
 * and the row or dialog that sent it is often gone.
 */
export const whenSaved = <R>(request: Promise<R>, done?: (result: R) => void): void =>
  void request.then(done, () => undefined);
