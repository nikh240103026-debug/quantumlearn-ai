import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { afterSignInPath, safeReturnPath } from "@/lib/return-to";
import { site } from "@/lib/site";

// The address the site had before its own domain.
const OLD_HOST = "quantumlearnai.vercel.app";

/*
 * Runs before every page request (not API routes or static files).
 *
 * 1. Keeps the Supabase session fresh. Access tokens last about an hour.
 *    Server Components can't write cookies, so without this a page that
 *    refreshed an expired token couldn't save the new one, the browser
 *    kept the used-up refresh token, and people were signed out at random.
 *    Here the refreshed session is written to the request (for the page
 *    about to render) and to the response (for the browser).
 * 2. Makes two-factor sign-in actually required: a session that only used
 *    the password, on an account with an authenticator app, is sent to
 *    /two-factor. (API routes check this themselves in lib/api-route.ts.)
 * 3. Sends signed-in visitors away from /login and /signup.
 *
 * Signed-out visitors without a Supabase cookie skip all of this, so public
 * pages pay nothing.
 */

// Pages a half-signed-in user (password done, code not yet) may still open.
const BEFORE_SECOND_FACTOR =
  /^\/(two-factor|login|signup|forgot-password|reset-password|auth|privacy|terms|guidelines|contact|help|status|accessibility)(\/|$)/;
const GUEST_ONLY = /^\/(login|signup)\/?$/;

function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some(({ name }) => name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(name));
}

export async function proxy(request: NextRequest) {
  // The site moved to its own domain. Search engines and signed-out visitors on
  // the old address go there for good, so its search ranking moves too. Sign-in
  // links (/auth) and signed-in visitors stay, so nobody is signed out, and the
  // apps' /api calls never come through here.
  const home = new URL(site.url);
  if (
    request.nextUrl.hostname === OLD_HOST &&
    home.hostname !== OLD_HOST &&
    (request.method === "GET" || request.method === "HEAD") &&
    !request.nextUrl.pathname.startsWith("/auth") &&
    !request.headers.get("authorization") &&
    !hasSessionCookie(request)
  ) {
    return NextResponse.redirect(new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, home), 308);
  }

  // The mobile app sends a bearer token, not cookies: nothing to refresh.
  if (request.headers.get("authorization") || !hasSessionCookie(request)) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          // Never cache a response that carries a fresh session.
          Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Refreshes the session if needed and verifies the token. Don't put code
  // between creating the client and this call.
  let claims: Record<string, unknown> | null = null;
  try {
    const { data } = await supabase.auth.getClaims();
    claims = (data?.claims as Record<string, unknown> | undefined) ?? null;
  } catch {
    // Supabase unreachable: let the page decide (it checks the user itself).
    return response;
  }

  if (!claims) return response;

  const { pathname, search } = request.nextUrl;

  // Two-factor: password done, code still needed?
  let needsCode = false;
  if (claims.aal !== "aal2") {
    const { data } = await supabase.auth.getSession();
    const cachedFactor = data.session?.user.factors?.some((factor) => factor.status === "verified");
    if (cachedFactor) {
      // Confirm with Supabase (the cookie copy may be stale, e.g. just after
      // a recovery code removed the factor). Only half-signed-in users pay this.
      const { data: fresh } = await supabase.auth.getUser();
      needsCode = Boolean(fresh.user?.factors?.some((factor) => factor.status === "verified"));
    }
  }

  const redirectTo = (target: string) => {
    const url = new URL(target, request.url);
    const redirect = NextResponse.redirect(url);
    // Carry any refreshed session cookies across the redirect.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  };

  if (needsCode && !BEFORE_SECOND_FACTOR.test(pathname)) {
    const back = safeReturnPath(pathname + search);
    return redirectTo(back && back !== "/" ? `/two-factor?next=${encodeURIComponent(back)}` : "/two-factor");
  }

  if (GUEST_ONLY.test(pathname)) {
    // Ask Supabase first: a token can still verify locally after its session
    // was revoked, and sending that visitor on would bounce them straight
    // back here (the next page signs them out again).
    const { data: verified } = await supabase.auth.getUser();
    if (!verified.user) return response;

    const next = request.nextUrl.searchParams.get("next");
    if (needsCode) {
      const back = safeReturnPath(next);
      return redirectTo(back ? `/two-factor?next=${encodeURIComponent(back)}` : "/two-factor");
    }
    return redirectTo(afterSignInPath(next));
  }

  return response;
}

export const config = {
  matcher: [
    // Pages only: skip API routes (they refresh and check for themselves),
    // Next.js internals, and static files.
    "/((?!api/|_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|.well-known/|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt|xml|json|js|css|woff2?|mp4|webm|pdf)$).*)",
  ],
};
