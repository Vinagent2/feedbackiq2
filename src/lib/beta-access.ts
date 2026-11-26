import { authMode } from "./supabase/env";

export function betaEnabled() {
  return process.env.PRIVATE_BETA === "true" && authMode() === "supabase";
}

export function approvedOwner(email: string) {
  return (process.env.BETA_OWNER_EMAILS ?? "").split(",")
    .some(value => value.trim().toLowerCase() === email.toLowerCase() && email.length > 0);
}
