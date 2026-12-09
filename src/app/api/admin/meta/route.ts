import { ROLE_HELP, USER_ROLES } from "@/components/admin/users/types";
import { ADMIN_ALERT_KINDS } from "@/lib/admin-alerts";
import { loadAttention } from "@/lib/admin-attention";
import { EMAIL_CAP, MAX_DIRECT_RECIPIENTS } from "@/lib/admin-messaging";
import { ADMIN_RESOURCES } from "@/lib/admin-resources";
import { withAdmin } from "@/lib/api-route";
import { emailEnabled } from "@/lib/email";
import { getPlatformSettings } from "@/lib/platform-settings";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

/*
 * GET /api/admin/meta
 * What the admin app needs on start: who is signed in, the "needs
 * attention" counters, which server features are configured, and the
 * admin resource registry (so list/edit screens follow the server's
 * rules without a new app release).
 */
export async function GET() {
  return withAdmin("ADMIN_META", async ({ admin }) => {
    const [attention, settings] = await Promise.all([loadAttention().catch(() => ({})), getPlatformSettings()]);
    return {
      me: {
        id: admin.id,
        name: admin.full_name || admin.username || admin.email || "Administrator",
        email: admin.email,
        avatarUrl: admin.avatar_url,
      },
      attention,
      maintenance: settings.maintenanceMode,
      capabilities: {
        email: emailEnabled(),
        payments: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
        lti: Boolean(process.env.LTI_PRIVATE_KEY),
        reminders: Boolean(process.env.CRON_SECRET),
        googleSignIn: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
        sso: process.env.NEXT_PUBLIC_SSO_ENABLED === "true",
      },
      limits: { directRecipients: MAX_DIRECT_RECIPIENTS, emailCap: EMAIL_CAP },
      roles: USER_ROLES.map((role) => ({ role, help: ROLE_HELP[role] })),
      alertKinds: ADMIN_ALERT_KINDS,
      resources: ADMIN_RESOURCES,
      siteUrl: site.url,
      serverTime: new Date().toISOString(),
    };
  });
}
