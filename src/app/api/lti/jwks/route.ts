import { NextResponse } from "next/server";

import { ownJwk } from "@/lib/lti";

export const dynamic = "force-dynamic";

// Our public key, which the LMS uses to check score messages.
export function GET() {
  const key = ownJwk();
  return NextResponse.json({ keys: key ? [key] : [] });
}
