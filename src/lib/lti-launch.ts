import "server-only";

import { cookies } from "next/headers";

import { ApiFailure, idField, unwrap, type ApiContext } from "@/lib/api-route";
import { sha256 } from "@/lib/lti";

/** The launch, if this browser made it. */
export async function getLaunch({ admin, user }: ApiContext, value: unknown) {
  const id = idField(value);
  const secret = (await cookies()).get(`lti_launch_${id}`)?.value;
  const launch = unwrap(
    await admin
      .from("lti_launches")
      .select("id, platform_id, sub, target, lineitem, secret_hash, user_id, lti_platforms(name, organization_id, issuer, client_id, auth_url, token_url, jwks_url, organizations(name))")
      .eq("id", id)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle(),
  );
  if (!launch || !secret || sha256(secret) !== launch.secret_hash || (launch.user_id && launch.user_id !== user.id)) {
    throw new ApiFailure("This link has expired. Open it again from your college site.", 404);
  }
  // PostgREST returns one object for a to-one relation; the types say array.
  const platform = launch.lti_platforms as unknown as {
    name: string; organization_id: string; issuer: string; client_id: string; auth_url: string; token_url: string; jwks_url: string;
    organizations: { name: string };
  };
  return { ...launch, platform };
}
