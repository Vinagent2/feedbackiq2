import { expect, test } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("independent beta owners import, review and export their own feedback", async ({ browser }) => {
  test.skip(!process.env.CI, "Runs against a disposable production build in CI");
  test.setTimeout(150_000);
  const dir = mkdtempSync(join(tmpdir(), "insighthub-beta-"));
  const env = {...process.env, DATABASE_URL: "", NEXT_PUBLIC_SUPABASE_URL: "", PRIVATE_BETA: "false",
    PGLITE_DIR: dir, ALLOW_DEV_LOGIN: "true"};
  execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/ci/beta-browser-fixture.ts"], {env});
  const base = "http://127.0.0.1:4329";
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "4329"], {env, stdio: "inherit"});
  try {
    await expect.poll(async () => fetch(base + "/login").then(r => r.status).catch(() => 0), {timeout: 40_000}).toBe(200);
    const alpha = await browser.newPage({baseURL: base});
    const bravo = await browser.newPage({baseURL: base});
    for (const [page, owner] of [[alpha, "alpha"], [bravo, "bravo"]] as const) {
      await page.goto("/login");
      await page.getByRole("button", {name: new RegExp(owner, "i")}).click();
      await expect(page).toHaveURL(/dashboard/);
    }
    const quote = "Please schedule our weekly feedback export.";
    const upload = await alpha.request.post(base + "/api/ingest", {data: {paste: quote}});
    expect(upload.ok()).toBeTruthy();
    await alpha.goto("/register?tab=review");
    const card = alpha.locator("div.p-4", {has: alpha.getByText(quote, {exact: false})}).first();
    await card.getByRole("button", {name: /Correct/}).click();
    await card.locator("select").filter({has: alpha.locator('option', {hasText: "Weekly exports"})}).selectOption({label: "Weekly exports"});
    await card.getByRole("button", {name: "Save & approve"}).click();
    await expect(card).toHaveCount(0);
    const ours = await (await alpha.request.get(base + "/api/export")).json();
    expect(ours.data.themes).toHaveLength(1);
    expect(ours.data.feedbackItems).toEqual([expect.objectContaining({quote, reviewStatus: "approved", themeId: ours.data.themes[0].id})]);
    const theirs = await (await bravo.request.get(base + "/api/export")).json();
    expect(theirs.data.workspaces[0].name).toBe("Bravo beta workspace");
    expect(theirs.data.feedbackItems).toHaveLength(0);
    expect(theirs.data.themes).toHaveLength(0);
    await bravo.goto("/register?tab=items");
    await expect(bravo.getByText(quote)).toHaveCount(0);
  } finally {
    server.kill();
  }
});
