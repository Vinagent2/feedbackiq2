import { notFound } from "next/navigation";
import { betaEnabled } from "@/lib/beta-access";
import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOut } from "@/app/login/actions";
import { BetaForm } from "./forms";

export const dynamic = "force-dynamic";
export default async function BetaPage({searchParams}: {searchParams: Promise<{invite?: string; expired?: string}>}) {
  if (!betaEnabled()) notFound();
  const {invite = "", expired} = await searchParams;
  const client = await createSupabaseServerClient();
  const {data} = await client.auth.getUser();
  const email = data.user?.email_confirmed_at ? data.user.email : undefined;
  return <main className="mx-auto max-w-md p-6 pt-20">
    <h1 className="text-2xl font-semibold mb-5">{invite ? "Join your teammate’s workspace" : "Insight Hub private beta"}</h1>
    {expired && <p role="status">This email link has expired or was already used. Request a fresh code if you still need to sign in.</p>}
    <BetaForm email={email} invite={invite} needsName={Boolean(email && !invite && !(await getCurrentUser()))}/>
    {email && <form action={signOut}><button className="mt-4 underline">Sign out to use another email</button></form>}
  </main>;
}
