import { test, expect, login, go, button, fit, visitDay } from "./helpers";

test("Duplicate names, inactive patients, search, drafts and mobile navigation", async ({ page: p }) => {
  await login(p, true);
  await p.route("**/api/v1/daily", async (route) => {
    const response = await route.fetch(),
      data = await response.json();
    data.patients = data.patients.map((v: object, i: number) => ({
      ...v,
      name: "Omonimo Test",
      phone: "0000000",
      active: i !== 0,
    }));
    await route.fulfill({ response, json: data });
  });
  await p.route("**/api/v1/attendance-corrections", (r) => r.fulfill({ status: 503 }));
  await go(p, "Gestione quotidiana");
  const search = p.getByLabel("Cerca paziente");
  await search.fill("omonimo");
  await p.getByLabel("Includi inattivi").check();
  await expect(p.locator(".registry-list li").first()).toContainText("Inattivo");
  await expect(p.locator(".registry-list strong").first()).toHaveText(/Omonimo Test · .{8}/);
  const target = button(p, "Apri").nth(1);
  await target.click();
  await p.locator("[name=phone]").fill("00001");
  await search.fill("nessuno");
  await button(p, "Resta").click();
  await expect(search).toHaveValue("omonimo");
  await expect(p.locator("[name=phone]")).toHaveValue("00001");
  await p.setViewportSize({ width: 360, height: 800 });
  await fit(p);
  await button(p, "Torna all’elenco").click();
  await button(p, "Esci senza salvare").click();
  await expect(target).toBeFocused();
  await expect(search).toHaveValue("omonimo");
  await button(p, "Rettifiche").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await button(p, "Pazienti").click();
  await expect(search).toBeVisible();
});
test("Practice without corrections, concurrent edit and resource deactivation", async ({ page: p }) => {
  test.skip(!process.env.RIABIL_FRESH || !visitDay, "Requires an isolated instance");
  await login(p, false);
  await go(p, "Gestione quotidiana");
  await expect(button(p, "Rettifiche")).toHaveCount(0);
  await button(p, "Apri").first().click();
  const other = await p.context().newPage();
  await other.goto("/");
  await go(other, "Gestione quotidiana");
  await button(other, "Apri").first().click();
  await other.locator("[name=phone]").fill("0000000");
  await button(other, "Salva paziente").click();
  await expect(other.getByText("Scheda paziente salvata.")).toBeVisible();
  await other.close();
  await p.locator("[name=phone]").fill("111111");
  await button(p, "Salva paziente").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await expect(p.locator("[name=phone]")).toHaveValue("111111");
  await button(p, "Rileggi dati").click();
  await button(p, "Esci senza salvare").click();
  await expect(p.locator("[name=phone]")).toHaveValue("0000000");
  await button(p, "Risorse").click();
  await button(p, "Apri").first().click();
  await button(p, "Aggiungi indisponibilità").click();
  await p.locator("[name=start]").fill(visitDay + "T08:00");
  await p.locator("[name=end]").fill(visitDay + "T09:00");
  await p.locator("[name=reason]").fill("Prova sintetica");
  await button(p, "Salva indisponibilità").click();
  await button(p, "Revoca intervallo").click();
  await p.keyboard.press("Escape");
  await button(p, "Revoca intervallo").click();
  await p.getByRole("dialog").getByText("Revoca intervallo", { exact: true }).last().click();
  await expect(p.getByText("Intervallo di indisponibilità revocato.")).toBeVisible();
});
