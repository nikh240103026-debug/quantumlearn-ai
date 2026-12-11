import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { ageProblem } from "@/lib/age";
import { toSafeHttpUrl } from "@/lib/url-safety";
import { maintenancePause } from "@/lib/maintenance";
import { GROUP_BY_COLUMN, mergeSettings, settingsProblem } from "@/lib/account/settings";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;
const ALLOWED_LEVELS = new Set(["beginner", "basic", "intermediate", "advanced"]);
const MAX_LENGTH: Record<string, number> = { full_name: 80, city: 80, institute: 120, branch: 120, phone: 20, learning_goal: 160, bio: 500, avatar_url: 500 };
const FIELD_NAMES: Record<string, string> = { full_name: "Your name", city: "City", institute: "Institution", branch: "Field of study", phone: "Phone", learning_goal: "Learning goal", bio: "Bio", avatar_url: "Photo" };
const ALLOWED_GENDERS = new Set(["male", "female", "non_binary", "prefer_not_to_say"]);

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const [profileResult, settingsResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("account_settings").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  if (profileResult.error) {
    console.error("[ACCOUNT PROFILE GET]", profileResult.error);
    return NextResponse.json({ error: "Unable to load your profile." }, { status: 500 });
  }

  return NextResponse.json({
    profile: profileResult.data,
    settings: settingsResult.data,
    email: user.email ?? null,
  });
}

export async function PATCH(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const paused = await maintenancePause(user.id);
  if (paused) return paused;

  const { data: allowed } = await supabase.rpc("consume_account_rate_limit", {
    p_user_id: user.id,
    p_action: "profile_write",
    p_limit: 30,
    p_window_seconds: 60,
  });
  if (allowed === false) return NextResponse.json({ error: "Too many account changes. Please wait a minute and try again." }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  const stringFields = ["full_name", "city", "institute", "branch", "phone", "learning_goal", "bio", "avatar_url", "learning_level"];

  for (const field of stringFields) {
    if (field in body) {
      const value = body[field];
      if (value !== null && typeof value !== "string") {
        return NextResponse.json({ error: `Invalid ${field}.` }, { status: 400 });
      }
      updates[field] = typeof value === "string" ? value.trim() || null : value;
    }
  }

  for (const [field, max] of Object.entries(MAX_LENGTH)) {
    const value = updates[field];
    if (typeof value === "string" && value.length > max) {
      return NextResponse.json({ error: `${FIELD_NAMES[field]} can be up to ${max} characters.` }, { status: 400 });
    }
  }

  if ("full_name" in updates && !updates.full_name) {
    return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  }

  if (typeof updates.learning_level === "string" && !ALLOWED_LEVELS.has(updates.learning_level)) {
    return NextResponse.json({ error: "Choose a level from the list." }, { status: 400 });
  }

  if (typeof updates.phone === "string" && !/^[+()\d\s-]{6,20}$/.test(updates.phone)) {
    return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  }

  // The photo is shown to other people, so it must be a file this person
  // uploaded to our own storage: never a link to somewhere else.
  if (typeof updates.avatar_url === "string") {
    const safeAvatar = toSafeHttpUrl(updates.avatar_url);
    const ownFolder = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${user.id}/`;
    if (!safeAvatar || !safeAvatar.startsWith(ownFolder)) {
      return NextResponse.json({ error: "Upload your photo from this page." }, { status: 400 });
    }
    updates.avatar_url = safeAvatar;
  }

  if ("username" in body) {
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    if (username && !USERNAME_RE.test(username)) {
      return NextResponse.json({ error: "Username must be 3–24 characters using letters, numbers, or underscores." }, { status: 400 });
    }
    updates.username = username || null;
  }


  if ("gender" in body) {
    if (typeof body.gender !== "string" || !ALLOWED_GENDERS.has(body.gender)) {
      return NextResponse.json({ error: "Invalid gender." }, { status: 400 });
    }
    updates.gender = body.gender;
  }

  if ("quantum_experience" in body) {
    if (typeof body.quantum_experience !== "string" || !ALLOWED_LEVELS.has(body.quantum_experience)) {
      return NextResponse.json({ error: "Invalid learning level." }, { status: 400 });
    }
    updates.quantum_experience = body.quantum_experience;
  }

  // An empty age field changes nothing.
  if ("age" in body && body.age !== "" && body.age !== null) {
    const age = Number(body.age);
    const problem = ageProblem(age);
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 400 });
    }
    updates.age = age;
  }

  // Profile fields and settings may arrive in the same request; save
  // both (an early return here used to drop the settings silently).
  const result: Record<string, unknown> = {};

  if (Object.keys(updates).length > 0) {
    updates.last_profile_update_at = new Date().toISOString();
    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", user.id)
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "That username is already in use." }, { status: 409 });
      }
      console.error("[ACCOUNT PROFILE PATCH]", error);
      return NextResponse.json({ error: "Unable to save your profile." }, { status: 500 });
    }

    await supabase.from("security_events").insert({
      user_id: user.id,
      event_type: "profile_updated",
      metadata: { fields: Object.keys(updates).filter((field) => field !== "last_profile_update_at") },
    });

    result.profile = data;
  }

  const settingsColumns = Object.keys(GROUP_BY_COLUMN).filter((key) => key in body);
  const settingsPayload: Record<string, unknown> = {};

  if (settingsColumns.length > 0) {
    for (const column of settingsColumns) {
      const problem = settingsProblem(GROUP_BY_COLUMN[column], body[column]);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }

    // Lay the valid parts over what is stored: unknown keys from the client
    // are dropped, and values this request didn't mention are kept.
    const { data: stored, error: storedError } = await supabase
      .from("account_settings")
      .select(settingsColumns.join(", "))
      .eq("user_id", user.id)
      .maybeSingle();

    if (storedError) {
      console.error("[ACCOUNT SETTINGS READ]", storedError);
      return NextResponse.json({ error: "Unable to save your settings." }, { status: 500 });
    }

    for (const column of settingsColumns) {
      settingsPayload[column] = mergeSettings(
        GROUP_BY_COLUMN[column],
        (stored as Record<string, unknown> | null)?.[column],
        body[column],
      );
    }


    const { data, error } = await supabase
      .from("account_settings")
      .upsert({ user_id: user.id, ...settingsPayload, updated_at: new Date().toISOString() })
      .select("*")
      .single();

    if (error) {
      console.error("[ACCOUNT SETTINGS PATCH]", error);
      return NextResponse.json({ error: "Unable to save your settings." }, { status: 500 });
    }

    result.settings = data;
  }

  if (Object.keys(result).length > 0) {
    return NextResponse.json(result);
  }

  return NextResponse.json({ ok: true });
}
