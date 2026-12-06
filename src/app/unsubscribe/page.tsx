import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PlainPage, primary, Problem } from "@/components/ui/Plain";
import { turnOffReminders, validUnsubscribe } from "@/lib/reminders";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Stop reminders", robots: { index: false }, referrer: "no-referrer" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function UnsubscribePage({ searchParams }: Props) {
  const query = await searchParams;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const [user, sign] = [text(query.u), text(query.s)];

  if (query.done) {
    return <PlainPage title="Reminders are off" intro="You can turn them on again in Settings → Notifications."><span /></PlainPage>;
  }
  if (!user || !validUnsubscribe(user, sign)) {
    return <PlainPage title="Stop reminders"><Problem>This link isn&apos;t valid. You can turn reminders off in Settings → Notifications.</Problem></PlainPage>;
  }

  // A button, because mail scanners open links by themselves.
  async function stop() {
    "use server";
    if (validUnsubscribe(user, sign)) await turnOffReminders(user);
    redirect("/unsubscribe?done=1");
  }

  return (
    <PlainPage title="Stop study reminders?" intro="You won't get any more reminder emails or phone reminders.">
      <form action={stop}><button className={primary}>Stop reminders</button></form>
    </PlainPage>
  );
}
