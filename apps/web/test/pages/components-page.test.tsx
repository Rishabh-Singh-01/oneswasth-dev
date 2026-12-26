import { screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { initI18n, loadAppTexts } from "../../src/i18n";
import { ComponentsPage } from "../../src/pages/dev/ComponentsPage";
import { renderWithProviders } from "../render";

beforeAll(async () => {
  await initI18n();
  await loadAppTexts();
});

describe("ComponentsPage (design-system catalog)", () => {
  it("renders every section with a heading", async () => {
    renderWithProviders(<ComponentsPage />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Components" }),
    ).toBeInTheDocument();
    for (const name of [
      "Tokens",
      "Buttons",
      "Badges",
      "Alerts",
      "Forms",
      "Cards",
      "Table",
      "Tabs",
      "Dialog",
      "Layout",
      "Queue",
      "Appointments",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { level: 1, name: "Components" })).toBeInTheDocument();
  });
});
