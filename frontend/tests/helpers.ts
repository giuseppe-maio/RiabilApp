import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend<{ browserErrors: void }>({
  browserErrors: [
    async ({ page }, use, info) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (["error", "warning"].includes(m.type()) && !/Failed to load resource|net::ERR_/.test(m.text()))
          errors.push(m.text());
      });
      await use();
      if (!page.isClosed() && (errors.length || info.status !== info.expectedStatus)) {
        await page
          .screenshot({
            path: info.outputPath("error.png"),
            mask: [page.locator(".reference, input[name=token]")],
            timeout: 3000,
          })
          .catch(() => {});
      }
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
export const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
export async function go(p: Page, name: string) {
  const tiles = p.getByRole("navigation", { name: "Area di lavoro" });
  if (!(await tiles.isVisible())) await button(p, "Home").click();
  await tiles.getByRole("button", { name, exact: true }).click();
}
export async function login(p: Page, center: boolean) {
  await p.goto("/");
  await button(p, center ? "Entra nello studio medico" : "Entra come professionista").click();
  await expect(p.getByRole("heading", { level: 1 })).toHaveText("Home");
}
export async function loginToAgenda(p: Page, center: boolean) {
  await login(p, center);
  await go(p, "Agenda");
  await expect(p.locator(".week-grid")).toBeVisible();
}
export async function snapshot(p: Page, name: string) {
  if (process.env.RIABIL_CAPTURE) {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: "ui-evidence/" + process.env.RIABIL_CAPTURE + "/" + name + ".png",
      fullPage: true,
      mask: [p.locator(".reference, input[name=token]")],
    });
  }
}
export async function fit(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
}
export const visitDay = process.env.RIABIL_DAY;
export const groupMonth = process.env.RIABIL_MONTH;
