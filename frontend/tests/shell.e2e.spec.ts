import { test, expect, button, login, go, fit, snapshot } from "./helpers";

test("Failed login, keyboard navigation and switching organizations", async ({ page: p }) => {
  await p.goto("/?accesso=fallito");
  await expect(p.getByRole("alert")).toContainText("Accesso fallito");
  await login(p, true);
  await p.getByLabel("Filtra per stanza").selectOption({ label: "Stanza B" });
  await expect(p.locator(".week-grid thead")).not.toContainText("Stanza A");
  for (const name of [
    "Gestione quotidiana",
    "Posturale di gruppo",
    "Amministrazione",
    "Regole e comunicazioni",
    "Report",
    "Agenda",
  ]) {
    await button(p, name).focus();
    await p.keyboard.press("Enter");
    await expect(p.locator("main h1")).toBeFocused();
    await expect(p.locator("h1")).toHaveCount(1);
  }
  await go(p, "Cambia profilo");
  await button(p, "Entra nello studio").click();
  await p.locator(".week-grid").waitFor();
  await expect(p.getByText("Stanza B", { exact: true })).toHaveCount(0);
  await expect(p.getByText("Paziente Celeste", { exact: true })).toHaveCount(0);
  await go(p, "Cambia profilo");
  await button(p, "Entra nel centro").click();
  await expect(p.getByLabel("Filtra per stanza")).toHaveValue("");
});
test("Compact menu and catalog", async ({ page: p }) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await login(p, true);
  await snapshot(p, "mobile");
  await fit(p);
  await p.getByRole("button", { name: /Catalogo prestazioni/ }).click();
  await expect(p.locator("caption")).toBeVisible();
  await p.keyboard.press("Escape");
  await button(p, "Menu").click();
  await p.keyboard.press("Escape");
  await expect(button(p, "Menu")).toBeFocused();
  await go(p, "Report");
  await expect(p.getByRole("heading", { level: 1 })).toHaveText("Report");
  await go(p, "Cambia profilo");
  await expect(button(p, "Entra nello studio")).toBeVisible();
});
