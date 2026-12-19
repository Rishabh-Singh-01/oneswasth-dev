import { clinicAccessOf } from "@oneswasth/shared";
import { type Command, Option } from "commander";
import { runCommand } from "../runtime";

const yes = () => new Option("--yes", "skip the confirmation for non-local targets");

export function registerClinicCommands(program: Command): void {
  program
    .command("clinic:create")
    .description("Create a clinic (inactive, setup incomplete)")
    .requiredOption("--code <code>", "short unique slug, e.g. sharma-clinic")
    .requiredOption("--name <name>", "clinic name")
    .option("--timezone <tz>", "IANA timezone", "Asia/Kolkata")
    .option("--address <text>")
    .option("--phone <text>")
    .option("--email <email>")
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.createClinic({
          code: o.code,
          name: o.name,
          timezone: o.timezone,
          ...(o.address && { address: o.address }),
          ...(o.phone && { primaryPhone: o.phone }),
          ...(o.email && { email: o.email }),
        });
        console.log(`${r.created ? "Created" : "Already exists:"} clinic ${o.code}\nid: ${r.id}`);
      }),
    );

  program
    .command("clinic:show")
    .description("Show a clinic's status and members (read-only)")
    .requiredOption("--clinic <code>")
    .action((o) =>
      runCommand({ mutating: false }, async (p) => {
        const { clinic, members, missingAuth } = await p.showClinic({ clinicCode: o.clinic });
        const state = clinicAccessOf(clinic);
        const access = state === "suspended" ? `suspended (${clinic.suspensionReason})` : state;
        console.log(
          [
            `clinic ${clinic.code}  id ${clinic.id}`,
            `name:         ${clinic.name}`,
            `subscription: ${clinic.subscriptionStatus}`,
            `access:       ${access}`,
            `setup:        ${clinic.setupStatus}`,
            `members (${members.length}):`,
          ].join("\n"),
        );
        for (const m of members) {
          const roles = m.roles.map((r) =>
            r.status === "active" ? r.role : `${r.role}(${r.status})`,
          );
          const flags = [
            m.userStatus !== "active" && m.userStatus,
            m.mustChangePassword && "must-change-password",
            missingAuth.includes(m.userId) && "AUTH USER MISSING",
          ].filter(Boolean);
          console.log(
            `  ${m.mobileE164}  ${m.fullName}  [${roles.join(", ")}]${flags.length ? `  <${flags.join(", ")}>` : ""}`,
          );
        }
        if (missingAuth.length) process.exitCode = 1;
      }),
    );

  program
    .command("clinic:subscription")
    .description("Set a clinic's subscription status")
    .requiredOption("--clinic <code>")
    .addOption(
      new Option("--status <status>").choices(["active", "inactive"]).makeOptionMandatory(),
    )
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.setSubscription({ clinicCode: o.clinic, status: o.status });
        console.log(
          r.changed
            ? `Subscription of ${o.clinic} is now ${o.status}`
            : `Already ${o.status}; nothing changed`,
        );
      }),
    );

  program
    .command("clinic:suspend")
    .description("Suspend a clinic (blocks access; data is kept)")
    .requiredOption("--clinic <code>")
    .requiredOption("--reason <text>")
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        await p.suspend({ clinicCode: o.clinic, reason: o.reason });
        console.log(`Suspended ${o.clinic}`);
      }),
    );

  program
    .command("clinic:reinstate")
    .description("Lift a clinic's suspension")
    .requiredOption("--clinic <code>")
    .addOption(yes())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.reinstate({ clinicCode: o.clinic });
        console.log(
          r.changed ? `Reinstated ${o.clinic}` : `${o.clinic} is not suspended; nothing changed`,
        );
      }),
    );
}
