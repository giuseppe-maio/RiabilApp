import { test, expect, login, go, button, groupMonth, fit } from "./helpers";

test("Anteprima tardiva e aggiornamento periodico senza perdita di focus", async ({ page: p }) => {
  test.skip(!groupMonth, "Richiede calendario di prova");
  await login(p, true);
  await go(p, "Posturale di gruppo");
  await p.getByLabel("Mese di attività").fill(groupMonth!);
  let count = 0;
  await p.route("**/api/v1/recoveries", async (r) => {
    count++;
    await r.fulfill({
      json: {
        now: groupMonth + "-01T00:00:00Z",
        simulated: true,
        rights: [],
        offers: [
          {
            id: "sintetica",
            patient: "Test",
            sequenceNo: 1,
            startsAt: groupMonth + "-06T09:00:00Z",
            delivery: count === 1 ? "UNKNOWN" : "FAILED",
            state: count === 1 ? "OPEN" : "NO_RESPONSE_TIMEOUT",
          },
        ],
      },
    });
  });
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await p.route("**/match-preview?*", async (r) => {
    await wait;
    await r.fulfill({ json: [{ patient: "Risultato vecchio", reason: "SELECTED" }] });
  });
  await button(p, "Recuperi e simulatore").click();
  const choice = p.locator("[name=session]");
  await choice.selectOption({ index: 1 });
  await button(p, "Simula abbinamento FIFO").click();
  await choice.selectOption({ index: 2 });
  release();
  const minutes = p.locator("[name=minutes]");
  await minutes.fill("17");
  await expect(button(p, "Simula consegna")).toBeVisible();
  await expect(p.getByText("Scaduta senza risposta")).toBeVisible({ timeout: 7500 });
  await expect(button(p, "Simula consegna")).toHaveCount(0);
  await expect(p.getByText(/Risultato vecchio/)).toHaveCount(0);
  await expect(minutes).toHaveValue("17");
  await expect(minutes).toBeFocused();
  await p.setViewportSize({ width: 360, height: 800 });
  await fit(p);
});
