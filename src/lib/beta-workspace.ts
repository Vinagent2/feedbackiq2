import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { RoleT } from "@/db/schema";
import { approvedOwner } from "./beta-access";

function invitationFilter(token: string, email: string) {
  const table = schema.betaInvitations;
  return and(eq(table.digest, createHash("sha256").update(token).digest("hex")),
    eq(table.email, email), gt(table.expiresAt, sql`now()`));
}

export async function maySendCode(email: string, token: string) {
  const db = await getDb();
  if (token) {
    const [invite] = await db.select().from(schema.betaInvitations).where(invitationFilter(token, email));
    return Boolean(invite);
  }
  if (approvedOwner(email)) return true;
  const [existing] = await db.select({ id: schema.users.id }).from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${email}`).limit(1);
  return Boolean(existing);
}

export async function issueInvite(workspaceId: string, email: string, role: RoleT) {
  const token = randomBytes(32).toString("hex");
  const db = await getDb();
  await db.insert(schema.betaInvitations).values({
    workspaceId, email, role, digest: createHash("sha256").update(token).digest("hex"),
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
  return token;
}

export async function joinBeta(email: string, name: string, token: string) {
  const db = await getDb();
  return db.transaction(async tx => {
    // Serialize setup for the same verified email, even across app instances.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`);
    const [existing] = await tx.select().from(schema.users)
      .where(sql`lower(${schema.users.email}) = ${email}`).limit(1);
    if (token) {
      const [invite] = await tx.delete(schema.betaInvitations)
        .where(invitationFilter(token, email)).returning();
      if (!invite) throw new Error("Ask the workspace owner for a fresh invitation.");
      const [ws] = await tx.select().from(schema.workspaces).where(eq(schema.workspaces.id, invite.workspaceId));
      const user = existing ?? (await tx.insert(schema.users).values({
        tenantId: ws.tenantId, email, name: email.split("@")[0], role: invite.role,
      }).returning())[0];
      await tx.insert(schema.workspaceMembers).values({workspaceId: ws.id, userId: user.id, role: invite.role}).onConflictDoNothing();
      return {workspaceId: ws.id, created: false};
    }
    if (existing) return {workspaceId: null, created: false};
    if (!approvedOwner(email)) throw new Error("A beta invitation is required.");
    if (!name || name.length > 100) throw new Error("Enter a workspace name of up to 100 characters.");
    const [org] = await tx.insert(schema.tenants).values({name}).returning();
    const [ws] = await tx.insert(schema.workspaces).values({tenantId: org.id, name}).returning();
    const [owner] = await tx.insert(schema.users).values({tenantId: org.id, name: email.split("@")[0], email, role: "owner"}).returning();
    await tx.insert(schema.workspaceMembers).values({workspaceId: ws.id, userId: owner.id, role: "owner"});
    await tx.insert(schema.workspaceAiSettings).values({workspaceId: ws.id, updatedBy: owner.id, allowPlatformKey: false});
    return {workspaceId: ws.id, created: true};
  });
}
