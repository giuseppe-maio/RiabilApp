import { test, expect, button } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/components.html");
});

test("Editing, navigation, cancellation, reload and keyboard access", async ({ page: p }) => {
  const amount = p.getByLabel("Importo");
  await expect(button(p, "Rettifica")).toBeDisabled();
  await amount.fill("50");
  await expect(button(p, "Rettifica")).toBeEnabled();
  await p.getByLabel("Prenota").check();
  await expect(button(p, "Rettifica")).toBeDisabled();
  await button(p, "Altra area").click();
  await expect(button(p, "Resta")).toBeFocused();
  await p.keyboard.press("Escape");
  await expect(button(p, "Altra area")).toBeFocused();
  await expect(amount).toHaveValue("50");
  await button(p, "Annulla").click();
  await button(p, "Chiudi").click();
  expect(await p.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).toBe(true);
  await p.getByLabel("Prenota").uncheck();
  await amount.fill("");
  await expect(p.getByText("Modifiche non salvate")).toHaveCount(0);
  await amount.fill("12");
  await button(p, "Annulla").click();
  await button(p, "Esci senza salvare").click();
  await expect(amount).toHaveCount(0);
  expect(await p.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).toBe(true);
});
test("Explicit revocation and Esc to retain permission", async ({ page: p }) => {
  await button(p, "Revoca").click();
  await p.keyboard.press("Escape");
  await button(p, "Revoca").click();
  await button(p, "Revoca permesso").click();
  await expect(button(p, "Revocato")).toBeVisible();
});
test("Single POST, uncertain outcome and retry with the same key", async ({ page: p }) => {
  const keys: string[] = [];
  await p.route("**/api/v1/test", async (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length === 1) await route.abort();
    else await route.fulfill({ json: { id: "test", affected: 1 } });
  });
  await p.getByLabel("Importo").fill("32");
  await p.locator("form").evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(p.getByRole("alert")).toContainText("Esito da verificare");
  await button(p, "Rettifica").click();
  await expect(p.getByRole("status")).toContainText("Rettifica registrata");
  expect(keys.length).toBe(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});
test("Contrast for primary and destructive actions", async ({ page: p }) => {
  await button(p, "Revoca").click();
  for (const label of ["Revoca permesso", "Rettifica"]) {
    if (label === "Rettifica") {
      await p.keyboard.press("Escape");
      await p.getByLabel("Importo").fill("25");
    }
    const ratio = await button(p, label).evaluate((el) => {
      function lum(css: string) {
        return css
          .match(/\d+/g)!
          .map(Number)
          .map((c) => c / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
      }
      const st = getComputedStyle(el),
        a = lum(st.color),
        b = lum(st.backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  }
});
