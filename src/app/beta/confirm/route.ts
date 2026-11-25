import { NextRequest, NextResponse } from "next/server";
import { betaEnabled } from "@/lib/beta-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  if (!betaEnabled()) return new NextResponse(null, {status: 404});
  const {searchParams, origin} = request.nextUrl;
  const destination = new URL("/beta", origin);
  const invite = searchParams.get("invite");
  if (invite) destination.searchParams.set("invite", invite);
  const hash = searchParams.get("token_hash");
  const client = await createSupabaseServerClient();
  const code = searchParams.get("code");
  let verified;
  if (code) verified = await client.auth.exchangeCodeForSession(code);
  else if (hash) verified = await client.auth.verifyOtp({type: "email", token_hash: hash});
  if (!verified || verified.error) destination.searchParams.set("expired", "1");
  const response = NextResponse.redirect(destination);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
