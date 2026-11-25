import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { getDb, schema } from "../../src/db";
import { joinBeta } from "../../src/lib/beta-workspace";

async function seed() {
  if (!process.env.PGLITE_DIR || process.env.DATABASE_URL) throw new Error("Expected an isolated test database");
  const client = new PGlite(process.env.PGLITE_DIR);
  await client.exec(readFileSync("clean-setup.sql", "utf8"));
  await client.close();
  process.env.BETA_OWNER_EMAILS = "alpha@example.test,bravo@example.test";
  const alpha = await joinBeta("alpha@example.test", "Alpha beta workspace", "");
  await joinBeta("bravo@example.test", "Bravo beta workspace", "");
  const db = await getDb();
  // Represents a suggested theme so the test can exercise human review without a paid AI call.
  await db.insert(schema.themes).values({workspaceId: alpha.workspaceId!, title: "Weekly exports"});
}
seed().then(() => process.exit(0)).catch(e => {console.error(e); process.exit(1);});
