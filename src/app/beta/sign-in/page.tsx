import { notFound, redirect } from "next/navigation";
import { betaEnabled } from "@/lib/beta-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BetaForm } from "../forms";

export const dynamic = "force-dynamic";
export default async function BetaSignInPage({searchParams}: {searchParams: Promise<{invite?: string; confirmed?: string; expired?: string}>}) {
  if (!betaEnabled()) notFound();
  const {invite = "", confirmed, expired} = await searchParams;
  const client = await createSupabaseServerClient();
  const {data} = await client.auth.getUser();
  if (data.user?.email_confirmed_at) redirect("/beta" + (invite ? "?invite=" + encodeURIComponent(invite) : ""));
  return <main className="mx-auto max-w-md p-6 pt-20">
    <h1 className="text-2xl font-semibold mb-5">Insight Hub private beta</h1>
    {expired ? <p role="status">We couldn’t complete the confirmation in this browser. Open a fresh link in the browser where you registered.</p>
      : confirmed === "1" && <p role="status">Email confirmed. Sign in to continue.</p>}
    <BetaForm signin email={undefined} invite={invite} needsName={false}/>
  </main>;
}
