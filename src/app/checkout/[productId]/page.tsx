import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, CalendarClock, Check, Crown, Gem, Receipt, RefreshCcw, Sparkles, type LucideIcon } from "lucide-react";

import { Checkout } from "@/components/billing/Checkout";
import { UUID } from "@/lib/api-route";
import { paymentsEnabled } from "@/lib/billing";
import { accessText, price } from "@/lib/billing-format";
import { KINDS as CATALOG } from "@/lib/premium-catalog";
import { signInPath } from "@/lib/return-to";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

type Kind = "premium" | "pro" | "plus" | "masterclass" | "course";

const KINDS: Record<Kind, { label: string; icon: LucideIcon; tone: string; fill: string; go: { href: string; label: string }; gets: string[] }> = {
  premium: {
    label: "Premium",
    icon: Crown,
    tone: "text-amber-300",
    fill: "bg-amber-400/[.08]",
    go: { href: "/masterclass", label: "Go to the Masterclass" },
    gets: CATALOG.premium.gets,
  },
  pro: {
    label: "Premium Pro",
    icon: Gem,
    tone: "text-fuchsia-200",
    fill: "bg-fuchsia-400/[.1]",
    go: { href: "/masterclass", label: "Go to the Masterclass" },
    gets: CATALOG.pro.gets,
  },
  plus: {
    label: "Plus",
    icon: Sparkles,
    tone: "text-blue-300",
    fill: "bg-blue-500/10",
    go: { href: "/ai-tutor", label: "Open the AI tutor" },
    gets: ["A higher daily limit for the AI tutor", "Everything in the free plan stays free"],
  },
  masterclass: {
    label: "Quantum Lab Masterclass",
    icon: Crown,
    tone: "text-amber-300",
    fill: "bg-amber-400/[.08]",
    go: { href: "/masterclass", label: "Go to the Masterclass" },
    gets: [
      "Every lecture video, beginner to advanced (module 01 is free)",
      "A graded quiz and a Lab exercise for every lecture",
      "Your progress saved across all 150 lectures",
      "A certificate for each level you complete",
    ],
  },
  course: {
    label: "Course",
    icon: BookOpen,
    tone: "text-violet-300",
    fill: "bg-violet-500/10",
    go: { href: "/courses", label: "Go to your courses" },
    gets: ["Every lesson of the course", "Your progress, and a certificate when you finish"],
  },
};

const day = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** The latest of these dates that is still ahead, if any. */
function lastFutureDate(values: (string | null)[]): string | undefined {
  const now = Date.now();
  return values.filter((value): value is string => Boolean(value) && Date.parse(value as string) > now).sort().at(-1);
}

export default async function CheckoutPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const { data: { user } } = await (await createSupabaseServerClient()).auth.getUser();
  if (!user) redirect(signInPath(`/checkout/${encodeURIComponent(productId)}`));
  if (!UUID.test(productId)) notFound();

  const admin = createSupabaseAdminClient();
  const { data: product, error } = await admin
    .from("products")
    .select("id, kind, course_id, title, description, amount_paise, days, active")
    .eq("id", productId)
    .maybeSingle();
  if (error) console.error("[CHECKOUT]", error);
  if (!product) notFound();

  let owned = admin.from("orders").select("access_until").eq("user_id", user.id).eq("status", "paid").eq("kind", product.kind);
  owned = product.course_id ? owned.eq("course_id", product.course_id) : owned.is("course_id", null);
  const { data: paid } = await owned;
  const forever = (paid ?? []).some((order) => !order.access_until);
  const until = lastFutureDate((paid ?? []).map((order) => order.access_until as string | null));

  const kind = KINDS[product.kind as Kind] ?? KINDS.plus;
  const Icon = kind.icon;
  const written = String(product.description ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
  const gets = written.length ? written : kind.gets;
  const onSale = product.active && paymentsEnabled();

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-24 sm:px-6 lg:pt-28">
        <Link href="/pricing" className="inline-flex items-center gap-2 rounded-full px-1 text-sm text-white/55 transition hover:text-white">
          <ArrowLeft size={15} /> Pricing
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-14">
          <section>
            <p className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${kind.fill} ${kind.tone}`}>
              <Icon size={14} /> {kind.label}
            </p>
            <h1 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">{product.title}</h1>
            <p className="mt-3 text-base text-white/60">
              {price(product.amount_paise)} · {accessText(product.days)}
            </p>

            <h2 className="mt-10 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">What you get</h2>
            <ul className="mt-4 space-y-3">
              {gets.map((line) => (
                <li key={line} className="flex gap-3 text-[15px] leading-7 text-white/80">
                  <span className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full ${kind.fill} ${kind.tone}`}>
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {line}
                </li>
              ))}
            </ul>

            {until && !forever && (
              <p className="mt-8 flex gap-3 rounded-2xl bg-blue-500/10 p-4 text-sm leading-6 text-white/75">
                <CalendarClock size={18} className="mt-0.5 shrink-0 text-blue-300" />
                You already have this until {day(until)}.{product.days ? ` Buying it again adds ${product.days} days after that.` : ""}
              </p>
            )}

            {/* Phones skip these: the order summary below says the same. */}
            <dl className="mt-10 hidden gap-3 sm:grid sm:grid-cols-3">
              {[
                [CalendarClock, "Access", accessText(product.days)],
                [RefreshCcw, "Renewal", "None. You pay once"],
                [Receipt, "Receipt", "Saved in your account"],
              ].map(([FactIcon, label, value]) => {
                const Fact = FactIcon as LucideIcon;
                return (
                  <div key={label as string} className="rounded-2xl bg-white/[.035] p-4">
                    <dt className="flex items-center gap-2 text-xs text-white/50"><Fact size={14} /> {label as string}</dt>
                    <dd className="mt-1.5 text-sm font-medium text-white/85">{value as string}</dd>
                  </div>
                );
              })}
            </dl>
          </section>

          <div className="lg:sticky lg:top-24 lg:self-start">
            {forever ? (
              <section className="rounded-3xl bg-emerald-500/10 p-7">
                <h2 className="text-xl font-semibold tracking-tight">You already own this</h2>
                <p className="mt-2 text-sm leading-6 text-white/65">It&apos;s yours to keep, so there&apos;s nothing to pay.</p>
                <Link href={kind.go.href} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500">
                  {kind.go.label} <ArrowRight size={15} />
                </Link>
              </section>
            ) : onSale ? (
              <Checkout
                product={{ id: product.id, kind: product.kind, title: product.title, amount_paise: product.amount_paise, days: product.days }}
                destination={kind.go}
              />
            ) : (
              <section className="rounded-3xl bg-white/[.045] p-7">
                <h2 className="text-xl font-semibold tracking-tight">This isn&apos;t on sale right now</h2>
                <p className="mt-2 text-sm leading-6 text-white/65">Nothing has been charged. See what&apos;s available on the pricing page.</p>
                <Link href="/pricing" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white/[.08] px-5 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/[.14]">
                  See pricing <ArrowRight size={15} />
                </Link>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
