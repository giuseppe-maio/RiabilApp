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

test("Center weekly windows survive reload and can be removed on mobile", async ({ page: p }) => {
  test.skip(!process.env.RIABIL_FRESH, "Requires a fresh isolated instance");
  await login(p, true);
  await go(p, "Gestione quotidiana");
  await p.getByLabel("Cerca paziente").fill("Celeste");
  await button(p, "Apri").first().click();
  await button(p, "Aggiungi fascia").click();
  await p.getByRole("combobox", { name: "Giorno", exact: true }).selectOption("4");
  await p.getByLabel("Tipo di fascia").selectOption("BLOCKED");
  await p.getByLabel(/Dalle$/).fill("10:30");
  await p.getByLabel(/Alle$/).fill("12:00");
  await button(p, "Salva paziente").click();
  await expect(p.getByText("Scheda paziente salvata.")).toBeVisible();
  await p.reload();
  await go(p, "Gestione quotidiana");
  await p.getByLabel("Cerca paziente").fill("Celeste");
  await button(p, "Apri").first().click();
  await expect(p.getByLabel(/Dalle$/)).toHaveValue("10:30");
  await expect(p.getByLabel("Tipo di fascia")).toHaveValue("BLOCKED");
  await p.setViewportSize({ width: 360, height: 800 });
  await fit(p);
  await button(p, "Rimuovi fascia 1").click();
  await button(p, "Salva paziente").click();
  await expect(p.getByText("Scheda paziente salvata.")).toBeVisible();
  expect((await (await p.request.get("/api/v1/daily")).json()).recoveryWindows).toEqual([]);
});
