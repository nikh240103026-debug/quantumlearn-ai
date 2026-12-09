import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { maintenancePause } from "@/lib/maintenance";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Context = { params: Promise<{ id: string }> };

// POST enrolls, DELETE leaves. Leaving keeps the learner's progress.
async function handle({ params }: Context, enroll: boolean) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  const paused = await maintenancePause(user.id);
  if (paused) return paused;

  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Course not found." }, { status: 404 });

  const table = supabase.from("course_enrollments");
  const { error } = enroll
    ? await table.insert({ user_id: user.id, course_id: id })
    : await table.delete().eq("user_id", user.id).eq("course_id", id);

  // 23505: already enrolled, which is what was asked for.
  if (error && error.code !== "23505") {
    // 42501: the policy refused it (unpublished or unknown course).
    if (error.code === "42501") {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    console.error("[ENROLLMENT]", error);
    return NextResponse.json({ error: "Unable to update your enrollment." }, { status: 500 });
  }

  return NextResponse.json({ enrolled: enroll });
}

export async function POST(_request: Request, context: Context) {
  return handle(context, true);
}

export async function DELETE(_request: Request, context: Context) {
  return handle(context, false);
}
