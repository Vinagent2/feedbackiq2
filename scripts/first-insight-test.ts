import assert from "node:assert/strict";
import { getDb, schema } from "../src/db";
import { loadFirstInsight } from "../src/lib/first-insight";

async function main() {
  if (!process.env.PGLITE_DIR || process.env.DATABASE_URL) throw Error("Use an isolated test database");
  const db = await getDb();
  const [tenant] = await db.insert(schema.tenants).values({name: "First insight test"}).returning();
  const [a, b] = await db.insert(schema.workspaces).values(["Alpha", "Bravo"].map(name => ({tenantId: tenant.id, name}))).returning();
  const [theme, other] = await db.insert(schema.themes).values([
    {workspaceId: a.id, title: "Export history"}, {workspaceId: b.id, title: "Other workspace"}
  ]).returning();
  await db.insert(schema.feedbackItems).values([
    {workspaceId: a.id, themeId: theme.id, quote: "Pending", reviewStatus: "needs_review"},
    {workspaceId: b.id, themeId: theme.id, quote: "Wrong workspace", reviewStatus: "approved"},
    {workspaceId: a.id, themeId: other.id, quote: "Wrong theme", reviewStatus: "approved"}
  ]);
  assert.equal(await loadFirstInsight(a.id), null);
  for (const quote of ["First export request", "Second export request", "Third export request"]) {
    await db.insert(schema.feedbackItems).values({workspaceId: a.id, themeId: theme.id, quote, reviewStatus: "approved"});
  }
  const insight = await loadFirstInsight(a.id);
  assert.equal(insight?.id, theme.id);
  assert.equal(insight.mentions, 3);
  assert.equal(insight.quotes.length, 2);
  assert.ok(insight.quotes.every(item => item.quote.endsWith("export request")));
  console.log("Passed first insight evidence, empty state and workspace isolation checks");
}

main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
