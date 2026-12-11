import { ApiFailure, limitRate, unwrap, withUser } from "@/lib/api-route";

export const dynamic = "force-dynamic";

const USERNAME = /^[a-z0-9_]{3,24}$/;

// GET ?u=name: can I have this username?
export async function GET(request: Request) {
  return withUser(
    "ACCOUNT_USERNAME",
    async (context) => {
      const { admin, user } = context;
      const username = (new URL(request.url).searchParams.get("u") ?? "").trim().toLowerCase();
      if (!USERNAME.test(username)) {
        return { available: false, reason: "Use 3 to 24 letters, numbers or underscores." };
      }
      // Enough for typing, too slow for listing who is registered.
      await limitRate(context, "username_check", 60, 600);

      const taken = unwrap(await admin.from("profiles").select("id").eq("username", username).neq("id", user.id).limit(1));
      if (taken === null) throw new ApiFailure("Unable to check that username right now.", 503);
      return taken.length ? { available: false, reason: "That username is taken." } : { available: true };
    },
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}
