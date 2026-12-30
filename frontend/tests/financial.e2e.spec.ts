import { test, expect, login, go, button, groupMonth, fit } from "./helpers";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";

async function download(p: Page, name = "Scarica PDF") {
  const next = p.waitForEvent("download");
  await button(p, name).click();
  const file = await next;
  return readFile(await file.path());
}
test("Lazy PDF loading, rooms, A4 forms and blocked printing", async ({ page: p }) => {
  const requests: string[] = [];
  p.on("request", (r) => {
    if (r.url().includes("agendaPdf")) requests.push(r.url());
  });
  await login(p, true);
  await go(p, "Report");
  await expect(button(p, "Scarica PDF")).toBeEnabled();
  expect(requests).toHaveLength(0);
  const week = (await download(p)).toString("latin1");
  expect(week).toMatch(/MediaBox\s*\[0 0 841\.89 595\.28\]/);
  expect(week.match(/\/Type \/Page\b/g)!.length).toBeGreaterThanOrEqual(2);
  await p.evaluate(() => {
    window.open = () => null;
  });
  await button(p, "Stampa").click();
  await expect(p.getByRole("alert")).toContainText("Scarica PDF");
  const kind = p.getByLabel("Documento"),
    patient = p.getByRole("combobox", { name: "Paziente", exact: true });
  await kind.selectOption("privacy");
  await patient.selectOption({ label: "Paziente Celeste" });
  await expect(p.locator(".report-caption")).toContainText("Celeste");
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await p.route("**/reports/patients/*", async (r) => {
    await wait;
    await r.continue();
  });
  await patient.selectOption({ label: "Paziente Dario" });
  await expect(button(p, "Scarica PDF")).toBeDisabled();
  await expect(p.locator(".report-caption")).toHaveCount(0);
  release();
  await expect(p.locator(".report-caption")).toContainText("Dario");
  for (const doc of ["privacy", "consent"]) {
    await kind.selectOption(doc);
    for (const blank of [false, true]) {
      if (blank) await patient.selectOption("blank");
      else await patient.selectOption({ label: "Paziente Dario" });
      expect((await download(p)).toString("latin1")).toMatch(/MediaBox\s*\[0 0 595\.28 841\.89\]/);
    }
  }
});
test("B5 · accrual period, partial payment, correction, printing and CSV parity", async ({ page: p }) => {
  test.skip(!groupMonth || !process.env.RIABIL_FRESH, "Requires a fresh isolated instance");
  await login(p, true);
  await go(p, "Amministrazione");
  const position = p
    .locator(".money-position")
    .filter({ hasText: "Paziente Dario" })
    .filter({ hasText: "Abbonamento" });
  async function filter() {
    await p.getByLabel("Al", { exact: true }).fill(groupMonth + "-28");
    await p.getByRole("combobox", { name: "Paziente", exact: true }).selectOption({ label: "Paziente Dario" });
    await expect(position).toHaveCount(1);
  }
  async function print() {
    await p.emulateMedia({ media: "print" });
    await expect(p.locator("header")).toBeHidden();
    await expect(p.locator("button:visible")).toHaveCount(0);
    await expect(position).toBeVisible();
    await expect(position).toContainText("Adeguamento demo");
    expect((await p.pdf({ format: "A4" })).length).toBeGreaterThan(2000);
    await p.emulateMedia({ media: "screen" });
  }
  await filter();
  await position.getByText("Registra dovuto").click();
  await p.locator("[name=amount]").fill("90");
  await button(p, "Aggiorna").click();
  await button(p, "Resta").click();
  await expect(p.locator("[name=amount]")).toHaveValue("90");
  await p.locator("[name=terms]").fill("Quota demo");
  await button(p, "Conferma dovuto").click();
  await position.getByText("Registra incasso").click();
  await p.locator("[name=amount]").fill("30");
  await p.locator("[name=method]").fill("Bonifico demo");
  await button(p, "Conferma incasso").click();
  await position.getByText("Rettifica incasso").click();
  await expect(p.locator(".booking-form")).toContainText("30,00");
  await p.locator("[name=amount]").fill("35");
  await p.locator("[name=reason]").fill("Adeguamento demo");
  await button(p, "Conferma rettifica").click();
  await expect(position).toContainText("55,00");
  const admin = await download(p, "Esporta CSV");
  await print();
  await go(p, "Report");
  await p.getByLabel("Documento").selectOption("financial");
  await filter();
  await expect(button(p, "Registra incasso")).toHaveCount(0);
  expect(await download(p, "Esporta CSV")).toEqual(admin);
  await print();
  await p.setViewportSize({ width: 360, height: 800 });
  await fit(p);
});
