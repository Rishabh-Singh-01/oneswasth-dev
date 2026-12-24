import { clinicAccessOf, DEFAULT_TIMEZONE } from "@oneswasth/shared";
import { type Command, Option } from "commander";
import type { Platform } from "../../modules/platform";
import { yesOption } from "../options";
import { runCommand } from "../runtime";

function createCommand(program: Command): void {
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
}

type Shown = Awaited<ReturnType<Platform["showClinic"]>>;

function memberLine(m: Shown["members"][number], authMissing: boolean): string {
  const roles = m.roles.map((r) => (r.status === "active" ? r.role : `${r.role}(${r.status})`));
  const flags = [
    m.userStatus !== "active" && m.userStatus,
    m.mustChangePassword && "must-change-password",
    authMissing && "AUTH USER MISSING",
  ].filter(Boolean);
  const suffix = flags.length ? `  <${flags.join(", ")}>` : "";
  return `  ${m.mobileE164}  ${m.fullName}  [${roles.join(", ")}]${suffix}`;
}

function printClinic({ clinic, members, missingAuth }: Shown): void {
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
      ...members.map((m) => memberLine(m, missingAuth.includes(m.userId))),
    ].join("\n"),
  );
}

function showCommand(program: Command): void {
  program
    .command("clinic:show")
    .description("Show a clinic's status and members (read-only)")
    .requiredOption("--clinic <code>")
    .action((o) =>
      runCommand({ mutating: false }, async (p) => {
        const shown = await p.showClinic({ clinicCode: o.clinic });
        printClinic(shown);
        if (shown.missingAuth.length) {
          process.exitCode = 1;
        }
      }),
    );
}

function subscriptionCommand(program: Command): void {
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
}

function suspendCommand(program: Command): void {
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
}

function reinstateCommand(program: Command): void {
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

export function registerClinicCommands(program: Command): void {
  createCommand(program);
  showCommand(program);
  subscriptionCommand(program);
  suspendCommand(program);
  reinstateCommand(program);
}
