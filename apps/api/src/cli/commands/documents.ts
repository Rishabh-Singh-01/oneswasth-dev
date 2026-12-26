import type { Command } from "commander";
import { createStorageAdmin } from "../../lib/supabase-storage-admin";
import { yesOption } from "../options";
import { runCommand } from "../runtime";

export function registerDocumentCommands(program: Command): void {
  program
    .command("documents:sweep")
    .description("List uploaded files that no document has and that are over a day old")
    .option("--delete", "delete them for good")
    .addOption(yesOption())
    .action((o) =>
      runCommand({ mutating: Boolean(o.delete), yes: o.yes }, async (platform, env) => {
        const storage = createStorageAdmin({
          url: env.SUPABASE_URL,
          secretKey: env.SUPABASE_SECRET_KEY,
        });
        const objects = await storage.listFiles();
        const { leftOver, unknown } = await platform.findLeftOverFiles({ objects });
        // Paths hold ids only, no names.
        for (const path of leftOver) {
          console.log(path);
        }
        console.log(`${objects.length} files, ${leftOver.length} left over`);
        if (unknown.length > 0) {
          console.log(
            `${unknown.length} belong to no clinic of this database and are never deleted. Do the database and the Storage belong together?`,
          );
        }
        if (o.delete) {
          await storage.deleteFiles(leftOver);
          console.log(`Deleted ${leftOver.length} files`);
        }
      }),
    );
}
