"use server";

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
  if (step === "request" || step === "verify") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
    if (step === "request") {
      if (await maySendCode(email, invite)) {
        const origin = process.env.BETA_APP_ORIGIN;
        const emailRedirectTo = origin
          ? new URL("/beta/confirm?invite=" + encodeURIComponent(invite), origin).toString()
          : undefined;
        const {error} = await client.auth.signInWithOtp({email, options: {emailRedirectTo}});
        if (error) return "Email delivery is unavailable. Please try again later.";
      }
      return "If you have access, a sign-in code is on its way. Enter it below.";
    }
    const token = String(form.get("code") ?? "").trim();
    const {error} = await client.auth.verifyOtp({email, token, type: "email"});
    if (error) return "That code is invalid or expired. Request a new code.";
    redirect("/beta" + (invite ? "?invite=" + encodeURIComponent(invite) : ""));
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
