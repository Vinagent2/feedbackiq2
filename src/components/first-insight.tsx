import Link from "next/link";
import { ExpandableQuote } from "@/components/expandable-quote";
import { loadFirstInsight } from "@/lib/first-insight";

export async function FirstInsight({workspaceId, guideEmpty = false}: {workspaceId: string; guideEmpty?: boolean}) {
  const insight = await loadFirstInsight(workspaceId);
  if (!insight) return guideEmpty ? (
    <p className="mb-5 rounded border border-border bg-surface p-4">
      Your first insight will appear here when a theme has approved feedback. Run AI analysis and review the suggested classifications below.
    </p>
  ) : null;

  return <section className="mb-5 space-y-3 rounded-[var(--radius-card)] border border-border bg-surface p-5">
    <h2 className="text-lg font-semibold">{insight.title}</h2>
    <p className="text-sm text-muted">Most supported theme in this workspace · {insight.mentions} approved {insight.mentions === 1 ? "mention" : "mentions"}</p>
    {insight.quotes.map(item => <blockquote key={item.id} className="border-l-2 border-indigo pl-3 text-sm">
      <ExpandableQuote quote={item.quote}/>
    </blockquote>)}
    <Link href={`/themes/${insight.id}`} className="inline-block font-semibold text-indigo hover:underline">Review theme and feedback →</Link>
  </section>;
}
