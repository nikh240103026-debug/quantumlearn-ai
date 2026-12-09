import { NextResponse } from "next/server";

import { ApiFailure, idField, unwrap, withUser } from "@/lib/api-route";
import { requireManager, type ReportRow } from "@/lib/organizations";
import { toCsv } from "@/lib/safe-csv";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const PAGE = 1000;

// GET: the manager's report. ?format=csv downloads it.
export async function GET(request: Request, { params }: Context) {
  return withUser("ORGANIZATION", async (context) => {
    const { admin } = context;
    const id = idField((await params).id);
    await requireManager(context, id);

    const members: ReportRow[] = [];
    for (;;) {
      const page = (unwrap(
        await admin.rpc("organization_report", { p_organization_id: id }).range(members.length, members.length + PAGE - 1),
      ) ?? []) as ReportRow[];
      members.push(...page);
      if (page.length < PAGE) break;
    }

    if (new URL(request.url).searchParams.get("format") === "csv") {
      const csv = toCsv([
        ["Name", "Email", "Role", "Joined", "Last active", "Lessons completed", "Quiz %", "Assessments passed", "Certificates"],
        ...members.map((m) => [m.full_name, m.email, m.role, m.joined_at.slice(0, 10), m.last_active, m.lessons, m.quiz_percent, m.tests_passed, m.certificates]),
      ]);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="progress.csv"',
          "Cache-Control": "private, no-store",
        },
      });
    }

    const group = unwrap(
      await admin.from("organizations").select("name, join_code, seats, license_until").eq("id", id).single(),
    );
    return { ...group, members };
  }, { allowDuringMaintenance: true });
}

// DELETE: leave. DELETE ?user=id (managers): remove a student.
export async function DELETE(request: Request, { params }: Context) {
  return withUser("ORGANIZATION", async (context) => {
    const { admin, user } = context;
    const id = idField((await params).id);
    const target = new URL(request.url).searchParams.get("user");
    if (target) await requireManager(context, id);

    const query = admin.from("organization_members").delete().eq("organization_id", id);
    const removed = unwrap(
      await (target ? query.eq("user_id", idField(target)).eq("role", "student") : query.eq("user_id", user.id)).select("user_id"),
    );
    if (!removed?.length) throw new ApiFailure("Member not found.", 404);
  });
}
