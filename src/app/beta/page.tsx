import { notFound, redirect } from "next/navigation";
import { betaEnabled } from "@/lib/beta-access";
import { getWorkspaceContext } from "@/lib/workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOut } from "@/app/login/actions";
import { BetaForm } from "./forms";

export const dynamic = "force-dynamic";
export default async function BetaPage({searchParams}: {searchParams: Promise<{invite?: string; expired?: string; confirmed?: string; mode?: string}>}) {
  if (!betaEnabled()) notFound();
  const {invite = "", expired, confirmed, mode} = await searchParams;
  const client = await createSupabaseServerClient();
  const {data} = await client.auth.getUser();
  const email = data.user?.email_confirmed_at ? data.user.email : undefined;
  if (email && !invite && await getWorkspaceContext()) redirect("/dashboard");
  return <main className="mx-auto max-w-md p-6 pt-20">
    <h1 className="text-2xl font-semibold mb-5">{invite ? "Join your teammate’s workspace" : email ? "Create your workspace" : "Insight Hub private beta"}</h1>
    {!email && mode === "signin" && confirmed === "1" && !expired && <p role="status">Email confirmed. Sign in to continue.</p>}
    {expired && <p role="status">We couldn’t complete the confirmation in this browser. Try signing in, or open a fresh confirmation email in the browser where you signed up.</p>}
    <BetaForm key={mode === "signin" ? "signin" : "signup"} signin={mode === "signin"} email={email} invite={invite} needsName={Boolean(email && !invite)}/>
    {email && <form action={signOut}><button className="mt-4 underline">Sign out to use another email</button></form>}
  </main>;
}
