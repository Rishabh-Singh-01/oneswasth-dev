import { expect, type Page, test } from "@playwright/test";
import { e2eData } from "./data";
import { newPerson, signIn } from "./helpers";

const DOCTOR = "User doctor";
const PATIENT = "Gauri Naik";
const WHAT = "Repeat fasting sugar";

/** One page that says "Report". */
const PDF = Buffer.from(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF`);

const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const listed = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title });

test("a patient is asked back, and their papers are kept", async ({ page, browser }) => {
  const { returningReception, returningDoctor } = e2eData();
  await signIn(page, returningReception);
  const room = await newPerson(browser, returningDoctor);

  await test.step("the doctor sees a walk-in and adds a photo of the prescription and a report", async () => {
    await page.goto("/patients/new");
    await page.getByLabel(/^Full name/).fill(PATIENT);
    await page.getByLabel(/^Doctor/).selectOption({ index: 1 });
    await page.getByRole("button", { name: "Register and add to queue" }).click();
    await room.goto("/my-queue");
    await room.getByRole("button", { name: `Mark consulting: ${PATIENT}` }).click();
    await room.getByRole("link", { name: "Open visit detail" }).click();

    await room.getByRole("button", { name: "Add prescription" }).click();
    const dialog = room.getByRole("dialog");
    // A real picture, which the browser turns into a JPEG.
    const photo = { name: "rx.png", mimeType: "image/png", buffer: await page.screenshot() };
    await dialog.locator('input[type="file"]').setInputFiles(photo);
    await dialog.getByLabel(/^Name/).fill("Fever Rx");
    await dialog.getByRole("button", { name: "Upload", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(listed(room, "Fever Rx")).toBeVisible();

    await room.getByRole("button", { name: "Add medical report" }).click();
    await dialog
      .locator('input[type="file"]')
      .setInputFiles({ name: "cbc.pdf", mimeType: "application/pdf", buffer: PDF });
    await dialog.getByLabel(/^Name/).fill("Blood count");
    await dialog.getByRole("button", { name: "Upload", exact: true }).click();
    await expect(listed(room, "Blood count")).toBeVisible();
  });

  await test.step("the photo that was stored shows", async () => {
    await room.getByRole("button", { name: "Preview: Fever Rx" }).click();
    const image = room.getByRole("dialog").getByRole("img", { name: "Fever Rx" });
    await expect(image).toBeVisible();
    expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100);
    await room.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  });

  await test.step("the doctor asks them back today; reception sees it without a reload", async () => {
    await page.goto("/follow-ups");
    await expect(page.getByText("Nothing here")).toBeVisible();
    await room.getByRole("button", { name: "Create follow-up" }).click();
    const dialog = room.getByRole("dialog");
    const due = dialog.getByLabel(/^Due date/);
    await due.fill((await due.getAttribute("min")) ?? "");
    await dialog.getByLabel(/^Instructions/).fill(WHAT);
    await dialog.getByRole("button", { name: "Save follow-up" }).click();
    await expect(row(page, PATIENT)).toContainText(WHAT);
    await expect(row(page, PATIENT)).toContainText("Due today");
    await room.goto("/my-queue");
    await expect(room.getByText(WHAT)).toBeVisible();
    await expect(room.getByText(/^2 on file/)).toBeVisible();
    await room.getByRole("button", { name: "Mark completed" }).click();
    await expect(room.getByText("No one in consultation")).toBeVisible();
  });

  await test.step("reception books from the follow-up; the visit it leads to completes it", async () => {
    await page.getByRole("button", { name: `Book appointment: ${PATIENT}` }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel(/^Doctor/).locator("option:checked")).toHaveText(DOCTOR);
    await dialog.getByRole("group", { name: /^Time/ }).locator("label").first().click();
    await dialog.getByRole("button", { name: "Book appointment" }).click();
    await expect(row(page, PATIENT)).toContainText("Booked");

    await page.goto("/appointments");
    await page.getByRole("button", { name: `Confirm arrival: ${PATIENT}` }).click();
    await page.getByRole("button", { name: `Add to queue: ${PATIENT}` }).click();
    // Known already: it was booked for this follow-up, so nobody is asked.
    await expect(page.getByRole("dialog").getByRole("checkbox")).toHaveCount(0);
    await page.getByRole("dialog").getByRole("button", { name: "Add to queue" }).click();
    await room.getByRole("button", { name: `Mark consulting: ${PATIENT}` }).click();
    await room.getByRole("button", { name: "Mark completed" }).click();
    await expect(room.getByText("No one in consultation")).toBeVisible();
    await page.goto("/follow-ups?view=completed");
    await expect(row(page, PATIENT)).toContainText("completed by");
  });

  await test.step("a wrong upload disappears for the doctor too, and can be found by reception", async () => {
    await page.goto("/patients");
    await page.getByRole("link", { name: PATIENT, exact: true }).click();
    await page.waitForURL(/\/patients\/[0-9a-f-]+$/);
    await room.goto(page.url());
    for (const screen of [page, room]) {
      await screen.getByRole("link", { name: /^Documents/ }).click();
      await expect(listed(screen, "Blood count")).toBeVisible();
    }
    await page.getByRole("button", { name: "More actions: Blood count" }).click();
    await page.getByRole("menuitem", { name: "Entered in error" }).click();
    await page
      .getByRole("dialog")
      .getByLabel(/^Reason/)
      .fill("Another patient");
    await page.getByRole("dialog").getByRole("button", { name: "Mark as error" }).click();
    await expect(listed(room, "Blood count")).toBeHidden(); // no reload
    await page.getByRole("button", { name: "Show 1 entry made in error" }).click();
    await expect(listed(page, "Blood count")).toContainText("Another patient");
  });
});
