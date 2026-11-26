import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { issueInvite, joinBeta, maySendCode } from "../src/lib/beta-workspace";

async function main() {
  if (process.env.DATABASE_URL || !process.env.PGLITE_DIR) throw Error("Use an isolated PGlite test database");
  const db = await getDb();
  const first = "owner-a@example.test", second = "owner-b@example.test", teammate = "member@example.test";
  process.env.BETA_OWNER_EMAILS = [first, second].join(",");
  assert.equal(await maySendCode(teammate, ""), false);
  await assert.rejects(joinBeta(teammate, "Unapproved", ""));
  const results = await Promise.all([joinBeta(first, "Team A", ""), joinBeta(first, "Team A", "")]);
  const teamA = results.find(r => r.created)?.workspaceId;
  assert.ok(teamA);
  assert.equal(results.filter(r => r.created).length, 1);
  assert.equal((await db.select().from(schema.tenants).where(eq(schema.tenants.name, "Team A"))).length, 1);
  const {workspaceId: teamB} = await joinBeta(second, "Team B", "");
  assert.ok(teamB && teamA !== teamB);
  const members = async (workspaceId: string) => db.select({email: schema.users.email, role: schema.workspaceMembers.role})
    .from(schema.workspaceMembers).innerJoin(schema.users, eq(schema.users.id, schema.workspaceMembers.userId))
    .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
  assert.deepEqual(await members(teamA), [{email: first, role: "owner"}]);
  const invite = await issueInvite(teamA, teammate, "viewer");
  assert.equal(await maySendCode(teammate, invite), true);
  await assert.rejects(joinBeta(second, "", invite));
  assert.equal((await joinBeta(teammate, "", invite)).workspaceId, teamA);
  await assert.rejects(joinBeta(teammate, "", invite));
  assert.deepEqual(await members(teamB), [{email: second, role: "owner"}]);
  assert.equal((await members(teamA)).find(u => u.email === teammate)?.role, "viewer");
  const expired = await issueInvite(teamB, teammate, "engineer");
  await db.update(schema.betaInvitations).set({expiresAt: new Date(0)}).where(eq(schema.betaInvitations.workspaceId, teamB));
  await assert.rejects(joinBeta(teammate, "", expired));
  const next = await issueInvite(teamB, teammate, "engineer");
  assert.equal((await joinBeta(teammate, "", next)).workspaceId, teamB);
  assert.equal((await db.select().from(schema.users).where(eq(schema.users.email, teammate))).length, 1);
  console.log("Passed beta owner retries, separate teams, verified-account invitation matching, expiry and single use");
}
main().catch(e => {console.error(e); process.exitCode = 1;});
