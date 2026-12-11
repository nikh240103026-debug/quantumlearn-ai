import { ApiFailure, limitRate, readBody, unwrap, withUser } from "@/lib/api-route";
import { pushDeviceId, recordActivity } from "@/lib/account/load";

export const dynamic = "force-dynamic";

// DELETE { id }: stop sending notifications to one of my phones.
export async function DELETE(request: Request) {
  return withUser(
    "ACCOUNT_DEVICES",
    async (context) => {
      const { admin, user } = context;
      const { id } = await readBody(request);
      if (typeof id !== "string" || !/^[0-9a-f]{24}$/.test(id)) throw new ApiFailure("Not found.", 404);
      await limitRate(context, "push_device_remove", 30, 3600);

      const tokens = unwrap(await admin.from("push_tokens").select("token, platform").eq("user_id", user.id)) ?? [];
      const match = tokens.find((row) => pushDeviceId(row.token) === id);
      if (!match) throw new ApiFailure("That phone was already removed.", 404);

      unwrap(await admin.from("push_tokens").delete().eq("token", match.token).eq("user_id", user.id));
      await recordActivity(context, request, "push_device_removed", { platform: match.platform });
    },
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}
