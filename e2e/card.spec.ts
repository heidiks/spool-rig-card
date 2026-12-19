import { expect, test, type Locator, type Page } from "@playwright/test";
import { DEV_PASSWORD, DEV_USER, spoolmanSpools, spoolNamed } from "./ha";

const UPDATE_SCREENSHOTS = process.env.UPDATE_SCREENSHOTS === "1";
const CONFIRM_TIMEOUT = 40_000;

async function openDashboard(page: Page): Promise<Locator> {
  await page.goto("/");
  await page.locator("input[name=username]").fill(DEV_USER);
  await page.locator("input[name=password]").fill(DEV_PASSWORD);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => (document.querySelector("home-assistant") as { hass?: { connection?: unknown } } | null)?.hass?.connection);
  await page.goto("/lovelace/spools");
  const card = page.locator("spool-rig-card");
  await expect(card.locator("button.slot").first()).toBeVisible({ timeout: 30_000 });
  return card;
}

const slot = (card: Locator, name: string) => card.locator("button.slot", { hasText: name });
const opened = (card: Locator, name: string) => card.locator("ha-card .option", { hasText: name });

async function confirmed(card: Locator) {
  await expect(card.locator(".saving")).toHaveCount(0, { timeout: CONFIRM_TIMEOUT });
}

test("manages spools from the card", async ({ page }) => {
  const card = await openDashboard(page);

  await test.step("shows the seeded spools by slot and the opened list", async () => {
    await expect(slot(card, "Slot 1")).toContainText("PLA Matte Black");
    await expect(slot(card, "Slot 1")).toContainText("880 g");
    await expect(slot(card, "Hub 3")).toContainText("empty");
    await expect(opened(card, "TPU Blue")).toContainText("Shelf");
    if (UPDATE_SCREENSHOTS) await card.locator("ha-card").screenshot({ path: "images/slots-mobile.png" });
  });

  await test.step("loads a spool into an empty slot from the picker", async () => {
    await slot(card, "Hub 3").tap();
    await card.locator("dialog input[type=search]").fill("tpu");
    await expect(card.locator("dialog .option")).toHaveCount(1);
    await card.locator("dialog .option", { hasText: "TPU Blue" }).tap();
    await expect(slot(card, "Hub 3")).toContainText("TPU Blue");
    await confirmed(card);
    await expect.poll(async () => (await spoolNamed("TPU Blue")).location).toBe("Hub 3");
  });

  await test.step("swaps the spool in a slot and the old one goes to the opened list", async () => {
    await slot(card, "Slot 1").tap();
    await card.getByRole("button", { name: "Swap spool" }).tap();
    await card.locator("dialog .option", { hasText: "PLA Matte Black" }).filter({ hasText: "1000 g" }).tap();
    await expect(slot(card, "Slot 1")).toContainText("1000 g");
    await expect(opened(card, "PLA Matte Black")).toContainText("880 g");
    await confirmed(card);
    await expect
      .poll(async () =>
        (await spoolmanSpools())
          .filter((spool) => spool.filament.name === "PLA Matte Black")
          .map((spool) => [spool.remaining_weight, spool.location ?? ""])
          .sort(),
      )
      .toEqual([
        [1000, "Slot 1"],
        [880, ""],
      ]);
  });

  await test.step("unloads a slot", async () => {
    await slot(card, "Slot 2").tap();
    await card.getByRole("button", { name: "Unload" }).tap();
    await expect(slot(card, "Slot 2")).toContainText("empty");
    await expect(opened(card, "PETG White")).toBeVisible();
    await confirmed(card);
    await expect.poll(async () => (await spoolNamed("PETG White")).location ?? "").toBe("");
  });

  await test.step("logs slicer grams with a decimal comma from the opened list", async () => {
    await opened(card, "PETG White").tap();
    await card.locator("input[name=amount]").fill("12,5");
    await expect(card.locator("dialog")).toContainText("Remaining after: 348 g");
    await card.getByRole("button", { name: "Log usage" }).tap();
    await confirmed(card);
    await expect.poll(async () => (await spoolNamed("PETG White")).remaining_weight).toBeCloseTo(347.5);
  });

  await test.step("saves the weight read on a scale", async () => {
    await slot(card, "Slot 1").tap();
    await card.getByRole("tab", { name: "Weighed" }).tap();
    await card.locator("input[name=measured]").fill("689");
    await expect(card.locator("dialog")).toContainText("Empty spool: 189 g, from Spoolman");
    await expect(card.locator("dialog")).toContainText("Remaining after: 500 g");
    if (UPDATE_SCREENSHOTS) await page.screenshot({ path: "images/weigh-mobile.png" });
    await card.getByRole("button", { name: "Save weight" }).tap();
    await expect(slot(card, "Slot 1")).toContainText("500 g");
    await confirmed(card);
    await expect.poll(async () => (await spoolNamed("PLA Matte Black", "Slot 1")).remaining_weight).toBeCloseTo(500);
  });

  await test.step("archives a finished spool after confirming", async () => {
    await slot(card, "Hub 2").tap();
    await card.getByRole("button", { name: "Spool finished" }).tap();
    await card.getByRole("button", { name: "Archive spool" }).tap();
    await expect(slot(card, "Hub 2")).toContainText("empty");
    await confirmed(card);
    await expect
      .poll(async () => {
        const red = await spoolNamed("PLA+ Red");
        return [red.archived, red.location ?? ""];
      })
      .toEqual([true, ""]);
  });
});
