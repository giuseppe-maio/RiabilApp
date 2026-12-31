import { test, expect, login, go, button, snapshot, fit } from "./helpers";

for (const center of [false, true])
  test("Week, day and reports " + (center ? "center" : "practice"), async ({ page: p }) => {
    const paths: string[] = [];
    p.on("request", (r) => paths.push(new URL(r.url()).pathname));
    await login(p, center);
    const id = center ? "center" : "practice";
    await snapshot(p, id + "-home");
    const tiles = p.getByRole("navigation", { name: "Area di lavoro" });
    await expect(tiles.getByRole("button")).toHaveCount(center ? 6 : 4);
    await expect(button(p, "Agenda")).toHaveAccessibleDescription("Pianifica e sposta le visite.");
    for (const name of ["Agenda", "Report", "Gestione quotidiana", "Amministrazione"])
      await expect(button(p, name)).toBeVisible();
    for (const name of ["Posturale di gruppo", "Regole e comunicazioni"])
      await expect(button(p, name)).toHaveCount(center ? 1 : 0);
    expect(paths).not.toContain("/api/v1/agenda");
    await go(p, "Agenda");
    await expect(p.locator(".week-grid")).toBeVisible();
    await snapshot(p, id);
    await fit(p);
    const room = p.getByLabel("Filtra per stanza");
    if (center) {
      await room.selectOption({ label: "Stanza A" });
      await expect(p.locator(".week-grid thead")).not.toContainText("Stanza B");
    } else {
      await expect(room).toHaveCount(0);
    }
    await p.locator(".week-grid thead button").first().click();
    await expect(button(p, "Giornaliera")).toHaveAttribute("aria-pressed", "true");
    await expect(p.locator(".week-grid")).toHaveCount(0);
    await snapshot(p, id + "-day");
    await button(p, "Stampe PDF").click();
    await expect(button(p, "Scarica PDF")).toBeEnabled();
    if (center) await expect(room.locator("option:checked")).toHaveText("Stanza A");
    const download = p.waitForEvent("download");
    await button(p, "Scarica PDF").click();
    expect((await download).suggestedFilename()).toMatch(/^agenda-.*.pdf$/);
    await go(p, "Agenda");
    await expect(button(p, "Giornaliera")).toHaveAttribute("aria-pressed", "true");
    if (center) await expect(room.locator("option:checked")).toHaveText("Stanza A");
    else
      expect(paths.some((path) => /\/(groups|communications|recoveries|attendance-corrections)$/.test(path))).toBe(
        false,
      );
  });
