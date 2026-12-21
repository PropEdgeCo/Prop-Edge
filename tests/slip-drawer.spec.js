const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block", reducedMotion: "reduce" });

test("preview returns to research, removes an exact pick and opens the full slip", async ({ page }) => {
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
  await page.addInitScript(() => {
    if (!localStorage.getItem("prop-edge.draft")) {
      localStorage.setItem("prop-edge.draft", JSON.stringify([
        { name: "Fixture A", side: "Under", line: 21.5, mean: 19 },
        { name: "Fixture B", side: "Over", line: 12, mean: 13 },
      ]));
    }
  });
  await page.goto("/");
  const trigger = page.locator("#toggleSlip");
  const drawer = page.getByRole("dialog", { name: /Your parlay/ });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.locator(".quick [data-page=research]").click();
  await expect(page.locator("#research.active")).toBeVisible();
  const y = await page.evaluate(() => {
    window.scrollTo(0, 92);
    return window.scrollY;
  });
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(drawer).toContainText("Under 21.5");
  await expect(drawer).toContainText("No verified sportsbook offer");
  await expect(drawer.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  await trigger.click();
  await drawer.getByLabel("Remove Fixture A").press("Enter");
  await expect(drawer.getByLabel("Remove Fixture B")).toBeFocused();
  await expect(drawer.locator(".leg")).toHaveCount(1);
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await page.locator(".slip").click();
  await page.locator("#previewSlip").click();
  await expect(drawer.locator(".leg")).toHaveCount(1);
  await expect(drawer).toContainText("Over 12");
  await drawer.getByRole("button", { name: /Review & save/ }).click();
  await expect(page.locator("#parlay.reviewMode #legs")).toContainText("Fixture B");
  await expect(page.locator("#saveSlip")).toBeVisible();
  await page.locator(".quick [data-page=home]").click();
  await trigger.click();
  await drawer.getByLabel("Remove Fixture B").click();
  await expect(trigger).toBeHidden();
  await expect(drawer).toHaveCount(0);
  await expect(page.locator(".slip")).toBeFocused();
});
