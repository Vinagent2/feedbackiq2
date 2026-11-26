import { and, eq, gt, lt, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

import { betaEnabled } from "@/lib/beta-access";
import { betaTrialKey, getAiKeyStatus } from "./workspace-key";

export const TRIAL_ITEMS = 50;
export const trialLimits = {feedback: TRIAL_ITEMS, digest: 3, audio: 2} as const;
type Kind = keyof typeof trialLimits;
export async function outputTrial(workspaceId: string, kind: "digest" | "audio") {
  if (!betaEnabled() || (await getAiKeyStatus(workspaceId)).hasOwnKey) return null;
  return {key: betaTrialKey(), remaining: await trialBalance(workspaceId, kind)};
}
export class TrialLimitError extends Error {}
const usage = schema.betaAiUsage;
type Tx = Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0];
const cutoff = sql`now() - interval '10 minutes'`;

async function available(db: Awaited<ReturnType<typeof getDb>> | Tx, workspaceId: string, kind: Kind) {
  const [row] = await db.select({used: sql<number>`coalesce(sum(${usage.units}), 0)`}).from(usage)
    .where(and(eq(usage.workspaceId, workspaceId), eq(usage.kind, kind), or(eq(usage.settled, true), gt(usage.reservedAt, cutoff))));
  return Math.max(0, trialLimits[kind] - Number(row.used));
}

export async function trialBalance(workspaceId: string, kind: Kind = "feedback") {
  return available(await getDb(), workspaceId, kind);
}

export async function reserveTrialItem(workspaceId: string, itemId: string, kind: Kind = "feedback") {
  const db = await getDb();
  return db.transaction(async tx => {
    await tx.select({id: schema.workspaces.id}).from(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId)).for("update");
    await tx.delete(usage).where(and(eq(usage.workspaceId, workspaceId), eq(usage.settled, false), lt(usage.reservedAt, cutoff)));
    if (await available(tx, workspaceId, kind) < 1) throw new TrialLimitError("No trial allowance remaining for this action. Connect a workspace AI key in Integrations to continue.");
    if (kind !== "feedback") {
      const [pending] = await tx.select({id: usage.id}).from(usage)
        .where(and(eq(usage.workspaceId, workspaceId), eq(usage.kind, kind), eq(usage.settled, false))).limit(1);
      if (pending) throw new TrialLimitError("Generation is already in progress. Wait for it to finish.");
    }
    const [row] = await tx.insert(usage).values({workspaceId, itemId, kind, units: 1})
      .onConflictDoNothing().returning({id: usage.id});
    return row?.id;
  });
}

export async function settleTrialItem(tx: Tx, workspaceId: string, reservation: string, units: number, kind: Kind = "feedback") {
  await tx.select({id: schema.workspaces.id}).from(schema.workspaces)
    .where(eq(schema.workspaces.id, workspaceId)).for("update");
  if (units > 1 + await available(tx, workspaceId, kind)) throw new TrialLimitError("This source contains more feedback than the remaining trial allowance. Connect a workspace key or analyse a smaller source.");
  if (units === 0) {
    await tx.delete(usage).where(and(eq(usage.id, reservation), eq(usage.settled, false)));
    return;
  }
  const saved = await tx.update(usage).set({settled: true, units})
    .where(and(eq(usage.id, reservation), eq(usage.workspaceId, workspaceId), eq(usage.kind, kind), eq(usage.settled, false))).returning({id: usage.id});
  if (!saved.length) throw Error("Analysis reservation expired. Please retry.");
}

export async function releaseTrialItem(reservation: string) {
  await (await getDb()).delete(usage).where(and(eq(usage.id, reservation), eq(usage.settled, false)));
}
