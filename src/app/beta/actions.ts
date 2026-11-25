"use server";

import { checkResetPassword } from "@/lib/password";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { betaEnabled } from "@/lib/beta-access";
import { issueInvite, joinBeta, maySendCode } from "@/lib/beta-workspace";
import { requireWorkspace, WS_COOKIE } from "@/lib/workspace";
import { roleEnum } from "@/db/schema";

function fields(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const invite = String(form.get("invite") ?? "");
  return {email, invite};
}

export async function betaAction(_state: string, form: FormData): Promise<string> {
  if (!betaEnabled()) return "Private beta access is closed.";
  const {email, invite} = fields(form);
  const step = form.get("step");
  const client = await createSupabaseServerClient();
  if (step === "signup" || step === "signin") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
    const password = String(form.get("password") ?? "");
    const sent = "For a new, invited account, open the confirmation email in this browser. Already confirmed your address? Sign in with your existing password or use Reset your password.";
    if (step === "signup") {
      const invalid = checkResetPassword(password, password);
      if (invalid) return invalid;
    }
    const denied = "Sign-in failed. Check your beta invitation and password, or use Reset your password.";
    if (!await maySendCode(email, invite)) return step === "signup" ? sent : denied;
    const destination = "/beta" + (invite ? "?invite=" + encodeURIComponent(invite) : "");
    if (step === "signup") {
      const origin = process.env.BETA_APP_ORIGIN;
      if (!origin) return "Beta signup is temporarily unavailable.";
      const callback = new URL("/beta/confirm", origin);
      if (invite) callback.searchParams.set("invite", invite);
      const {data, error} = await client.auth.signUp({email, password, options: {emailRedirectTo: callback.href}});
      if (error?.status === 429) return "Too many requests. Please try again later.";
      if (error && error.code !== "user_already_exists") return "Signup could not finish. Please try again or sign in.";
      if (!data.session) return sent;
    } else {
      const {error} = await client.auth.signInWithPassword({email, password});
      if (error) return denied;
    }
    redirect(destination);
  }
  if (step !== "finish") return "Choose a valid action.";
  const {data} = await client.auth.getUser();
  if (!data.user?.email || !data.user.email_confirmed_at) return "Verify your email to continue.";
  let result;
  try {
    result = await joinBeta(data.user.email.toLowerCase(), String(form.get("name") ?? "").trim(), invite);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (["Ask the workspace owner for a fresh invitation.", "A beta invitation is required.",
      "Enter a workspace name of up to 100 characters."].includes(message)) return message;
    return "Setup could not finish. Please try again.";
  }
  if (result.workspaceId) (await cookies()).set(WS_COOKIE, result.workspaceId, {httpOnly: true, sameSite: "lax", path: "/"});
  redirect(result.created ? "/beta/welcome" : "/dashboard");
}

export async function inviteAction(_state: string, form: FormData): Promise<string> {
  if (!betaEnabled()) return "Private beta access is closed.";
  const ctx = await requireWorkspace();
  if (ctx.role !== "owner") return "Only an owner can invite teammates.";
  const {email} = fields(form);
  const role = roleEnum.enumValues.find(value => value === form.get("role"));
  if (!role || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email and role.";
  return "/beta?invite=" + await issueInvite(ctx.workspace.id, email, role);
}
