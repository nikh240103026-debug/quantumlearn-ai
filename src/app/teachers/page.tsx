import type { Metadata } from "next";
import Link from "next/link";

import { RoleRequest } from "@/components/account/RoleRequest";
import { card, PlainPage, primary, secondary } from "@/components/ui/Plain";
import { signInPath } from "@/lib/return-to";
import { createSupabaseServerClient } from "@/lib/supabase-server";

import { AccessRequest } from "./AccessRequest";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "For teachers and colleges",
  description: "Teach quantum computing with QuantumLearn AI: create a class, assign lessons, tests and auto-checked Quantum Lab tasks, and see who has finished them.",
  alternates: { canonical: "/teachers" },
};

const TOOLS = [
  ["Create a class", "Learners join with a code. You see their names and what they have finished."],
  ["Assign lessons and tests", "Pick from the lessons and assessments on the site, with a due date if you want one."],
  ["Set Quantum Lab tasks", "Build the answer in the Lab and turn it into a task. Each learner's circuit is checked automatically."],
  ["Plan live classes", "Add a Google Meet, Zoom, Teams, Webex or Jitsi link and see who joined."],
] as const;

const STEPS = [
  "Create a free account with your college email.",
  "Tap what you are and send the request. A person checks it, and you get a notification.",
  "Once approved, open Classes, create your class and share its code.",
] as const;

export default async function TeachersPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
    : { data: null };
  const teaches = profile?.role === "tutor" || profile?.role === "admin";

  return (
    <PlainPage
      title="For teachers and colleges"
      intro="Run a quantum computing class with lessons, tests and lab work your students can do in a browser. There is nothing to install."
    >
      <section className="grid gap-4 sm:grid-cols-2">
        {TOOLS.map(([title, text]) => (
          <div key={title} className={card}>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-white/70">{text}</p>
          </div>
        ))}
      </section>

      <section className={card}>
        <h2 className="text-lg font-semibold">Try it first</h2>
        <p className="mt-2 text-sm leading-6 text-white/70">The Quantum Lab works without an account. Open it, build a circuit, and see what your students would see.</p>
        <Link href="/quantum-lab" className={`${secondary} mt-4`}>Open the Quantum Lab</Link>
      </section>

      <section className={card}>
        <h2 className="text-lg font-semibold">Access for a whole college</h2>
        <p className="mt-2 text-sm leading-6 text-white/70">
          We set up your college with a join code. Members who enter it get the Masterclass, every paid course and the higher
          AI tutor limit until the agreed date. The manager you choose sees each member&apos;s progress.
        </p>
        <Link href="/organization" className={`${secondary} mt-4`}>I have a college code</Link>
        {user && <AccessRequest />}
      </section>

      <section id="request" className={`${card} scroll-mt-24`}>
        {teaches ? (
          <>
            <h2 className="text-lg font-semibold">You have teacher access</h2>
            <p className="mt-2 text-sm text-white/70">Create a class and share its code with your students.</p>
            <Link href="/classes" className={`${primary} mt-4`}>Open Classes</Link>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">Get teacher access</h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-6 text-white/70">
              {STEPS.map((step) => <li key={step}>{step}</li>)}
            </ol>
          </>
        )}
        {user ? (
          !teaches && <div className="mt-6"><RoleRequest /></div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={`/signup?next=${encodeURIComponent("/teachers")}`} className={primary}>Create a free account</Link>
            <Link href={signInPath("/teachers")} className={secondary}>Sign in</Link>
          </div>
        )}
      </section>
    </PlainPage>
  );
}
