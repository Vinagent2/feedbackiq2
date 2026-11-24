import { addSampleData } from "@/app/(app)/dashboard/sample-actions";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { betaEnabled } from "@/lib/beta-access";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function Welcome() {
  if (!betaEnabled()) notFound();
  const ctx = await getWorkspaceContext();
  if (!ctx) redirect("/beta");
  return <main className="mx-auto max-w-xl space-y-5 p-8">
    <h1 className="text-2xl font-semibold">Welcome to {ctx.workspace.name}</h1>
    <Link href="/ingest" className="inline-block rounded bg-indigo px-4 py-2 text-white">Import my feedback</Link>
    <form action={async (form: FormData) => {
      "use server";
      const result = await addSampleData({}, form);
      redirect(result.error ? "/dashboard" : "/themes");
    }}><button className="rounded border border-border px-4 py-2">Try sample feedback</button></form>
  </main>;
}
