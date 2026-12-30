import { test, expect, login, go, button, groupMonth, fit } from "./helpers";

test("Repeatable time slots, keyboard access and unsaved group changes", async ({ page: p }) => {
  await login(p, true);
  await go(p, "Posturale di gruppo");
  await button(p, "Nuovo gruppo").click();
  await button(p, "Aggiungi orario").press("Enter");
  await expect(p.getByLabel("Ora 3")).toBeVisible();
  await button(p, "Rimuovi orario 3").press("Enter");
  await p.locator("[name=name]").fill("Test sintetico");
  await button(p, "Recuperi e simulatore").click();
  await p.keyboard.press("Escape");
  await expect(p.locator("[name=name]")).toHaveValue("Test sintetico");
});

test("B2 and B4 · full group, regeneration and original attendance register", async ({ page: p }) => {
  test.skip(!groupMonth || !process.env.RIABIL_FRESH, "Requires a fresh isolated instance");
  await login(p, true);
  await go(p, "Posturale di gruppo");
  await p.getByLabel("Mese di attività").fill(groupMonth!);
  await p.getByRole("combobox", { name: "Gruppo", exact: true }).selectOption({ label: "Prova ordinaria" });
  await expect(p.locator(".roster tbody tr")).toHaveCount(2);
  await p.locator(".visits li").filter({ hasText: "Paziente Posturale 01" }).getByText("Iscrivi al gruppo").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await expect(p.locator(".roster tbody tr")).toHaveCount(2);
  await button(p, "Genera sedute del mese").click();
  await expect(p.getByText("Sedute già presenti nel calendario.")).toBeVisible();
  const select = p.locator(".session-select select");
  await select.selectOption({ index: 1 });
  const session = await select.inputValue();
  await p.setViewportSize({ width: 390, height: 844 });
  await fit(p);
  await button(p, "Annulla seduta del centro").click();
  await expect(p.locator(".booking-form")).toContainText("Prova ordinaria");
  await p.locator("[name=reason]").fill("Chiusura demo");
  await button(p, "Conferma annullamento").click();
  await expect(p.getByText("Partecipanti al momento dell’annullamento")).toBeVisible();
  await expect(select).toHaveValue(session);
  await expect(p.getByText("Iscritto atteso")).toHaveCount(2);
  await expect(p.getByText("Da pianificare", { exact: true })).toHaveCount(1);
  await fit(p);
  const data = await (await p.request.get("/api/v1/groups?month=" + groupMonth)).json();
  expect(
    data.additionalSessions.filter((s: { originSessionId: string }) => s.originSessionId === session),
  ).toHaveLength(1);
});
