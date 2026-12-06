import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { sendReminders } from "@/lib/reminders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const digest = (value: string) => createHash("sha256").update(value).digest();

// Vercel calls this daily (vercel.json) with CRON_SECRET. Off until it is set.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";

  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  try {
    return NextResponse.json(await sendReminders());
  } catch (error) {
    console.error("[REMINDERS]", error);
    return NextResponse.json({ error: "Reminders failed." }, { status: 500 });
  }
}
