import { expect, type Page, test } from "@playwright/test";
import { e2eData } from "./data";
import { newPerson, signIn } from "./helpers";

const DOCTOR = "User doctor";
const waiting = (page: Page) =>
  page
    .getByRole("region", { name: DOCTOR, exact: true })
    .getByRole("table")
    .getByRole("row")
    .getByRole("link");

/** Registers a new patient and puts them in the doctor's queue, as reception does at the desk. */
async function registerWalkIn(page: Page, name: string) {
  await page.goto("/patients/new");
  await page.getByLabel(/^Full name/).fill(name);
  await page
    .getByLabel(/^Doctor/)
    .selectOption({ label: `${DOCTOR} · Available · ${await count(page)} waiting` });
  await page.getByRole("button", { name: "Register and add to queue" }).click();
  await expect(page.getByText(`Added to the queue of ${DOCTOR} at #`)).toBeVisible();
}
const count = async (page: Page) => {
  const option = page.getByRole("option", { name: new RegExp(`^${DOCTOR} · `) });
  return /(\d+) waiting/.exec((await option.textContent()) ?? "")?.[1] ?? "0";
};

/**
 * Holds each page's next "start consulting" until every page has sent one, so they really reach the
 * API together. Returns a function that waits for the status codes.
 */
async function meetAtTheApi(pages: Page[]) {
  const START = "**/start-consulting";
  let open: () => void = () => undefined;
  const everyone = new Promise<void>((resolve) => {
    open = resolve;
  });
  let here = 0;
  const answers = pages.map((p) =>
    p.waitForResponse(
      (r) => r.url().endsWith("/start-consulting") && r.request().method() === "POST",
    ),
  );
  for (const p of pages) {
    await p.route(START, async (route) => {
      if (route.request().method() === "POST") {
        here += 1;
        if (here === pages.length) {
          open();
        }
        await everyone;
      }
      await route.continue();
    });
  }
  return async () => {
    const codes = (await Promise.all(answers)).map((r) => r.status());
    await Promise.all(pages.map((p) => p.unroute(START)));
    return codes;
  };
}

test("a walk-in day, with reception and the doctor on two computers", async ({ page, browser }) => {
  const { reception, doctor } = e2eData();
  await signIn(page, reception);
  const room = await newPerson(browser, doctor);
  await room.goto("/my-queue");
  await expect(room.getByText(/^Live · /)).toBeVisible();

  await test.step("walk-ins are registered and appear at the doctor's without a reload", async () => {
    for (const name of ["Asha Pawar", "Bharat Jadhav", "Chitra Naik"]) {
      await registerWalkIn(page, name);
    }
    await expect(room.getByRole("heading", { name: "Waiting (3)" })).toBeVisible();
  });

  await test.step("reception changes the order; the doctor sees it", async () => {
    await page.goto("/queue");
    await page.getByRole("button", { name: "Move Bharat Jadhav up" }).click();
    await expect(waiting(page)).toHaveText(["Bharat Jadhav", "Asha Pawar", "Chitra Naik"]);
    await expect(
      room.getByRole("table").getByRole("link", { name: /^(?!View profile)/ }),
    ).toHaveText(["Bharat Jadhav", "Asha Pawar", "Chitra Naik"]);
  });

  await test.step("the doctor calls the first patient; reception sees who is inside", async () => {
    await room.getByRole("button", { name: "Mark consulting: Bharat Jadhav" }).click();
    await expect(room.getByRole("region", { name: "Bharat Jadhav" })).toBeVisible();
    await expect(page.getByText("Consulting now")).toBeVisible();
    await expect(waiting(page)).toHaveText(["Asha Pawar", "Chitra Naik"]);
  });

  await test.step("reception marks the wrong patient, and Undo puts everybody back", async () => {
    await page.getByRole("button", { name: "Mark consulting: Chitra Naik" }).click();
    await expect(page.getByText(/visit of Bharat Jadhav completed/)).toBeVisible();
    await expect(room.getByRole("region", { name: "Chitra Naik" })).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(room.getByRole("region", { name: "Bharat Jadhav" })).toBeVisible();
    // Back in front: that is where someone sent out of the room waits.
    await expect(waiting(page)).toHaveText(["Chitra Naik", "Asha Pawar"]);
  });

  await test.step("both press next at the same moment: one patient goes in, one is refused", async () => {
    const answers = await meetAtTheApi([page, room]);
    await page.getByRole("button", { name: "Mark consulting: Chitra Naik" }).click();
    await room.getByRole("button", { name: "Mark consulting: Asha Pawar" }).click();
    expect((await answers()).sort()).toEqual([200, 409]);
    const refused = (p: Page) => p.getByText(/changed by someone else/).waitFor();
    await Promise.any([refused(page), refused(room)]);
    await expect(waiting(page)).toHaveCount(1);
    await expect(room.getByRole("heading", { name: "Waiting (1)" })).toBeVisible();
  });

  await test.step("an absent doctor gets nobody new, and keeps who is waiting", async () => {
    await room.getByRole("combobox", { name: "Availability" }).selectOption("absent");
    await expect(page.getByText(/The 1 waiting patient stays/)).toBeVisible();
    await room.getByRole("combobox", { name: "Availability" }).selectOption("available");
    await expect(page.getByText(/The 1 waiting patient stays/)).toBeHidden();
  });

  await test.step("without a network nothing is offered, and the queue catches up afterwards", async () => {
    await page.context().setOffline(true);
    await expect(page.getByText("No internet connection")).toBeVisible();
    await expect(page.getByRole("button", { name: "Mark completed" })).toBeDisabled();
    await room.getByRole("button", { name: "Mark completed" }).click();
    await expect(room.getByText("No one in consultation")).toBeVisible();
    await page.context().setOffline(false);
    await expect(
      page.getByRole("region", { name: DOCTOR, exact: true }).getByText("No one in consultation"),
    ).toBeVisible();
    await expect(page.getByText("No internet connection")).toBeHidden();
  });

  await test.step("closing the day blocks new patients until reception reopens it", async () => {
    await page.getByRole("button", { name: "Close clinic day" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("1 visit waiting in queues")).toBeVisible();
    await dialog.getByRole("button", { name: "Close day" }).click();
    await expect(room.getByText(/Clinic day closed at/)).toBeVisible();

    await page.getByRole("link", { name: "Add walk-in" }).click();
    await page.getByRole("button", { name: "Use this patient: Bharat Jadhav" }).click();
    const add = page.getByRole("dialog").getByRole("button", { name: "Add to queue" }).last();
    await expect(add).toBeDisabled();
    await page.getByRole("dialog").getByRole("button", { name: "Reopen day" }).click();
    await expect(add).toBeEnabled();
    await page
      .getByRole("dialog")
      .getByLabel(/^Doctor/)
      .selectOption({ index: 1 });
    await add.click();
    await expect(page).toHaveURL(/\/queue$/);
    await expect(page.getByText(/^Bharat Jadhav added to the queue of/)).toBeVisible();
  });
});
