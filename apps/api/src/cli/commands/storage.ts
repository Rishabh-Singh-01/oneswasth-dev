import type { Command } from "commander";
import { createAuthClient } from "../../lib/supabase-auth";
import { setUpStorageAccount } from "../../lib/supabase-storage";
import { yesOption } from "../options";
import { runCommand } from "../runtime";

export function registerStorageCommands(program: Command): void {
  program
    .command("storage:setup")
    .description(
      "Create the account the API uses for document files, or reset its password (SUPABASE_STORAGE_PASSWORD)",
    )
    .addOption(yesOption())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (_platform, env) => {
        if (!env.SUPABASE_STORAGE_PASSWORD) {
          throw new Error("SUPABASE_STORAGE_PASSWORD is not set");
        }
        const auth = createAuthClient({
          url: env.SUPABASE_URL,
          secretKey: env.SUPABASE_SECRET_KEY,
        });
        const { created } = await setUpStorageAccount(auth.admin, env.SUPABASE_STORAGE_PASSWORD);
        console.log(
          created ? "Created the storage account" : "Password of the storage account set",
        );
      }),
    );
}
