import { and, eq, gt, lt, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export const TRIAL_ITEMS = 50;
export class TrialLimitError extends Error {}
const usage = schema.betaAiUsage;
type Tx = Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0];
const cutoff = sql`now() - interval '10 minutes'`;

async function available(db: Awaited<ReturnType<typeof getDb>> | Tx, workspaceId: string) {
  const [row] = await db.select({used: sql<number>`coalesce(sum(${usage.units}), 0)`}).from(usage)
    .where(and(eq(usage.workspaceId, workspaceId), or(eq(usage.settled, true), gt(usage.reservedAt, cutoff))));
  return Math.max(0, TRIAL_ITEMS - Number(row.used));
}

export async function trialBalance(workspaceId: string) {
  return available(await getDb(), workspaceId);
}

export async function reserveTrialItem(workspaceId: string, itemId: string) {
  const db = await getDb();
  return db.transaction(async tx => {
    await tx.select({id: schema.workspaces.id}).from(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId)).for("update");
    await tx.delete(usage).where(and(eq(usage.workspaceId, workspaceId), eq(usage.settled, false), lt(usage.reservedAt, cutoff)));
    if (await available(tx, workspaceId) < 1) throw new TrialLimitError("No trial items available. Connect a workspace AI key in Integrations to continue.");
    const [row] = await tx.insert(usage).values({workspaceId, itemId, units: 1})
      .onConflictDoNothing().returning({id: usage.id});
    return row?.id;
  });
}

export async function settleTrialItem(tx: Tx, workspaceId: string, reservation: string, units: number) {
  await tx.select({id: schema.workspaces.id}).from(schema.workspaces)
    .where(eq(schema.workspaces.id, workspaceId)).for("update");
  if (units > 1 + await available(tx, workspaceId)) throw new TrialLimitError("This source contains more feedback than the remaining trial allowance. Connect a workspace key or analyse a smaller source.");
  if (units === 0) {
    await tx.delete(usage).where(and(eq(usage.id, reservation), eq(usage.settled, false)));
    return;
  }
  const saved = await tx.update(usage).set({settled: true, units})
    .where(and(eq(usage.id, reservation), eq(usage.settled, false))).returning({id: usage.id});
  if (!saved.length) throw Error("Analysis reservation expired. Please retry.");
}

export async function releaseTrialItem(reservation: string) {
  await (await getDb()).delete(usage).where(and(eq(usage.id, reservation), eq(usage.settled, false)));
}
