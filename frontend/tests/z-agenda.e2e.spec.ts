import { test, expect, loginToAgenda, go, button, visitDay } from "./helpers";
import type { Page } from "@playwright/test";
import { shiftDate } from "../src/agendaData";

test.use({ timezoneId: "America/Los_Angeles" });
async function day(p: Page, center = false) {
  test.skip(!visitDay || !process.env.RIABIL_FRESH, "Requires a fresh isolated instance");
  await loginToAgenda(p, center);
  await button(p, "Giornaliera").click();
  await p.getByLabel("Giorno", { exact: true }).fill(visitDay!);
  await expect(p.locator(".visits").last()).toContainText(center ? "Celeste" : "Alba");
}
const visit = (p: Page, who: string, when: string) =>
  p.locator(".visits li").filter({ hasText: who }).filter({ hasText: when });

test("A1 · travel time and retry after losing a response", async ({ page: p }) => {
  await day(p);
  await button(p, "Nuova prenotazione").click();
  await p.locator("[name=patient]").selectOption({ label: "Paziente Bruno" });
  const start = p.locator("[name=start]"),
    save = button(p, "Conferma prenotazione");
  await start.fill(visitDay + "T10:20");
  await save.click();
  await expect(p.getByRole("alert")).toBeVisible();
  await start.fill(visitDay + "T10:30");
  const keys: string[] = [];
  await p.route("**/api/v1/appointments", async (r) => {
    keys.push(r.request().headers()["idempotency-key"]);
    if (keys.length === 1) {
      const response = await r.fetch();
      expect(response.ok()).toBe(true);
      await r.abort();
    } else await r.continue();
  });
  await save.click();
  await expect(p.getByRole("alert")).toContainText("Esito da verificare");
  await save.click();
  await expect(visit(p, "Bruno", "10:30")).toHaveCount(1);
  expect(keys[0]).toBeTruthy();
  expect(keys).toEqual([keys[0], keys[0]]);
});
test("A2 · charge, partial payment and outstanding balance", async ({ page: p }) => {
  await day(p);
  const alba = visit(p, "Alba", "09:15");
  await alba.getByText("Registra visita svolta").click();
  await p.locator("[name=actualMinutes]").fill("50");
  await p.locator("[name=amountDue]").fill("65,50");
  await button(p, "Registra visita svolta").click();
  await expect(alba).toContainText("Incassato 0,00");
  await go(p, "Amministrazione");
  await p.getByLabel("Dal", { exact: true }).fill(visitDay!);
  await p.locator(".money-position").filter({ hasText: "Alba" }).getByText("Registra incasso").click();
  await p.locator("[name=amount]").fill("20");
  await p.locator("[name=method]").fill("Bonifico demo");
  await button(p, "Conferma incasso").click();
  await expect(p.getByText("Incasso registrato.")).toBeVisible();
  await go(p, "Agenda");
  await alba.getByText("Registra incasso").click();
  await expect(p.locator(".booking-form")).toContainText("45,50");
  await p.locator("[name=method]").fill("Contanti demo");
  await button(p, "Registra incasso").click();
  await expect(alba).toContainText("Incassato 65,50");
  await expect(alba).not.toContainText("Registra incasso");
});
test("A3 · keyboard rescheduling, cancellation and free day", async ({ page: p }) => {
  await day(p);
  await visit(p, "Bruno", "10:30").getByText("Sposta").press("Enter");
  await p.locator("[name=start]").fill(visitDay + "T10:35");
  await p.locator("[name=reason]").fill("Ritardo demo");
  await button(p, "Sposta appuntamento").click();
  await visit(p, "Bruno", "10:35").getByText("Annulla").click();
  await p.locator("[name=reason]").fill("Imprevisto demo");
  await button(p, "Annulla appuntamento").click();
  await expect(visit(p, "Bruno", "10:35")).toContainText("Annullato");
  await p.getByLabel("Giorno", { exact: true }).fill(shiftDate(visitDay!, 6));
  await expect(button(p, "Giornaliera")).toHaveAttribute("aria-pressed", "true");
});
test("B1 · equipment conflict and alternative machine", async ({ page: p }) => {
  await day(p, true);
  await button(p, "Nuova prenotazione").click();
  await p.locator("[name=start]").fill(visitDay + "T09:00");
  for (const [name, label] of [
    ["patient", "Paziente Dario"],
    ["therapist", "Terapista 2"],
    ["room", "Stanza B"],
    ["machine", "Macchinario A"],
  ]) {
    await p.locator("[name=" + name + "]").selectOption({ label });
  }
  await button(p, "Conferma prenotazione").click();
  await expect(p.getByRole("alert")).toContainText(/impegnat/i);
  await expect(p.locator(".booking-form")).toContainText("Macchinario A risultava già impegnato");
  await p.locator("[name=machine]").selectOption({ label: "Macchinario B" });
  await button(p, "Conferma prenotazione").click();
  await expect(visit(p, "Dario", "09:00")).toContainText("Macchinario B");
});

test("Calendar and printing across the year boundary in a different time zone", async ({ page: p }) => {
  await loginToAgenda(p, true);
  await p.getByLabel("Settimana del").fill("2026-12-31");
  await p.getByLabel("Filtra per stanza").selectOption({ label: "Stanza B" });
  await expect(p.locator(".week-heading")).toContainText("01/01/2027");
  await p.locator(".add-slot:enabled").first().click();
  await expect(p.locator("[name=start]")).toHaveValue(/^2026-12-28T/);
  await expect(p.locator("[name=room] option:checked")).toHaveText("Stanza B");
  await button(p, "Chiudi").click();
  await button(p, "Stampe PDF").click();
  await expect(p.getByLabel("Filtra per stanza").locator("option:checked")).toHaveText("Stanza B");
  await expect(button(p, "Scarica PDF")).toBeEnabled();
});
