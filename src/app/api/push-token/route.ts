import { ApiFailure, readBody, unwrap, withUser } from "@/lib/api-route";
import { EXPO_TOKEN } from "@/lib/push";

export const dynamic = "force-dynamic";

async function readToken(request: Request) {
  const body = await readBody(request);
  if (typeof body.token !== "string" || !EXPO_TOKEN.test(body.token)) throw new ApiFailure("Invalid token.", 400);
  return { token: body.token, platform: body.platform };
}

// POST { token, platform }: this phone belongs to the signed-in user.
export async function POST(request: Request) {
  return withUser("PUSH_TOKEN", async ({ admin, user }) => {
    const { token, platform } = await readToken(request);
    if (platform !== "android" && platform !== "ios") throw new ApiFailure("Invalid platform.", 400);
    unwrap(
      await admin
        .from("push_tokens")
        .upsert({ token, platform, user_id: user.id, updated_at: new Date().toISOString() }),
    );
  });
}

// DELETE { token }: on sign-out.
export async function DELETE(request: Request) {
  return withUser(
    "PUSH_TOKEN",
    async ({ admin, user }) => {
      const { token } = await readToken(request);
      unwrap(await admin.from("push_tokens").delete().eq("token", token).eq("user_id", user.id));
    },
    { allowAnyAge: true },
  );
}
