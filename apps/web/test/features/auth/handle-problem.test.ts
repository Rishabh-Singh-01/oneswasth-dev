import { describe, expect, it, vi } from "vitest";
import { routeProblem } from "../../../src/features/auth/handle-problem";
import { ApiError } from "../../../src/lib/api/client";

const deps = () => ({ logout: vi.fn(), navigate: vi.fn(), refreshMe: vi.fn() });

describe("routeProblem", () => {
  it("signs out as expired on unauthorized", () => {
    const d = deps();
    routeProblem(new ApiError("unauthorized", 401), {}, d);
    expect(d.logout).toHaveBeenCalledWith("expired");
  });

  it("signs out as deactivated on account_deactivated", () => {
    const d = deps();
    routeProblem(new ApiError("account_deactivated", 403), {}, d);
    expect(d.logout).toHaveBeenCalledWith("deactivated");
  });

  it("treats forbidden as 'no membership' only for the /me query", () => {
    const onMe = deps();
    routeProblem(new ApiError("forbidden", 403), { isMeQuery: true }, onMe);
    expect(onMe.logout).toHaveBeenCalledWith("deactivated");

    const elsewhere = deps();
    routeProblem(new ApiError("forbidden", 403), {}, elsewhere);
    expect(elsewhere.logout).not.toHaveBeenCalled();
  });

  it("sends password_change_required to the forced screen and refreshes /me", () => {
    const d = deps();
    routeProblem(new ApiError("password_change_required", 403), {}, d);
    expect(d.navigate).toHaveBeenCalledWith("/change-password", { replace: true });
    expect(d.refreshMe).toHaveBeenCalled();
  });

  it("sends clinic_inactive to the access gate and refreshes /me", () => {
    const d = deps();
    routeProblem(new ApiError("clinic_inactive", 403), {}, d);
    expect(d.navigate).toHaveBeenCalledWith("/inactive", { replace: true });
    expect(d.refreshMe).toHaveBeenCalled();
  });

  it("ignores other problems and non-API errors", () => {
    const d = deps();
    routeProblem(new ApiError("rate_limited", 429), {}, d);
    routeProblem(new ApiError("not_found", 404), {}, d);
    routeProblem(new Error("boom"), {}, d);
    expect(d.logout).not.toHaveBeenCalled();
    expect(d.navigate).not.toHaveBeenCalled();
    expect(d.refreshMe).not.toHaveBeenCalled();
  });
});
