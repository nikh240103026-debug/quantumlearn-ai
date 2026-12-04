import { randomBytes } from "node:crypto";

import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const TEN_MINUTES = 600;

// Step 1: the LMS says somebody wants to open us. We send them back to the
// LMS's own login address with a one-time state and nonce.
async function handle(values: URLSearchParams | FormData) {
  const read = (name: string) => {
    const value = values.get(name);
    return typeof value === "string" ? value.slice(0, 2000) : "";
  };
  const issuer = read("iss");
  const clientId = read("client_id");
  if (!issuer || !read("login_hint")) return new NextResponse("Invalid LMS request.", { status: 400 });

  const admin = createSupabaseAdminClient();
  let query = admin.from("lti_platforms").select("client_id, auth_url").eq("issuer", issuer);
  if (clientId) query = query.eq("client_id", clientId);
  const { data, error } = await query.limit(50);
  if (error) console.error("[LTI_LOGIN]", error);
  // Several deployments share a client; several clients need client_id.
  const platform = data?.length && new Set(data.map((row) => row.client_id)).size === 1 ? data[0] : null;
  if (!platform) return new NextResponse("This LMS isn't connected.", { status: 404 });

  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  await admin.from("lti_states").delete().lt("expires_at", new Date().toISOString());
  const saved = await admin.from("lti_states").insert({
    state,
    nonce,
    issuer,
    client_id: platform.client_id,
    expires_at: new Date(Date.now() + TEN_MINUTES * 1000).toISOString(),
  });
  if (saved.error) {
    console.error("[LTI_LOGIN]", saved.error);
    return new NextResponse("Please try again.", { status: 500 });
  }

  const url = new URL(platform.auth_url);
  for (const [name, value] of Object.entries({
    scope: "openid",
    response_type: "id_token",
    response_mode: "form_post",
    prompt: "none",
    client_id: platform.client_id,
    redirect_uri: `${site.url}/api/lti/launch`,
    login_hint: read("login_hint"),
    lti_message_hint: read("lti_message_hint"),
    state,
    nonce,
  })) {
    if (value) url.searchParams.set(name, value);
  }

  const response = NextResponse.redirect(url, 302);
  // None: the LMS posts the next step from its own site.
  response.cookies.set(`lti_${state.slice(0, 16)}`, state, { httpOnly: true, secure: true, sameSite: "none", path: "/api/lti", maxAge: TEN_MINUTES });
  return response;
}

export async function GET(request: Request) {
  return handle(new URL(request.url).searchParams);
}

export async function POST(request: Request) {
  return handle(await request.formData());
}
