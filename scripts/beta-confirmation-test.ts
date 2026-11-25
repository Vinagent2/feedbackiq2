import assert from "node:assert/strict";
import { NextRequest } from "next/server";

// This script runs in its own process. Both Auth and the beta flag use test settings.
process.env.PRIVATE_BETA = "true";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-only";

async function main() {
  const calls: string[] = [];
  let logoutFails = false;
  const auth = {
    async exchangeCodeForSession(code: string) {
      calls.push("exchange:" + code);
      return { error: code === "expired" ? { message: "Expired" } : null };
    },
    async verifyOtp(input: { type: string; token_hash: string }) {
      calls.push("verify:" + input.type + ":" + input.token_hash);
      return { error: null };
    },
    async signOut(input: { scope: string }) {
      calls.push("logout:" + input.scope);
      return { error: logoutFails ? { message: "Unavailable" } : null };
    },
  };
  const clientPath = require.resolve("../src/lib/supabase/server");
  require(clientPath);
  const clientModule = require.cache[clientPath]!;
  clientModule.exports = { createSupabaseServerClient: async () => ({ auth }) };
  const { GET } = await import("../src/app/beta/confirm/route");
  const origin = "https://beta.example.test";
  const confirm = (query: string) => GET(new NextRequest(origin + "/beta/confirm?" + query));

  for (const [query, expectedCalls] of [
    ["code=fresh", ["exchange:fresh", "logout:local"]],
    ["token_hash=legacy", ["verify:email:legacy", "logout:local"]],
  ] as const) {
    calls.length = 0;
    const response = await confirm(query + "&invite=test-invite");
    assert.equal(response.status, 307);
    const location = new URL(response.headers.get("location")!);
    assert.equal(location.origin + location.pathname, origin + "/beta/sign-in");
    assert.equal(location.searchParams.get("confirmed"), "1");
    assert.equal(location.searchParams.get("invite"), "test-invite");
    assert.deepEqual(calls, expectedCalls);
  }

  for (const query of ["code=expired", ""]) {
    calls.length = 0;
    const response = await confirm(query);
    assert.equal(response.headers.get("location"), origin + "/beta/sign-in?expired=1");
    assert.deepEqual(calls, query ? ["exchange:expired"] : []);
  }

  logoutFails = true;
  const failedLogout = await confirm("code=fresh");
  assert.equal(failedLogout.status, 503);
  assert.equal(failedLogout.headers.get("location"), null);

  process.env.PRIVATE_BETA = "false";
  calls.length = 0;
  assert.equal((await confirm("code=fresh")).status, 404);
  assert.deepEqual(calls, []);
  console.log("Passed six beta confirmation cases");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
