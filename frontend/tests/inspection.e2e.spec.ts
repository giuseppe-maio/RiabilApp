import { test, expect, go, button, snapshot, fit, visitDay, groupMonth } from "./helpers";

test("Inspect forms using synthetic demo data", async ({ page: p }) => {
  test.skip(!groupMonth || !visitDay, "Requires an instance prepared by start-demo");
  await p.goto("/");
  await expect(button(p, "Entra nello studio medico")).toBeVisible();
  await snapshot(p, "login");
  await button(p, "Entra nello studio medico").click();
  await go(p, "Agenda");
  await p.locator(".week-grid").waitFor();
  await button(p, "Giornaliera").click();
  await p.getByLabel("Giorno", { exact: true }).fill(visitDay!);
  await expect(p.getByText("Paziente Celeste", { exact: true }).first()).toBeVisible();
  await button(p, "Nuova prenotazione").click();
  await p.locator("input[name=start]").fill(visitDay + "T09:00");
  await p.getByLabel(/^Paziente/).selectOption({ label: "Paziente Dario" });
  await p.locator("[name=therapist]").selectOption({ label: "Terapista 2" });
  await p.locator("[name=room]").selectOption({ label: "Stanza B" });
  await p.locator("[name=machine]").selectOption({ label: "Macchinario A" });
  await button(p, "Conferma prenotazione").click();
  await expect(p.getByRole("alert").first()).toBeVisible();
  await snapshot(p, "conflict");
  p.once("dialog", (d) => d.accept());
  await p.reload();
  await expect(p.getByRole("heading", { level: 1 })).toHaveText("Home");
  for (const [tab, heading, file] of [
    ["Gestione quotidiana", "Scheda paziente", "patient"],
    ["Regole e comunicazioni", "Regole della posturale", "rules"],
    ["Amministrazione", "Posizioni economiche", "billing"],
    ["Posturale di gruppo", "Sedute del mese", "attendance"],
  ]) {
    await go(p, tab);
    if (file === "patient") await button(p, "Apri").first().click();
    if (file === "attendance") await p.getByLabel("Mese di attività").fill(groupMonth!);
    await expect(p.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    if (file === "attendance") await expect(p.getByText("Registro presenze", { exact: true })).toBeVisible();
    await snapshot(p, file);
    await fit(p);
  }
  await button(p, "Recuperi e simulatore").click();
  await expect(p.getByText("Coda FIFO", { exact: true })).toBeVisible();
  await snapshot(p, "offers");
});
