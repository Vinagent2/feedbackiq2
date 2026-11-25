"use client";

import { useActionState, useState } from "react";
import { betaAction, inviteAction } from "./actions";

const input = "block w-full rounded border border-border bg-surface p-2 my-2";
const button = "rounded bg-indigo px-4 py-2 text-white disabled:opacity-60";
export function BetaForm({email, invite, needsName, signin}: {email?: string; invite: string; needsName: boolean; signin: boolean}) {
  const signup = !signin;
  const switchParams = new URLSearchParams();
  if (invite) switchParams.set("invite", invite);
  if (signup) switchParams.set("mode", "signin");
  const switchUrl = switchParams.size ? "/beta?" + switchParams.toString() : "/beta";
  const [address, setAddress] = useState("");
  const [message, action, busy] = useActionState(betaAction, "");
  return <form action={action} className="space-y-3">
    <input type="hidden" name="invite" value={invite}/>
    {email ? <>
      <p>Signed in as {email}.</p>
      {needsName && <label>Workspace name<input name="name" required maxLength={100} className={input}/></label>}
      <button className={button} name="step" value="finish" disabled={busy}>{invite ? "Accept invitation" : needsName ? "Create workspace" : "Open workspace"}</button>
    </> : <>
      <h2 className="font-semibold">{signup ? "Create a beta account" : "Sign in to your beta account"}</h2>
      <p>{signup ? "New beta users receive a confirmation email. If you’ve already confirmed your email, sign in with your existing password." : "Use the password for your confirmed account."}</p>
      <input type="hidden" name="step" value={signup ? "signup" : "signin"}/>
      <label>Email address<input type="email" name="email" value={address} onChange={e => setAddress(e.target.value)} required autoComplete="email" className={input}/></label>
      <label className="block">Password<input type="password" name="password" required autoComplete={signup ? "new-password" : "current-password"} className={input}/></label>
      <button type="submit" disabled={busy} className={button}>{signup ? "Create account" : "Sign in"}</button>
      <a href={switchUrl} className="block underline">{signup ? "Already registered? Sign in" : "Create a new account"}</a>
      <a href="/forgot-password" className="block underline">Reset your password</a>
    </>}
    <p role="status">{message}</p>
  </form>;
}

export function InviteForm() {
  const [result, action, busy] = useActionState(inviteAction, "");
  return <form action={action} className="rounded border border-border p-5 space-y-3">
    <h2 className="font-semibold">Invite a teammate</h2>
    <label>Email address<input name="email" type="email" required className={input}/></label>
    <label>Workspace role<select name="role" defaultValue="contributor" className={input}>
      {["contributor","engineer","executive","viewer","owner"].map(role => <option key={role}>{role}</option>)}
    </select></label>
    <button disabled={busy} className={button}>Create invitation link</button>
    {result.startsWith("/beta?") ? <label className="block">Share this link with the teammate. It expires in seven days.
      <input readOnly value={window.location.origin + result} onFocus={e => e.target.select()} className={input}/>
    </label> : <p role="status">{result}</p>}
  </form>;
}
