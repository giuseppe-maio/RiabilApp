import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { mkdirSync, writeFileSync } from "node:fs";

// Record only titles and outcomes. Exclude sessions, HTTP responses, drafts and references.
export default class Summary implements Reporter {
  private results: { test: string; status: string; durationMs: number }[] = [];
  onTestEnd(test: TestCase, result: TestResult) {
    this.results.push({ test: test.title, status: result.status, durationMs: result.duration });
  }
  onEnd() {
    const directory = "ui-evidence";
    const name = process.env.RIABIL_RESTART
      ? "restart"
      : this.results.some((r) => r.test.includes("Week, day"))
        ? "browser"
        : "components";
    mkdirSync(directory, { recursive: true });
    writeFileSync(directory + "/" + name + ".json", JSON.stringify(this.results, null, 2));
  }
}
