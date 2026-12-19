import { Role } from "@oneswasth/shared";
import { type Command, InvalidArgumentError, Option } from "commander";
import { runCommand } from "../runtime";

const yes = () => new Option("--yes", "skip the confirmation for non-local targets");

const roleArg = (value: string): Role => {
  const r = Role.safeParse(value);
  if (!r.success) throw new InvalidArgumentError(`must be one of: ${Role.options.join(", ")}`);
  return r.data;
};
const collectRole = (value: string, previous: Role[]): Role[] => [...previous, roleArg(value)];

const REMINDER =
  "Hand this password to the user directly. It is shown only once and they must change it at first login.";

export function registerUserCommands(program: Command): void {
  program
    .command("user:create")
    .description("Create a staff user (prints a temporary password once)")
    .requiredOption("--clinic <code>")
    .requiredOption("--name <full name>")
    .requiredOption("--mobile <number>", "Indian mobile, e.g. 98765 43210")
    .option("--role <role>", `repeatable: ${Role.options.join(" | ")}`, collectRole, [] as Role[])
    .option("--email <email>")
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.createUser({
          clinicCode: o.clinic,
          fullName: o.name,
          mobile: o.mobile,
          roles: o.role,
          ...(o.email && { email: o.email }),
        });
        console.log(
          `Created user ${r.userId}\nmobile: ${r.mobile}\ntemporary password: ${r.tempPassword}\n${REMINDER}`,
        );
      }),
    );

  program
    .command("user:add-role")
    .description("Add a role in the user's clinic (only combinations on the MVP allowlist)")
    .requiredOption("--mobile <number>")
    .requiredOption("--role <role>", Role.options.join(" | "), roleArg)
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.addRole({ mobile: o.mobile, role: o.role });
        console.log(
          r.changed ? `Added role ${o.role}` : `User already has role ${o.role}; nothing changed`,
        );
      }),
    );

  program
    .command("user:reset-password")
    .description("Set a new temporary password (prints it once)")
    .requiredOption("--mobile <number>")
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.resetPassword({ mobile: o.mobile });
        console.log(`temporary password: ${r.tempPassword}\n${REMINDER}`);
      }),
    );

  program
    .command("user:deactivate")
    .description("Block a user (immediately, on their next request) and ban sign-in")
    .requiredOption("--mobile <number>")
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.deactivateUser({ mobile: o.mobile });
        console.log(r.changed ? "Deactivated" : "Already deactivated; sign-in ban re-applied");
      }),
    );

  program
    .command("user:reactivate")
    .description("Restore a deactivated user and lift the sign-in ban")
    .requiredOption("--mobile <number>")
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.reactivateUser({ mobile: o.mobile });
        console.log(r.changed ? "Reactivated" : "Already active; sign-in ban lifted");
      }),
    );
}
