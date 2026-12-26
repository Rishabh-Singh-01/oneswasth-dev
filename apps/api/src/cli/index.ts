import { Command } from "commander";
import { registerClinicCommands } from "./commands/clinic";
import { registerDbCommands } from "./commands/db";
import { registerDocumentCommands } from "./commands/documents";
import { registerStorageCommands } from "./commands/storage";
import { registerUserCommands } from "./commands/user";

const program = new Command()
  .name("oneswasth")
  .description("OneSwasth admin CLI (support tooling: clinics and staff accounts)");

registerDbCommands(program);
registerClinicCommands(program);
registerUserCommands(program);
registerStorageCommands(program);
registerDocumentCommands(program);

await program.parseAsync();
