import { test, expect, go, button, snapshot, fit, visitDay, groupMonth } from "./helpers";

test("Controllo dei moduli con la demo sintetica", async ({ page: p }) => {
  test.skip(!groupMonth || !visitDay, "Richiede la prova preparata con avvia-prova");
  await p.goto("/");
  await expect(button(p, "Entra nel centro")).toBeVisible();
  await snapshot(p, "accesso");
  await button(p, "Entra nel centro").click();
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
  await snapshot(p, "conflitto");
  p.once("dialog", (d) => d.accept());
  await p.reload();
  await p.locator(".week-grid").waitFor();
  for (const [tab, heading, file] of [
    ["Gestione quotidiana", "Scheda paziente", "paziente"],
    ["Regole e comunicazioni", "Regole della posturale", "regole"],
    ["Amministrazione", "Posizioni economiche", "economia"],
    ["Posturale di gruppo", "Sedute del mese", "registro"],
  ]) {
    await go(p, tab);
    if (file === "paziente") await button(p, "Apri").first().click();
    if (file === "registro") await p.getByLabel("Mese di attività").fill(groupMonth!);
    await expect(p.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    if (file === "registro") await expect(p.getByText("Registro presenze", { exact: true })).toBeVisible();
    await snapshot(p, file);
    await fit(p);
  }
  await button(p, "Recuperi e simulatore").click();
  await expect(p.getByText("Coda FIFO", { exact: true })).toBeVisible();
  await snapshot(p, "proposte");
});
