import { useTranslation } from "react-i18next";
import { Navigate, Outlet } from "react-router";
import { FullPageSpinner } from "../../../components/FullPageSpinner";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { ApiError, errorKey } from "../../../lib/api/client";
import { useAuth } from "../auth-context";
import { currentLogoutPath } from "../logout";
import { isSetupMode } from "../roles";
import { useMe } from "../use-me";

export type GateKind = "ok" | "setup" | "change-password" | "inactive";

type Resolved =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: GateKind }
  | { kind: "error"; error: unknown; retry: () => void };

/**
 * Where the signed-in state sends you, in the same order as the API pipeline:
 * no session -> login, then password change, then clinic access, then the app.
 */
function useGate(): Resolved {
  const auth = useAuth();
  const me = useMe();
  if (auth.status === "loading") {
    return { kind: "loading" };
  }
  if (auth.status === "signedOut") {
    return { kind: "login" };
  }
  if (me.isPending) {
    return { kind: "loading" };
  }
  if (me.isError) {
    // 401/403 are handled globally (we are signing out); stay on the spinner meanwhile.
    const e = me.error;
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      return { kind: "loading" };
    }
    // A failed refetch keeps the page as it is: someone may be typing in it.
    if (!me.data) {
      return { kind: "error", error: e, retry: () => void me.refetch() };
    }
  }
  if (me.data.user.mustChangePassword) {
    return { kind: "change-password" };
  }
  if (isSetupMode(me.data)) {
    return { kind: "setup" };
  }
  if (me.data.clinic.access !== "active") {
    return { kind: "inactive" };
  }
  return { kind: "ok" };
}

const PATH: Record<"login" | GateKind, string> = {
  login: "/login",
  "change-password": "/change-password",
  inactive: "/inactive",
  setup: "/",
  ok: "/",
};

/** Layout route: renders its children only in an `allow` state, otherwise redirects. */
export function Gate({ allow }: { allow: GateKind | readonly GateKind[] }) {
  const { t } = useTranslation(["common", "errors"]);
  const gate = useGate();
  const allowed: readonly GateKind[] = typeof allow === "string" ? [allow] : allow;
  if (gate.kind === "loading") {
    return <FullPageSpinner />;
  }
  if (gate.kind === "error") {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-gutter-lg p-page-margin">
        <Alert
          variant="error"
          action={
            <Button size="sm" variant="secondary" onClick={gate.retry}>
              {t("common:retry")}
            </Button>
          }
        >
          {t(errorKey(gate.error))}
        </Alert>
      </main>
    );
  }
  if (allowed.includes(gate.kind as GateKind)) {
    return <Outlet />;
  }
  return <Navigate to={gate.kind === "login" ? currentLogoutPath() : PATH[gate.kind]} replace />;
}
