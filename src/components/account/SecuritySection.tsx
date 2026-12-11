"use client";

import { useMemo, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, Link2, Loader2, LogIn, Mail, ShieldCheck, Unlink, UserRound, Database } from "lucide-react";

import { TwoFactorPanel } from "@/components/auth/TwoFactorPanel";
import { callApi } from "@/components/ui/useApi";
import { describeDevice, eventCategory, eventLabel, isUnusual, PASSWORD_RULES, passwordOk, type EventCategory } from "@/lib/account/insight";
import type { AccountSession } from "@/lib/account/types";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

import { useAccount } from "./context";
import { Badge, Card, Dialog, Field, fullDate, inputClass, linkButton, primaryButton, quietButton, Row, Switch, useToast, When } from "./ui";

const PROVIDER_NAMES: Record<string, string> = { email: "Email and password", google: "Google" };
const providerName = (provider: string) => PROVIDER_NAMES[provider] ?? (provider.startsWith("sso") ? "Single sign-on" : provider.charAt(0).toUpperCase() + provider.slice(1));

export function SecuritySection() {
  return (
    <>
      <EmailCard />
      <PasswordCard />
      <TwoFactorCard />
      <MethodsCard />
      <ActivityCard />
    </>
  );
}

function PasswordInput({ value, onChange, autoComplete, ...props }: { value: string; onChange: (value: string) => void; autoComplete: string; id?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} className={`${inputClass} pr-11`} maxLength={72} />
      <button type="button" onClick={() => setVisible((current) => !current)} aria-label={visible ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 transition hover:text-white">
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- email */

function EmailCard() {
  const { account, update } = useAccount();
  const toast = useToast();
  const { user } = account;
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(address: string) {
    setBusy(true);
    setProblem("");
    try {
      const { pendingEmail } = await callApi<{ pendingEmail: string }>("/api/account/email", "POST", { email: address, current });
      update((state) => ({ ...state, user: { ...state.user, pendingEmail } }));
      setOpen(false);
      setEmail("");
      setCurrent("");
      toast.success(`We sent a confirmation link to ${pendingEmail}.`);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Unable to change your email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="email" title="Email address" description="Used to sign in, to recover your account and for anything we need to tell you.">
      <Row>
        <div className="flex min-w-0 items-center gap-3">
          <Mail size={18} className="shrink-0 text-white/50" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{user.email}</p>
            <p className="mt-0.5 text-xs text-white/50">{user.emailConfirmed ? "Confirmed" : "Not confirmed yet. Open the link we emailed you."}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge tone={user.emailConfirmed ? "good" : "warn"}>{user.emailConfirmed ? "Verified" : "Unverified"}</Badge>
          <button type="button" className={linkButton} onClick={() => { setOpen(true); setProblem(""); }}>Change</button>
        </div>
      </Row>

      {user.pendingEmail && (
        <p className="mt-3 rounded-xl bg-amber-400/10 px-4 py-3 text-sm leading-6 text-amber-200">
          Waiting for you to open the link sent to <strong>{user.pendingEmail}</strong>. Until then you keep signing in with your current address.
        </p>
      )}

      {open && (
        <Dialog title="Change your email" onClose={() => setOpen(false)} busy={busy}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(email); }}>
            <p className="text-sm leading-6 text-white/60">We&apos;ll email a link to the new address. Nothing changes until you open it.</p>
            <Field label="New email address">
              {(props) => <input {...props} type="email" required className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} />}
            </Field>
            {user.hasPassword && (
              <Field label="Current password" hint="So we know it's really you.">
                {(props) => <PasswordInput {...props} value={current} onChange={setCurrent} autoComplete="current-password" />}
              </Field>
            )}
            {problem && <p role="alert" className="rounded-xl bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{problem}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={quietButton} disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className={primaryButton} disabled={busy || !email || (user.hasPassword && !current)}>
                {busy && <Loader2 size={15} className="animate-spin" />}
                Send link
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------- password */

function PasswordCard() {
  const { account, update } = useAccount();
  const toast = useToast();
  const { user, security } = account;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const matches = again.length > 0 && again === next;
  const ready = passwordOk(next) && matches && (!user.hasPassword || current.length > 0);
  const others = (security.sessions?.length ?? 1) - 1;

  async function submit() {
    setBusy(true);
    setProblem("");
    try {
      const result = await callApi<{ signedOut: number; sessions: AccountSession[] | null }>("/api/account/password", "POST", {
        current,
        next,
        signOutOthers: signOutOthers && security.sessions !== null,
      });
      update((state) => ({
        ...state,
        user: { ...state.user, hasPassword: true },
        security: { ...state.security, passwordChangedAt: new Date().toISOString(), sessions: result.sessions ?? state.security.sessions },
      }));
      setCurrent("");
      setNext("");
      setAgain("");
      toast.success(result.signedOut > 0 ? `Password changed. ${result.signedOut} other ${result.signedOut === 1 ? "device was" : "devices were"} signed out.` : "Password changed.");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Unable to change your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      id="password"
      title={user.hasPassword ? "Password" : "Set a password"}
      description={
        user.hasPassword
          ? security.passwordChangedAt
            ? `Last changed ${fullDate(security.passwordChangedAt)}.`
            : "Use one you don't use on any other site."
          : "You sign in through another provider. Add a password to sign in with your email as well."
      }
    >
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (ready) void submit(); }}>
        {/* Lets password managers attach the new password to the right account. */}
        <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
        {user.hasPassword && (
          <div className="max-w-sm">
            <Field label="Current password">
              {(props) => <PasswordInput {...props} value={current} onChange={setCurrent} autoComplete="current-password" />}
            </Field>
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="New password">
            {(props) => <PasswordInput {...props} value={next} onChange={setNext} autoComplete="new-password" />}
          </Field>
          <Field label="Confirm new password">
            {(props) => <PasswordInput {...props} value={again} onChange={setAgain} autoComplete="new-password" />}
          </Field>
        </div>

        {next.length > 0 && (
          <ul className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
            {[...PASSWORD_RULES.map((rule) => ({ label: rule.label, ok: rule.test(next) })), { label: "Both passwords match", ok: matches }].map((rule) => (
              <li key={rule.label} className={`flex items-center gap-2 ${rule.ok ? "text-emerald-300" : "text-white/50"}`}>
                {rule.ok ? <Check size={13} strokeWidth={3} /> : <span className="mx-[3px] h-1.5 w-1.5 rounded-full bg-current" />}
                {rule.label}
              </li>
            ))}
          </ul>
        )}

        {security.sessions !== null && others > 0 && (
          <Row>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Sign out of {others === 1 ? "the other device" : `${others} other devices`}</p>
              <p className="mt-0.5 text-xs leading-5 text-white/50">Recommended if you think someone else knows your password.</p>
            </div>
            <Switch checked={signOutOthers} onChange={setSignOutOthers} label="Sign out of other devices" />
          </Row>
        )}

        {problem && <p role="alert" className="rounded-xl bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{problem}</p>}

        <button type="submit" className={primaryButton} disabled={busy || !ready}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
          {busy ? "Saving…" : user.hasPassword ? "Change password" : "Set password"}
        </button>
      </form>
    </Card>
  );
}

/* ----------------------------------------------------------- two-factor */

function TwoFactorCard() {
  const { refresh } = useAccount();

  async function changed(on: boolean) {
    // The server checks the account's factors before it writes the entry.
    await callApi("/api/account/security", "POST", {
      event_type: "security_activity",
      metadata: { action: on ? "two_factor_enabled" : "two_factor_disabled" },
    }).catch(() => undefined);
    await refresh();
  }

  return (
    <div id="two-factor" className="scroll-mt-28 [&>section]:mt-0 [&>section]:rounded-2xl [&>section]:p-5 sm:[&>section]:p-6 [&>section>h3]:text-base [&>section>p]:text-sm [&>section>p]:leading-6">
      <TwoFactorPanel onChange={(on) => void changed(on)} />
    </div>
  );
}

/* ------------------------------------------------------ sign-in methods */

function MethodsCard() {
  const { account, refresh } = useAccount();
  const toast = useToast();
  const { methods, googleAvailable } = account.security;
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);

  const hasGoogle = methods.some((method) => method.provider === "google");

  async function linkGoogle() {
    setBusy("google");
    const { error } = await createSupabaseBrowserClient().auth.linkIdentity({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/settings#security")}` },
    });
    if (error) {
      setBusy("");
      toast.error("Google couldn't be connected right now. Please try again later.");
    }
    // Otherwise the browser is leaving for Google.
  }

  async function unlink(id: string) {
    setBusy(id);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.getUserIdentities();
      const identity = data?.identities.find((item) => (item.identity_id ?? item.id) === id);
      if (error || !identity) throw new Error("That sign-in method couldn't be found.");
      const removed = await supabase.auth.unlinkIdentity(identity);
      if (removed.error) throw new Error("That sign-in method couldn't be removed. Please try again.");
      await refresh();
      toast.success(`${providerName(identity.provider)} removed.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy("");
      setConfirming(null);
    }
  }

  const target = methods.find((method) => method.id === confirming);

  return (
    <Card id="sign-in-methods" title="Ways to sign in" description="Every method here opens your account. Keep at least one you can always use.">
      <ul className="space-y-2">
        {methods.length === 0 && (
          <li><Row><p className="text-sm font-semibold">Email and password</p><Badge tone="good">In use</Badge></Row></li>
        )}
        {methods.map((method) => (
          <li key={method.id}>
            <Row>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{providerName(method.provider)}</p>
                <p className="mt-0.5 truncate text-xs text-white/50">
                  {method.email ?? account.user.email}
                  {method.lastUsedAt && <> · last used <When value={method.lastUsedAt} /></>}
                </p>
              </div>
              {/* The email identity is the account itself; others can go while another way in remains. */}
              {method.provider !== "email" && methods.length > 1 ? (
                <button type="button" className={linkButton} disabled={Boolean(busy)} onClick={() => setConfirming(method.id)}>
                  <span className="inline-flex items-center gap-1.5"><Unlink size={14} />Remove</span>
                </button>
              ) : (
                <Badge tone="good">In use</Badge>
              )}
            </Row>
          </li>
        ))}
        {googleAvailable && !hasGoogle && (
          <li>
            <Row>
              <div>
                <p className="text-sm font-semibold">Google</p>
                <p className="mt-0.5 text-xs text-white/50">Sign in with one tap, without typing your password.</p>
              </div>
              <button type="button" className={quietButton} disabled={Boolean(busy)} onClick={() => void linkGoogle()}>
                {busy === "google" ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
                Connect
              </button>
            </Row>
          </li>
        )}
      </ul>

      {target && (
        <Dialog title={`Remove ${providerName(target.provider)}?`} onClose={() => setConfirming(null)} busy={Boolean(busy)}>
          <p className="text-sm leading-6 text-white/60">You won&apos;t be able to sign in with {providerName(target.provider)} any more. Your other sign-in methods keep working.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={quietButton} disabled={Boolean(busy)} onClick={() => setConfirming(null)}>Cancel</button>
            <button type="button" className={primaryButton} disabled={Boolean(busy)} onClick={() => void unlink(target.id)}>
              {busy === target.id && <Loader2 size={15} className="animate-spin" />}
              Remove
            </button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------- activity */

const FILTERS: Array<{ id: "all" | EventCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "sign-in", label: "Sign-ins" },
  { id: "security", label: "Security" },
  { id: "profile", label: "Profile" },
  { id: "data", label: "Data" },
];

const CATEGORY_ICON: Record<EventCategory, typeof LogIn> = { "sign-in": LogIn, security: ShieldCheck, profile: UserRound, data: Database };
const PAGE = 8;

function ActivityCard() {
  const { account, go } = useAccount();
  const events = account.security.events;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [shown, setShown] = useState(PAGE);

  const list = useMemo(() => (filter === "all" ? events : events.filter((event) => eventCategory(event) === filter)), [events, filter]);

  return (
    <Card id="activity" title="Account activity" description="Sign-ins and changes to your account. Passwords and codes are never recorded.">
      <div role="tablist" aria-label="Filter activity" className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            onClick={() => { setFilter(item.id); setShown(PAGE); }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${filter === item.id ? "bg-blue-600 text-white" : "bg-white/[.06] text-white/60 hover:text-white"}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl bg-white/[.03] px-4 py-8 text-center text-sm text-white/50">Nothing to show here yet.</p>
      ) : (
        <ul className="space-y-2">
          {list.slice(0, shown).map((event) => {
            const Icon = CATEGORY_ICON[eventCategory(event)];
            const fields = Array.isArray(event.metadata?.fields) ? (event.metadata.fields as unknown[]).filter((field) => typeof field === "string").join(", ").replaceAll("_", " ") : "";
            return (
              <li key={event.id}>
                <Row>
                  <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[.07] text-white/60">
                      <Icon size={14} />
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {eventLabel(event)}
                        {isUnusual(event) && <Badge tone="warn">New device or network</Badge>}
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-white/50">
                        {[event.user_agent && describeDevice(event.user_agent).label, event.ip_address, fields].filter(Boolean).join(" · ") || "No device details"}
                      </p>
                    </div>
                  </div>
                  <When value={event.created_at} className="text-xs text-white/45" />
                </Row>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {list.length > shown ? (
          <button type="button" className={linkButton} onClick={() => setShown((count) => count + PAGE)}>Show more</button>
        ) : (
          <span className="text-xs text-white/40">{events.length >= 50 ? "Showing your 50 most recent entries." : ""}</span>
        )}
        <p className="text-xs text-white/45">
          Something here you don&apos;t recognise?{" "}
          <button type="button" className="font-semibold text-blue-300 hover:text-blue-200" onClick={() => go("devices")}>Review your devices</button>
        </p>
      </div>
    </Card>
  );
}
