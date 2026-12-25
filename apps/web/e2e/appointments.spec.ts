import { expect, type Page, test } from "@playwright/test";
import { e2eData } from "./data";
import { newPerson, signIn } from "./helpers";

const DOCTOR = "User doctor";
const BOOKED = "Esha Gokhale";
const WALK_IN = "Farhan Shaikh";

const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const nextDay = (date: string): string =>
  new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);

/** Books the first free time of the day on screen, for someone the clinic already knows. */
async function book(page: Page, name: string) {
  await page.getByRole("button", { name: "New appointment" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox", { name: /^Patient/ }).click();
  await dialog.getByRole("button", { name }).click();
  await chooseTimeAndBook(page);
}
async function chooseTimeAndBook(page: Page) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Doctor/).selectOption({ label: DOCTOR });
  // The radio itself is only for the keyboard and screen readers; people press its label.
  await dialog.getByRole("group", { name: /^Time/ }).locator("label").first().click();
  await dialog.getByRole("button", { name: "Book appointment" }).click();
  await expect(dialog).toBeHidden();
}

test("an appointment from booking to completed, and one that a doctor's leave affects", async ({
  page,
  browser,
}) => {
  const { bookedReception, bookedDoctor, bookedOwner } = e2eData();
  await signIn(page, bookedReception);
  const room = await newPerson(browser, bookedDoctor);
  await room.goto("/my-appointments");
  await expect(room.getByText("No appointments today")).toBeVisible();

  await test.step("reception registers someone new and books them for today; the doctor sees it", async () => {
    await page.goto("/appointments");
    await page.getByRole("button", { name: "New appointment" }).click();
    const booking = page.getByRole("dialog");
    await booking.getByRole("searchbox", { name: /^Patient/ }).click();
    await booking.getByRole("link", { name: /Register/ }).click();
    await page.getByLabel(/^Full name/).fill(BOOKED);
    await page.getByRole("button", { name: "Register patient" }).click();
    await page.getByRole("link", { name: "Book appointment" }).click();
    await chooseTimeAndBook(page);
    await expect(row(page, BOOKED)).toContainText("Scheduled");
    await expect(row(room, BOOKED)).toContainText("Scheduled"); // no reload
  });

  await test.step("a walk-in is already waiting when they arrive; the arrival puts them in no queue", async () => {
    await page.goto("/patients/new");
    await page.getByLabel(/^Full name/).fill(WALK_IN);
    await page.getByLabel(/^Doctor/).selectOption({ index: 1 });
    await page.getByRole("button", { name: "Register and add to queue" }).click();
    await expect(page.getByText(`Added to the queue of ${DOCTOR} at #`)).toBeVisible();

    await page.goto("/appointments");
    await page.getByRole("button", { name: `Confirm arrival: ${BOOKED}` }).click();
    await expect(page.getByText(`${BOOKED} has arrived`, { exact: true })).toBeVisible();
    await expect(row(room, BOOKED)).toContainText("Arrived");
    await room.goto("/my-queue");
    await expect(room.getByRole("heading", { name: "Waiting (1)" })).toBeVisible();
  });

  await test.step("added to the queue they wait behind the walk-in, with the time as visit type", async () => {
    await page.getByRole("button", { name: `Add to queue: ${BOOKED}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Add to queue" }).click();
    await expect(room.getByRole("heading", { name: "Waiting (2)" })).toBeVisible();
    const waiting = room.getByRole("table").getByRole("row");
    await expect(waiting.nth(1)).toContainText(WALK_IN);
    await expect(waiting.nth(2)).toContainText(BOOKED);
    await expect(waiting.nth(2)).toContainText(/Appt · \d+:\d\d [ap]m/);
  });

  await test.step("the doctor completes the visit, and with it the appointment", async () => {
    await room.getByRole("button", { name: `Mark consulting: ${BOOKED}` }).click();
    await expect(room.getByRole("region", { name: BOOKED })).toBeVisible();
    await room.getByRole("button", { name: "Mark completed" }).click();
    await expect(room.getByText("No one in consultation")).toBeVisible();
    await page.getByRole("link", { name: /^Completed/ }).click();
    await expect(row(page, BOOKED)).toContainText("Completed");
  });

  await test.step("the owner adds leave for tomorrow; reception sees who is affected and keeps them", async () => {
    await page.goto("/appointments");
    const tomorrow = nextDay(await page.locator('header input[type="date"]').inputValue());
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page.locator('header input[type="date"]')).toHaveValue(tomorrow);
    await book(page, WALK_IN);
    await expect(row(page, WALK_IN)).toContainText("Scheduled");

    const office = await newPerson(browser, bookedOwner);
    await office.goto("/setup/doctors");
    await office.getByRole("link", { name: DOCTOR }).click();
    await office.getByRole("link", { name: /schedule/i }).click();
    await office.getByRole("button", { name: "Add a day" }).click();
    await office.getByRole("dialog").getByLabel(/^Date/).fill(tomorrow);
    await office.getByRole("dialog").getByRole("button", { name: "Add day" }).click();
    await expect(office.getByText("On leave")).toBeVisible();

    await expect(row(page, WALK_IN)).toContainText("Doctor on leave"); // no reload
    await page.getByRole("link", { name: /^Needs attention/ }).click();
    await page.getByRole("button", { name: `Keep: ${WALK_IN}` }).click();
    await expect(page.getByText("Nothing needs attention")).toBeVisible();
  });
});
