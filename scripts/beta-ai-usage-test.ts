import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getDb, schema } from "../src/db";
import { reserveTrialItem, releaseTrialItem, settleTrialItem, trialBalance } from "../src/lib/ai/beta-trial";

async function main() {
  if (process.env.DATABASE_URL || !process.env.PGLITE_DIR) throw Error("Use an isolated test database");
  const db = await getDb();
  const [tenant] = await db.insert(schema.tenants).values({name:"Trial tests"}).returning();
  const [first, second] = await db.insert(schema.workspaces).values(["A","B"].map(name => ({name, tenantId:tenant.id}))).returning();
  assert.equal(await trialBalance(first.id), 50);
  const item = randomUUID();
  const [a,b] = await Promise.all([reserveTrialItem(first.id,item), reserveTrialItem(first.id,item)]);
  assert.equal([a,b].filter(Boolean).length, 1);
  await db.transaction(tx => settleTrialItem(tx,first.id,(a || b)!,7));
  assert.equal(await trialBalance(first.id), 43);
  assert.equal(await reserveTrialItem(first.id,item),undefined);
  const retry = (await reserveTrialItem(first.id,randomUUID()))!;
  await assert.rejects(db.transaction(tx => settleTrialItem(tx,first.id,retry,44)));
  await releaseTrialItem(retry);
  assert.equal(await trialBalance(first.id),43);
  const final = (await reserveTrialItem(first.id,randomUUID()))!;
  await db.transaction(tx => settleTrialItem(tx,first.id,final,43));
  await assert.rejects(reserveTrialItem(first.id,randomUUID()));
  assert.equal(await trialBalance(second.id),50);
  for (const [kind, limit] of [["audio", 2], ["digest", 3]] as const) {
    for (let i = 0; i < limit; i++) {
      const token = (await reserveTrialItem(first.id, randomUUID(), kind))!;
      await assert.rejects(reserveTrialItem(first.id, randomUUID(), kind));
      await db.transaction(tx => settleTrialItem(tx, first.id, token, 1, kind));
    }
    await assert.rejects(reserveTrialItem(first.id, randomUUID(), kind));
    assert.equal(await trialBalance(second.id, kind), limit);
  }
  console.log("Passed trial metering, rollback, concurrent duplicate, quota boundary and workspace isolation");
}
main().then(() => process.exit(0)).catch(error => {console.error(error);process.exit(1);});
