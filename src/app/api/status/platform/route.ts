import { NextResponse } from "next/server";

import { getPlatformSettings, MAINTENANCE_MESSAGE } from "@/lib/platform-settings";

/*
 * GET /api/status/platform — public, no sign-in.
 *
 * The site-wide maintenance banner and the sign-up page read this. Only the
 * two switches visitors need are exposed. Cached for 15 seconds, the same
 * as the server-side settings cache.
 */
export const revalidate = 15;

export async function GET() {
  const settings = await getPlatformSettings();

  return NextResponse.json({
    maintenance: settings.maintenanceMode,
    message: settings.maintenanceMode ? MAINTENANCE_MESSAGE : null,
    registrationsOpen: settings.allowRegistrations,
  });
}
