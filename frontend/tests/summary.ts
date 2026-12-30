import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { mkdirSync, writeFileSync } from "node:fs";

// Solo titoli ed esiti. Escludere sessioni, risposte HTTP, bozze e riferimenti.
export default class Summary implements Reporter {
  private results: { test: string; status: string; durationMs: number }[] = [];
  onTestEnd(test: TestCase, result: TestResult) {
    this.results.push({ test: test.title, status: result.status, durationMs: result.duration });
  }
  onEnd() {
    const directory = "evidenze-ui";
    const name = process.env.RIABIL_RESTART
      ? "riavvio"
      : this.results.some((r) => r.test.includes("Settimana, giornata"))
        ? "browser"
        : "componenti";
    mkdirSync(directory, { recursive: true });
    writeFileSync(directory + "/" + name + ".json", JSON.stringify(this.results, null, 2));
  }
}
