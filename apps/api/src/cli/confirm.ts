import { createInterface } from "node:readline/promises";

type Target = { APP_ENV: string; SUPABASE_URL: string };

export const describeTarget = (t: Target): string =>
  `${t.APP_ENV} (${new URL(t.SUPABASE_URL).host})`;

/** Local needs no confirmation; anything else needs `--yes` or a typed environment name. */
export const needsConfirmation = (t: Target, yes: boolean | undefined): boolean =>
  t.APP_ENV !== "local" && !yes;

type Ask = (prompt: string) => Promise<string>;

const askTerminal: Ask = async (prompt) => {
  if (!process.stdin.isTTY) {
    return ""; // never block or guess in a pipe or CI
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return await rl.question(prompt);
  } finally {
    rl.close();
  }
};

/**
 * Safety for mutating commands: print the target and require the environment name to be typed
 * (or `--yes`) unless `APP_ENV` is `local`. Resolves when it is fine to proceed.
 */
export async function confirmTarget(
  t: Target,
  yes: boolean | undefined,
  ask: Ask = askTerminal,
): Promise<void> {
  if (!needsConfirmation(t, yes)) {
    return;
  }
  process.stderr.write(`Target: ${describeTarget(t)}\n`);
  const answer = await ask(`Type "${t.APP_ENV}" to continue (or pass --yes): `);
  if (answer.trim() !== t.APP_ENV) {
    throw new Error("Aborted: target not confirmed");
  }
}
