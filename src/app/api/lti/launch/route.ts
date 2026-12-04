import { randomBytes } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { deploymentOf, fetchKeys, lineItemOf, sha256, targetOf, verifyIdToken } from "@/lib/lti";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const refuse = () =>
  new NextResponse("This link could not be opened. Please open it again from your college site, in a new window.", { status: 401 });

// Step 2: the LMS posts a signed token saying who opened what.
export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const token = form.get("id_token");
    const state = form.get("state");
    if (typeof token !== "string" || typeof state !== "string" || token.length > 20_000) return refuse();
    // The same browser must have started this.
    const cookie = `lti_${state.slice(0, 16)}`;
    if (!/^[A-Za-z0-9_-]{43}$/.test(state) || request.cookies.get(cookie)?.value !== state) return refuse();

    const admin = createSupabaseAdminClient();
    // Deleting it makes the state and nonce work once.
    const { data: saved } = await admin
      .from("lti_states")
      .delete()
      .eq("state", state)
      .gt("expires_at", new Date().toISOString())
      .select("issuer, client_id, nonce")
      .maybeSingle();
    if (!saved) return refuse();

    const { data: platforms } = await admin
      .from("lti_platforms")
      .select("id, deployment_id, jwks_url")
      .eq("issuer", saved.issuer)
      .eq("client_id", saved.client_id);
    if (!platforms?.length) return refuse();

    const claims = verifyIdToken(token, await fetchKeys(platforms[0].jwks_url), {
      issuer: saved.issuer,
      clientId: saved.client_id,
      nonce: saved.nonce,
    });
    const platform = platforms.find((row) => row.deployment_id === deploymentOf(claims));
    if (!platform) return refuse();

    const secret = randomBytes(32).toString("base64url");
    const { data: launch, error } = await admin
      .from("lti_launches")
      .insert({
        platform_id: platform.id,
        sub: claims.sub,
        target: targetOf(claims),
        lineitem: lineItemOf(claims),
        secret_hash: sha256(secret),
        expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      })
      .select("id")
      .single();
    if (error) throw error;

    const response = NextResponse.redirect(`${site.url}/lti/${launch.id}`, 303);
    response.cookies.delete({ name: cookie, path: "/api/lti", secure: true, sameSite: "none" });
    response.cookies.set(`lti_launch_${launch.id}`, secret, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/lti", maxAge: 24 * 3600 });
    return response;
  } catch (error) {
    console.error("[LTI_LAUNCH]", error);
    return refuse();
  }
}
