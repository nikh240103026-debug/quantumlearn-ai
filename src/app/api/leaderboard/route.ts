import { MIN_AGE } from "@/lib/age";
import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, idField, readBody, textField, unwrap, withUser } from "@/lib/api-route";

export const dynamic = "force-dynamic";

const NICKNAME = /^[A-Za-z0-9 _-]{3,20}$/;

// GET: this week's top 50, and whether I take part.
export async function GET() {
  return withUser("LEADERBOARD", async ({ admin, user, role }) => {
    const [rows, mine] = await Promise.all([
      admin.rpc("weekly_leaderboard"),
      admin.from("leaderboard_members").select("nickname, blocked").eq("user_id", user.id).maybeSingle(),
    ]);
    const isAdmin = role === "admin";
    return {
      isAdmin,
      mine: unwrap(mine),
      rows: ((unwrap(rows) ?? []) as { user_id: string; nickname: string; points: number }[]).map((row) => ({
        nickname: row.nickname,
        points: Number(row.points),
        me: row.user_id === user.id,
        ...(isAdmin && { userId: row.user_id }),
      })),
    };
  }, { allowDuringMaintenance: true });
}

// POST { nickname }: join or rename.
export async function POST(request: Request) {
  return withUser("LEADERBOARD", async ({ admin, user }) => {
    const nickname = textField((await readBody(request)).nickname, "Nickname", 20).replace(/ +/g, " ");
    if (!NICKNAME.test(nickname)) {
      throw new ApiFailure("Use 3 to 20 letters, numbers, spaces, - or _. Don't use your real name.", 400);
    }

    const [profile, member] = await Promise.all([
      admin.from("profiles").select("age").eq("id", user.id).maybeSingle(),
      admin.from("leaderboard_members").select("blocked").eq("user_id", user.id).maybeSingle(),
    ]);
    const age = unwrap(profile)?.age;
    if (age == null || age < MIN_AGE) throw new ApiFailure(`The leaderboard is for learners aged ${MIN_AGE} and over.`, 403);
    if (unwrap(member)?.blocked) throw new ApiFailure("A moderator removed you from the leaderboard.", 403);

    const { error } = await admin.from("leaderboard_members").upsert({ user_id: user.id, nickname });
    if (error?.code === "23505") throw new ApiFailure("That nickname is taken.", 409);
    if (error) throw error;
  });
}

// DELETE: leave. DELETE ?user=id (admins): remove somebody.
export async function DELETE(request: Request) {
  return withUser("LEADERBOARD", async ({ admin, supabase, user, role }) => {
    const target = new URL(request.url).searchParams.get("user");

    if (target) {
      if (role !== "admin") throw new ApiFailure("Only admins can do this.", 403);
      unwrap(await admin.from("leaderboard_members").update({ blocked: true }).eq("user_id", idField(target)));
      await writeAdminAuditLog({ supabase, action: "leaderboard.removed", resourceType: "user", resourceId: target });
      return;
    }

    // A removed learner's row stays, so rejoining can't undo it.
    unwrap(await admin.from("leaderboard_members").delete().eq("user_id", user.id).eq("blocked", false));
  });
}
