import { test, expect, button, login, go, fit, snapshot } from "./helpers";

test("Failed login, keyboard navigation and switching organizations", async ({ page: p }) => {
  await p.goto("/?accesso=fallito");
  await expect(p.getByRole("alert")).toContainText("Accesso fallito");
  await expect(p.getByRole("heading", { level: 2 })).toHaveText(["Professionista", "Studio medico"]);
  await expect(button(p, "Home")).toHaveCount(0);
  await login(p, true);
  await expect(p.getByRole("banner").getByRole("navigation")).toHaveCount(0);
  await go(p, "Agenda");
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
    await button(p, "Home").press("Enter");
    await expect(p.locator("main h1")).toHaveText("Home");
    await expect(p.locator("main h1")).toBeFocused();
    await button(p, name).press("Enter");
    await expect(p.getByRole("navigation", { name: "Area di lavoro" })).toHaveCount(0);
    await expect(p.locator("main h1")).toBeFocused();
    await expect(p.locator("h1")).toHaveCount(1);
  }
  await expect(p.getByLabel("Filtra per stanza").locator("option:checked")).toHaveText("Stanza B");
  await button(p, "Cambia profilo").click();
  await button(p, "Entra come professionista").click();
  await expect(button(p, "Posturale di gruppo")).toHaveCount(0);
  await go(p, "Agenda");
  await p.locator(".week-grid").waitFor();
  await expect(p.getByText("Stanza B", { exact: true })).toHaveCount(0);
  await expect(p.getByText("Paziente Celeste", { exact: true })).toHaveCount(0);
  await button(p, "Cambia profilo").click();
  await button(p, "Entra nello studio medico").click();
  await go(p, "Agenda");
  await expect(p.getByLabel("Filtra per stanza")).toHaveValue("");
});
test("Mobile tiles, catalog and profile switch", async ({ page: p }) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await login(p, true);
  await snapshot(p, "mobile");
  await fit(p);
  await p.setViewportSize({ width: 320, height: 800 });
  await fit(p);
  const home = await button(p, "Home").boundingBox();
  const switchProfile = await button(p, "Cambia profilo").boundingBox();
  expect(switchProfile!.y).toBe(home!.y);
  await snapshot(p, "center-320");
  await expect(button(p, "Menu")).toHaveCount(0);
  const catalog = p.getByRole("button", { name: /Catalogo prestazioni/ });
  await catalog.click();
  await expect(p.locator("caption")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(catalog).toBeFocused();
  await go(p, "Report");
  await expect(p.getByRole("heading", { level: 1 })).toHaveText("Report");
  await catalog.click();
  await button(p, "Home").click();
  await expect(p.locator("caption")).toBeHidden();
  await expect(button(p, "Regole e comunicazioni")).toBeVisible();
  await button(p, "Cambia profilo").click();
  await button(p, "Entra come professionista").click();
  await expect(button(p, "Agenda")).toBeVisible();
  await fit(p);
  await p.setViewportSize({ width: 360, height: 800 });
  await snapshot(p, "practice-mobile");
});
