import { limitRate, unwrap, withUser } from "@/lib/api-route";
import { recordActivity } from "@/lib/account/load";

export const dynamic = "force-dynamic";

// DELETE: remove every AI tutor conversation of mine, and its messages.
export async function DELETE(request: Request) {
  return withUser(
    "ACCOUNT_AI_HISTORY",
    async (context) => {
      const { admin, user } = context;
      await limitRate(context, "ai_history_delete", 5, 3600);

      const conversations = unwrap(await admin.from("ai_conversations").select("id").eq("user_id", user.id)) ?? [];
      const ids = conversations.map((row) => row.id as string);

      // Messages first: nothing guarantees the database removes them itself.
      for (let index = 0; index < ids.length; index += 100) {
        unwrap(await admin.from("ai_messages").delete().in("conversation_id", ids.slice(index, index + 100)));
      }
      unwrap(await admin.from("ai_conversations").delete().eq("user_id", user.id));

      if (ids.length) await recordActivity(context, request, "ai_history_deleted", { conversations: ids.length });
      return { deleted: ids.length };
    },
    { allowAnyAge: true },
  );
}
