import { test, expect, login, loginToAgenda, go, button, fit, snapshot, visitDay } from "./helpers";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

async function accessible(p: Page) {
  const { violations } = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => n.target)])).toEqual([]);
}
test("Automated accessibility and keyboard checks on the main workflow", async ({ page: p }) => {
  await p.goto("/");
  await button(p, "Entra nello studio medico").waitFor();
  await accessible(p);
  await button(p, "Entra nello studio medico").click();
  await button(p, "Agenda").waitFor();
  await accessible(p);
  await go(p, "Agenda");
  await p.locator(".week-grid").waitFor();
  await accessible(p);
  await p.getByText("Salta il calendario").press("Enter");
  await expect(p.locator("#after-grid")).toBeFocused();
  await p.locator(".move-event").first().press("Enter");
  await accessible(p);
  await p.locator("[name=reason]").fill("Bozza");
  await button(p, "Home").click();
  await expect(p.getByRole("dialog")).toContainText("Modifiche non salvate");
  await accessible(p);
  await p.keyboard.press("Escape");
  await expect(p.locator("[name=reason]")).toHaveValue("Bozza");
  await button(p, "Home").click();
  await button(p, "Esci senza salvare").click();
  await expect(button(p, "Agenda")).toBeVisible();
});

test("Network failure, access denial and session expiry", async ({ page: p }) => {
  await loginToAgenda(p, true);
  const pattern = "**/api/v1/agenda?*";
  await p.route(pattern, (r) => r.abort(), { times: 1 });
  await button(p, "Aggiorna").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await p.route(pattern, (r) => r.fulfill({ status: 403, json: {} }), { times: 1 });
  await button(p, "Riprova").click();
  await expect(p.getByRole("alert")).toContainText("non autorizzata");
  await expect(button(p, "Cambia profilo")).toBeVisible();
  await button(p, "Riprova").click();
  await expect(p.locator(".week-grid")).toBeVisible();
  await p.route(pattern, (r) => r.fulfill({ status: 401, json: {} }), { times: 1 });
  await button(p, "Aggiorna").click();
  await expect(p.getByRole("alert")).toContainText("Sessione scaduta");
  await expect(p.locator(".week-grid")).toHaveCount(0);
  await expect(p.getByText(/Paziente Celeste/)).toHaveCount(0);
});

test("Stale version, draft comparison and reload", async ({ page: p }) => {
  await loginToAgenda(p, false);
  await p.locator(".move-event").first().click();
  const reason = p.locator("[name=reason]");
  await reason.fill("Ritardo sintetico");
  await p.route("**/appointments/*/reschedule", async (r) => {
    expect(r.request().headers()["if-match"]).toMatch(/^"\d+"$/);
    await r.fulfill({ status: 412, json: {} });
  });
  await button(p, "Sposta appuntamento").click();
  await expect(p.getByRole("alert")).toContainText("Versione superata");
  await expect(button(p, "Sposta appuntamento")).toBeDisabled();
  await expect(p.getByText("Dati correnti")).toBeVisible();
  await button(p, "Rileggi agenda").click();
  await button(p, "Resta").click();
  await expect(reason).toHaveValue("Ritardo sintetico");
  await button(p, "Rileggi agenda").click();
  await button(p, "Esci senza salvare").click();
  await expect(button(p, "Nuova prenotazione")).toBeVisible();
});

test("Five viewport widths and available space at 200% zoom", async ({ page: p }) => {
  test.setTimeout(80000);
  await p.setViewportSize({ width: 360, height: 800 });
  await login(p, true);
  for (const [tab, ready] of [
    ["Home", ".home-tiles"],
    ["Agenda", ".week-grid"],
    ["Report", ".report-caption"],
    ["Gestione quotidiana", ".registry-list"],
    ["Amministrazione", ".money-totals"],
    ["Posturale di gruppo", ".group-block"],
    ["Regole e comunicazioni", ".group-block"],
  ]) {
    if (tab !== "Home") await go(p, tab);
    await p.locator(ready).first().waitFor();
    if (tab === "Gestione quotidiana") await button(p, "Apri").first().click();
    for (const width of [360, 390, 768, 1280, 1440, 640]) {
      await p.setViewportSize({ width, height: width === 640 ? 420 : 800 });
      await fit(p);
    }
    await accessible(p);
    if (tab === "Agenda") await snapshot(p, "zoom");
  }
});

test("Keyboard and drag actions open the same form without saving", async ({ page: p }) => {
  await loginToAgenda(p, true);
  const event = p.locator('.week-event[draggable="true"]').first();
  const slot = p.locator(".week-grid tbody tr").first().locator("td").nth(1);
  await event.dragTo(slot);
  await expect(p.locator(".booking-form h3")).toHaveText("Sposta appuntamento");
  await expect(p.locator("[name=room] option:checked")).toHaveText("Stanza B");
  await button(p, "Chiudi").click();
  await event.getByText("Sposta").press("Enter");
  await expect(p.locator(".booking-form h3")).toHaveText("Sposta appuntamento");
  await expect(p.locator("[name=reason]")).toHaveValue("");
  await button(p, "Chiudi").click();
  await expect(event.getByText("Sposta")).toBeFocused();
});

test("Restart · reload transactions from the retained volume", async ({ page: p }) => {
  test.skip(!process.env.RIABIL_RESTART || !visitDay, "Run only after restarting the completed demo");
  await loginToAgenda(p, false);
  await button(p, "Giornaliera").click();
  await p.getByLabel("Giorno", { exact: true }).fill(visitDay!);
  await expect(p.locator(".visits li").filter({ hasText: "09:15" })).toContainText("Incassato 65,50");
  await expect(p.locator(".visits li").filter({ hasText: "10:35" })).toContainText("Annullato");
  await button(p, "Cambia profilo").click();
  await button(p, "Entra nello studio medico").click();
  await go(p, "Agenda");
  await p.locator(".week-grid").waitFor();
  const recoveries = await (await p.request.get("/api/v1/recoveries")).json();
  const booked = recoveries.rights.find((r: { patient: string }) => r.patient === "Paziente Celeste");
  expect(booked.state).toBe("BOOKED");
  const accepted = recoveries.offers.filter((o: { rightId: string }) => o.rightId === booked.id);
  expect(accepted).toHaveLength(1);
  expect(accepted[0].state).toBe("ACCEPTED");
});
test("Long names, forced colors, independent filters and Esc in drafts", async ({ page: p }) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await p.emulateMedia({ forcedColors: "active" });
  await p.route("**/api/v1/agenda?*", async (r) => {
    const response = await r.fetch(),
      data = await response.json();
    for (const v of data.patients) v.name = "Nominativo dimostrativo molto lungo " + v.name;
    await r.fulfill({ response, json: data });
  });
  await loginToAgenda(p, true);
  await fit(p);
  await button(p, "Filtri").click();
  await p.getByLabel("Filtra per stanza").selectOption({ label: "Stanza B" });
  await button(p, "Filtri").click();
  await p.getByLabel("Filtra per terapista").selectOption({ label: "Terapista 2" });
  await p.getByRole("button", { name: /Rimuovi filtro Stanza/ }).click();
  await expect(p.getByRole("button", { name: /Rimuovi filtro Terapista/ })).toBeVisible();
  await expect(p.locator(".week-grid thead")).toContainText("Stanza A");
  await button(p, "Nuova prenotazione").click();
  const start = p.locator("[name=start]");
  await start.fill("2027-01-19T13:13");
  await fit(p);
  await button(p, "Chiudi").press("Escape");
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(start).toHaveValue("2027-01-19T13:13");
  await snapshot(p, "contrast");
});
