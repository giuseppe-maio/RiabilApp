import { test, expect, login, go, button, groupMonth, fit } from "./helpers";

test("Delayed preview and periodic refresh preserve focus", async ({ page: p }) => {
  test.skip(!groupMonth, "Requires a seeded calendar");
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

test("FIFO preview shows every exclusion and distinguishes the first eligible patient", async ({ page: p }) => {
  test.skip(!groupMonth, "Requires a seeded calendar");
  await login(p, true);
  await go(p, "Posturale di gruppo");
  await p.getByLabel("Mese di attività").fill(groupMonth!);
  await p.route("**/match-preview?*", (route) => route.fulfill({ json: [
    { patient: "Prima", rightId: "a", version: 1, reason: "OUTSIDE_HOURS",
      exclusions: ["OUTSIDE_HOURS", "WEEKLY_LIMIT", "REGULAR_DAY"], allowedHours: "14:00–18:00",
      weeklyCount: 3, weeklyLimit: 3 },
    { patient: "Seconda", rightId: "b", reason: "ELIGIBLE", exclusions: [] },
    { patient: "Terza", rightId: "c", reason: "ELIGIBLE", exclusions: [] },
  ] }));
  await button(p, "Recuperi e simulatore").click();
  await p.locator("[name=session]").selectOption({ index: 1 });
  await button(p, "Simula abbinamento FIFO").click();
  const rows = p.locator(".panel ol li");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Disponibile solo 14:00–18:00");
  await expect(rows.nth(0)).toContainText("Limite settimanale raggiunto");
  await expect(rows.nth(0)).toContainText("Giorno abituale del gruppo di origine");
  await expect(rows.nth(0)).toContainText("Sedute della settimana 3/3");
  await expect(rows.nth(1)).toContainText("Primo idoneo in FIFO");
  await expect(rows.nth(2)).toContainText("Idoneo, preceduto in FIFO");
  await p.setViewportSize({ width: 360, height: 800 });
  await fit(p);
});
