import { ageProblem } from "@/lib/age";
import { getAgeStatus } from "@/lib/age-gate";
import { ApiFailure, readBody, unwrap, withUser } from "@/lib/api-route";

export const dynamic = "force-dynamic";
const OPEN = { allowAnyAge: true };

export async function GET() {
  return withUser("AGE", async ({ user }) => ({ status: await getAgeStatus(user.id) }), { ...OPEN, allowDuringMaintenance: true });
}

// POST { age }: for accounts without one. A refused age is not stored.
export async function POST(request: Request) {
  return withUser("AGE", async ({ admin, user }) => {
    const { age } = await readBody(request);
    if ((await getAgeStatus(user.id)) !== "unknown") throw new ApiFailure("Your age is already set.", 409);
    const problem = ageProblem(Number(age));
    if (problem) throw new ApiFailure(problem, 400);
    unwrap(await admin.from("profiles").update({ age: Number(age) }).eq("id", user.id).is("age", null));
  }, OPEN);
}
