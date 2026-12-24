import { clinicAccessOf, DEFAULT_TIMEZONE } from "@oneswasth/shared";
import { type Command, Option } from "commander";
import { yesOption } from "../options";
import { runCommand } from "../runtime";

export function registerClinicCommands(program: Command): void {
  program
    .command("clinic:create")
    .description("Create a clinic (inactive, setup incomplete)")
    .requiredOption("--code <code>", "short unique slug, e.g. sharma-clinic")
    .requiredOption("--name <name>", "clinic name")
    .option("--timezone <tz>", "IANA timezone", DEFAULT_TIMEZONE)
    .option("--address <text>")
    .option("--phone <text>")
    .option("--email <email>")
    .addOption(yesOption())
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
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: GEN-FN-1 — one linear print of the clinic summary; splitting would only move the branches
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
        if (missingAuth.length) {
          process.exitCode = 1;
        }
      }),
    );

  program
    .command("clinic:subscription")
    .description(
      "Set a clinic's subscription status (activating needs the owner's setup to be complete)",
    )
    .requiredOption("--clinic <code>")
    .addOption(
      new Option("--status <status>").choices(["active", "inactive"]).makeOptionMandatory(),
    )
    .option("--force", "activate even though the setup checklist is incomplete")
    .addOption(yesOption())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.setSubscription({
          clinicCode: o.clinic,
          status: o.status,
          force: Boolean(o.force),
        });
        console.log(
          r.changed
            ? `Subscription of ${o.clinic} is now ${o.status}`
            : `Already ${o.status}; nothing changed`,
        );
        if (r.forced) {
          console.log(
            `WARNING: activated with setup incomplete (missing: ${r.missing.join(", ")})`,
          );
        }
      }),
    );

  program
    .command("clinic:suspend")
    .description("Suspend a clinic (blocks access; data is kept)")
    .requiredOption("--clinic <code>")
    .requiredOption("--reason <text>")
    .addOption(yesOption())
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
    .addOption(yesOption())
    .action((o) =>
      runCommand({ mutating: true, yes: o.yes }, async (p) => {
        const r = await p.reinstate({ clinicCode: o.clinic });
        console.log(
          r.changed ? `Reinstated ${o.clinic}` : `${o.clinic} is not suspended; nothing changed`,
        );
      }),
    );
}
