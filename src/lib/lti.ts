import "server-only";

import { createHash, createPrivateKey, createPublicKey, randomUUID, sign, verify, type JsonWebKey, type KeyObject } from "node:crypto";

import { site } from "@/lib/site";

/*
 * LTI 1.3: an LMS such as Moodle or Canvas opens a lesson or assessment here,
 * and can be sent the score. A launch never signs anybody in and never matches
 * people by email. The learner connects their own account once.
 */

export class LtiError extends Error {}

const CLAIM = "https://purl.imsglobal.org/spec/lti/claim/";
const AGS = "https://purl.imsglobal.org/spec/lti-ags/claim/endpoint";
const SCORE_SCOPE = "https://purl.imsglobal.org/spec/lti-ags/scope/score";
const CLOCK_SKEW = 60;
const MAX_AGE = 600;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

type Jwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
export type LtiPlatform = { issuer: string; client_id: string; auth_url: string; token_url: string; jwks_url: string };
export type LtiClaims = Record<string, unknown> & { sub: string };

export function verifyIdToken(
  token: string,
  keys: Jwk[],
  expected: { issuer: string; clientId: string; nonce: string },
  now = Date.now() / 1000,
): LtiClaims {
  const [head, body, signature, extra] = token.split(".");
  if (!head || !body || !signature || extra !== undefined) throw new LtiError("token");

  let header: { alg?: string; kid?: string };
  let claims: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(head, "base64url").toString());
    claims = JSON.parse(Buffer.from(body, "base64url").toString());
  } catch {
    throw new LtiError("token");
  }

  // Only RS256, so neither "none" nor a shared-secret algorithm is accepted.
  if (header.alg !== "RS256") throw new LtiError("algorithm");
  const jwk = keys.find((key) => key.kty === "RSA" && key.kid === header.kid && (!key.alg || key.alg === "RS256") && key.use !== "enc");
  if (!header.kid || !jwk) throw new LtiError("key");
  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  if (!verify("RSA-SHA256", Buffer.from(`${head}.${body}`), publicKey, Buffer.from(signature, "base64url"))) {
    throw new LtiError("signature");
  }

  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== expected.issuer) throw new LtiError("issuer");
  if (!audience.includes(expected.clientId)) throw new LtiError("audience");
  if ((audience.length > 1 || claims.azp !== undefined) && claims.azp !== expected.clientId) throw new LtiError("azp");
  if (claims.nonce !== expected.nonce) throw new LtiError("nonce");
  if (typeof claims.exp !== "number" || claims.exp < now - CLOCK_SKEW) throw new LtiError("expired");
  if (typeof claims.iat !== "number" || claims.iat > now + CLOCK_SKEW || claims.iat < now - MAX_AGE) throw new LtiError("time");
  if (typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 255) throw new LtiError("sub");
  if (claims[`${CLAIM}version`] !== "1.3.0") throw new LtiError("version");
  if (claims[`${CLAIM}message_type`] !== "LtiResourceLinkRequest") throw new LtiError("message type");
  return claims as LtiClaims;
}

export const deploymentOf = (claims: LtiClaims) => claims[`${CLAIM}deployment_id`];

/** Only a lesson or assessment on this site; anything else opens the dashboard. */
export function targetOf(claims: LtiClaims): string {
  try {
    const url = new URL(String(claims[`${CLAIM}target_link_uri`]));
    const own = [site.url, ...site.addresses].map((address) => new URL(address).origin);
    if (own.includes(url.origin) && /^\/(learn|practice\/assessment)\/[A-Za-z0-9_-]{1,120}$/.test(url.pathname)) {
      return url.pathname;
    }
  } catch {
    // Falls through.
  }
  return "/dashboard";
}

export function lineItemOf(claims: LtiClaims): string | null {
  const endpoint = claims[AGS] as { lineitem?: unknown; scope?: unknown } | undefined;
  if (typeof endpoint?.lineitem !== "string" || !Array.isArray(endpoint.scope) || !endpoint.scope.includes(SCORE_SCOPE)) return null;
  try {
    const url = new URL(endpoint.lineitem);
    return url.protocol === "https:" && !url.username && /\.[a-z]{2,}$/i.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

/** The scores address keeps the line item's query string. */
export function scoresUrl(lineItem: string): string {
  const url = new URL(lineItem);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/scores`;
  return url.href;
}

export async function fetchKeys(url: string): Promise<Jwk[]> {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new LtiError("keyset");
  const keys = ((await response.json()) as { keys?: Jwk[] }).keys;
  if (!Array.isArray(keys)) throw new LtiError("keyset");
  return keys;
}

/** Our own key, for sending scores. Off until LTI_PRIVATE_KEY is set. */
function ownKey(): KeyObject | null {
  const pem = process.env.LTI_PRIVATE_KEY;
  if (!pem) return null;
  try {
    return createPrivateKey(pem.replace(/\\n/g, "\n"));
  } catch {
    console.error("[LTI] LTI_PRIVATE_KEY is not a valid private key.");
    return null;
  }
}

export const scoresEnabled = () => ownKey() !== null;

export function ownJwk(): Jwk | null {
  const key = ownKey();
  if (!key) return null;
  const { kty, n, e } = createPublicKey(key).export({ format: "jwk" });
  return { kty, n, e, alg: "RS256", use: "sig", kid: sha256(String(n)).slice(0, 32) };
}

export async function sendScore(platform: LtiPlatform, lineItem: string, sub: string, percent: number) {
  const key = ownKey();
  const jwk = ownJwk();
  if (!key || !jwk) throw new LtiError("no key");

  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: "RS256", typ: "JWT", kid: jwk.kid })}.${encode({
    iss: platform.client_id,
    sub: platform.client_id,
    aud: platform.token_url,
    iat: now,
    exp: now + 300,
    jti: randomUUID(),
  })}`;
  const assertion = `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), key).toString("base64url")}`;

  const grant = await fetch(platform.token_url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: assertion,
      scope: SCORE_SCOPE,
    }),
  });
  if (!grant.ok) throw new LtiError(`token ${grant.status}`);
  const { access_token } = (await grant.json()) as { access_token?: string };
  if (!access_token) throw new LtiError("token");

  const response = await fetch(scoresUrl(lineItem), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/vnd.ims.lis.v1.score+json" },
    body: JSON.stringify({
      userId: sub,
      scoreGiven: percent,
      scoreMaximum: 100,
      activityProgress: "Completed",
      gradingProgress: "FullyGraded",
      timestamp: new Date().toISOString(),
    }),
  });
  if (!response.ok) throw new LtiError(`score ${response.status}`);
}
