import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export async function loadFirstInsight(workspaceId: string) {
  const db = await getDb();
  const { feedbackItems: items, themes } = schema;
  const approved = and(eq(items.workspaceId, workspaceId), eq(items.reviewStatus, "approved"),
    sql`length(trim(${items.quote})) > 0`);
  const mentions = count();
  const [theme] = await db.select({id: themes.id, title: themes.title, mentions})
    .from(items).innerJoin(themes, eq(items.themeId, themes.id))
    .where(and(approved, eq(themes.workspaceId, workspaceId)))
    .groupBy(themes.id, themes.title)
    .orderBy(desc(mentions), asc(themes.title), asc(themes.id)).limit(1);
  if (!theme) return null;
  const quotes = await db.select({id: items.id, quote: items.quote}).from(items)
    .where(and(approved, eq(items.themeId, theme.id)))
    .orderBy(desc(items.createdAt), asc(items.id)).limit(2);
  return quotes.length ? {...theme, quotes} : null;
}
