import { expect, test } from "@playwright/test";
import { e2eData } from "./data";
import { newPerson, signIn } from "./helpers";

const NAME = "Divya Salunkhe";
const NOTE = "Viral fever, day three. Rest and fluids.";
const AMENDMENT = "Blood count advised if the fever lasts.";

test("a doctor's notes on a visit, seen by reception as they are saved", async ({
  page,
  browser,
}) => {
  const { notesReception, notesDoctor } = e2eData();
  await signIn(page, notesReception);
  const room = await newPerson(browser, notesDoctor);
  await room.goto("/my-queue");
  await expect(room.getByText(/^Live · /)).toBeVisible();

  await test.step("a walk-in goes in to the doctor, who opens the visit", async () => {
    await page.goto("/patients/new");
    await page.getByLabel(/^Full name/).fill(NAME);
    await page.getByLabel(/^Doctor/).selectOption({ index: 1 });
    await page.getByRole("button", { name: "Register and add to queue" }).click();
    await room.getByRole("button", { name: `Mark consulting: ${NAME}` }).click();
    await expect(room.getByText("First completed visit at this clinic.")).toBeVisible();
    await room.getByRole("link", { name: "Open visit detail" }).click();
    await expect(room.getByRole("textbox", { name: "Note" })).toBeVisible();
  });

  await test.step("reception opens the same visit from the profile, without a box to write in", async () => {
    await page.goto("/patients");
    await page.getByRole("link", { name: NAME, exact: true }).click();
    await page.getByRole("link", { name: "Open today's visit" }).click();
    await expect(page.getByText("View only for reception")).toBeVisible();
    await expect(page.getByText("No notes recorded")).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
  });

  await test.step("without a network nothing is lost; saved again, it is there once and reception sees it", async () => {
    await room.getByRole("textbox", { name: "Note" }).fill(NOTE);
    await room.context().setOffline(true);
    await room.getByRole("button", { name: "Save note" }).click();
    await expect(room.getByText("Could not save")).toBeVisible();
    await expect(room.getByRole("textbox", { name: "Note" })).toHaveValue(NOTE);
    await room.context().setOffline(false);
    await room.getByRole("button", { name: "Save note" }).click();
    await expect(room.getByText("Note saved")).toBeVisible();
    await expect(page.getByText(NOTE)).toBeVisible(); // no reload
    await expect(page.getByRole("article")).toHaveCount(1);
  });

  await test.step("reception completes the visit; the doctor still amends the note", async () => {
    await page.getByRole("button", { name: "Mark completed" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Mark completed" }).click();
    await expect(page.getByText(`Visit of ${NAME} completed`)).toBeVisible();
    await expect(room.getByRole("button", { name: "Mark completed" })).toBeHidden();

    await room.getByRole("button", { name: "Add amendment" }).click();
    await room.getByRole("textbox", { name: "Amendment" }).fill(AMENDMENT);
    await room.getByRole("link", { name: "Back to the patient's visits" }).click();
    await room.getByRole("button", { name: "Keep writing" }).click();
    await room.getByRole("button", { name: "Save amendment" }).click();
    await expect(page.getByRole("article")).toHaveText([
      new RegExp(`Original.*${NOTE}`),
      new RegExp(`Amendment.*${AMENDMENT}`),
    ]);
  });

  await test.step("the history shows the note to the doctor, and to reception only that there is one", async () => {
    const answer = page.waitForResponse((r) => /\/patients\/[^/]+\/visits/.test(r.url()) && r.ok());
    await page.getByRole("link", { name: "Back to the patient's visits" }).click();
    await page.reload();
    await expect(page.getByText("Has notes")).toBeVisible();
    expect(await (await answer).text()).not.toMatch(/Viral|notePreview|reason/);

    await room.getByRole("link", { name: "Back to the patient's visits" }).click();
    await expect(room.getByText(NOTE)).toBeVisible();
    await expect(room.getByText("+1 amendment")).toBeVisible();
    await room.goto("/patient-search");
    await expect(room.getByText("Recently seen")).toBeVisible();
    await expect(room.getByRole("link", { name: NAME, exact: true })).toBeVisible();
  });
});
