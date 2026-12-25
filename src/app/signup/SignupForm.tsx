"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronDown, MailCheck } from "lucide-react";

import { GoogleSignIn, GOOGLE_ENABLED } from "@/components/auth/GoogleSignIn";
import {
  AuthHeading,
  Field,
  inputClass,
  Notice,
  OrDivider,
  PasswordChecklist,
  PasswordInput,
  SubmitButton,
  TextInput,
  textLink,
} from "@/components/auth/AuthForm";
import { useCooldown } from "@/components/auth/useCooldown";
import { ageProblem, MIN_AGE } from "@/lib/age";
import { DESIGNATIONS, MAX_DESIGNATION, OTHER } from "@/lib/designations";
import {
  emailProblem,
  emailSendErrorMessage,
  NETWORK_MESSAGE,
  normaliseEmail,
  passwordProblem,
  signUpErrorMessage,
} from "@/lib/auth-errors";
import { site } from "@/lib/site";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { afterSignInPath, emailLinkRedirect, takeNextFromUrl } from "@/lib/return-to";

const GENDER_OPTIONS = [
  { value: "prefer_not_to_say", label: "Prefer not to say" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "non_binary", label: "Non-binary" },
];

const EXPERIENCE_OPTIONS = [
  { value: "beginner", label: "Beginner: new to quantum computing" },
  { value: "basic", label: "Basic: I know what a qubit is" },
  { value: "intermediate", label: "Intermediate: I can read a circuit" },
  { value: "advanced", label: "Advanced: I write quantum programs" },
];

type Errors = Partial<Record<"name" | "email" | "password" | "age" | "phone" | "terms", string>>;
type Profile = { gender: string; city: string; institute: string; branch: string; phone: string; experience: string; goal: string };

export function SignupForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [age, setAge] = useState("");
  const [profile, setProfile] = useState<Profile>({
    gender: "prefer_not_to_say",
    city: "",
    institute: "",
    branch: "",
    phone: "",
    experience: "beginner",
    goal: "",
  });
  const [designation, setDesignation] = useState("Student");
  const [otherDesignation, setOtherDesignation] = useState("");
  const [agree, setAgree] = useState(false);

  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<{ text: string; existing?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const ageRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    // Remember ?next= so the confirmation link and "Sign in" come back to that page.
    takeNextFromUrl();
  }, []);

  const set = <K extends keyof Profile>(key: K) => (value: Profile[K]) => setProfile((current) => ({ ...current, [key]: value }));

  function clearError(key: keyof Errors) {
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const phone = profile.phone.trim();
    const found: Errors = {
      name: !name.trim() ? "Enter your full name." : name.trim().length > 100 ? "Use at most 100 characters." : undefined,
      email: emailProblem(email) ?? undefined,
      password: passwordProblem(password) ?? undefined,
      age: ageProblem(Number(age || NaN)) ?? undefined,
      phone: phone && !/^[+0-9()\-\s]{7,20}$/.test(phone) ? "Enter a valid phone number, or leave it empty." : undefined,
      terms: agree ? undefined : "Please confirm you are 18+ and agree to the terms.",
    };
    setErrors(found);

    // Focus the first field (in page order) that needs attention.
    const order = [
      ["name", nameRef],
      ["email", emailRef],
      ["password", passwordRef],
      ["age", ageRef],
      ["phone", phoneRef],
      ["terms", termsRef],
    ] as const;
    const first = order.find(([key]) => found[key]);
    if (first) {
      if (first[0] === "phone" && detailsRef.current) detailsRef.current.open = true;
      first[1].current?.focus();
      return;
    }

    setLoading(true);
    const cleanEmail = normaliseEmail(email);

    try {
      const { data, error } = await createSupabaseBrowserClient().auth.signUp({
        email: cleanEmail,
        password,
        options: {
          // The confirmation link comes back to the page they signed up from.
          emailRedirectTo: emailLinkRedirect(),
          data: {
            full_name: name.trim(),
            age: Number(age),
            // Text, never null: these used to be required, and the database
            // trigger that copies them into profiles may still expect a value.
            gender: profile.gender,
            city: profile.city.trim(),
            institute: profile.institute.trim(),
            branch: profile.branch.trim(),
            phone: phone || null,
            quantum_experience: profile.experience,
            learning_goal: profile.goal.trim() || null,
            // A request only: every account starts as a student until an admin approves it.
            requested_designation: designation === OTHER ? otherDesignation.trim() : designation,
            terms_accepted_at: new Date().toISOString(),
            terms_version: site.policiesUpdated,
          },
        },
      });

      if (error) {
        setLoading(false);
        const text = signUpErrorMessage(error);
        setFormError({ text, existing: text.startsWith("An account") });
        return;
      }

      // Email confirmation is off: the account is already signed in.
      if (data.session) {
        window.location.assign(afterSignInPath(takeNextFromUrl()));
        return;
      }

      // Supabase hides whether an email is taken: an existing account
      // comes back as a user with no identities, and no email is sent.
      if (data.user && data.user.identities?.length === 0) {
        setLoading(false);
        setFormError({ text: signUpErrorMessage({ code: "user_already_exists" }), existing: true });
        return;
      }

      setLoading(false);
      setSentTo(cleanEmail);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setLoading(false);
      setFormError({ text: NETWORK_MESSAGE });
    }
  }

  if (sentTo) {
    return <CheckInbox email={sentTo} onBack={() => setSentTo(null)} />;
  }

  return (
    <>
      <AuthHeading
        title="Create your account"
        subtitle={
          <>
            Already have one?{" "}
            <Link href="/login" className={textLink}>
              Sign in
            </Link>
          </>
        }
      />

      {GOOGLE_ENABLED && (
        <>
          <GoogleSignIn showTerms={false} />
          <OrDivider label="or sign up with email" />
        </>
      )}

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
        <Field id="name" label="Full name" error={errors.name} hint="Shown on your certificates.">
          <TextInput
            ref={nameRef}
            id="name"
            autoComplete="name"
            placeholder="Ada Lovelace"
            maxLength={100}
            value={name}
            onValue={(value) => {
              setName(value);
              clearError("name");
            }}
            error={errors.name}
            hasHint
            autoFocus
          />
        </Field>

        <Field id="email" label="Email address" error={errors.email}>
          <TextInput
            ref={emailRef}
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            value={email}
            onValue={(value) => {
              setEmail(value);
              clearError("email");
            }}
            error={errors.email}
          />
        </Field>

        <Field
          id="designation"
          label="I am a"
          hint={designation === "Student" ? undefined : "You start with a student account. We check your request and tell you when it's approved."}
        >
          <select id="designation" value={designation} onChange={(e) => setDesignation(e.target.value)} className={inputClass()}>
            {["Student", ...DESIGNATIONS.filter((name) => name !== "Student"), OTHER].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </Field>

        {designation === OTHER && (
          <Field id="designation-other" label="What are you?">
            <TextInput id="designation-other" maxLength={MAX_DESIGNATION} placeholder="For example: lab instructor" value={otherDesignation} onValue={setOtherDesignation} />
          </Field>
        )}

        <Field id="password" label="Password" error={errors.password}>
          <PasswordInput
            ref={passwordRef}
            id="password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            value={password}
            onValue={(value) => {
              setPassword(value);
              clearError("password");
            }}
            error={errors.password}
          />
          {password && <PasswordChecklist password={password} />}
        </Field>

        <Field id="age" label="Age" error={errors.age} hint={`QuantumLearn AI is for learners ${MIN_AGE} and older.`}>
          <TextInput
            ref={ageRef}
            id="age"
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            placeholder="Your age"
            value={age}
            onValue={(value) => {
              setAge(value);
              clearError("age");
            }}
            error={errors.age}
            hasHint
            className="sm:max-w-[160px]"
          />
        </Field>

        {/* Optional profile: collapsed so the form stays short. */}
        <details ref={detailsRef} className="group rounded-2xl bg-white/[.04] [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-sm font-medium text-white/80 transition hover:bg-white/[.04]">
            <span>
              About you <span className="font-normal text-white/45">(optional)</span>
            </span>
            <ChevronDown size={18} className="text-white/50 transition-transform duration-300 group-open:rotate-180" aria-hidden />
          </summary>

          <div className="space-y-5 px-4 pb-5 pt-2">
            <p className="text-[13px] leading-5 text-white/50">
              Helps us suggest where to start.
            </p>

            <Field id="experience" label="Quantum computing experience">
              <select id="experience" value={profile.experience} onChange={(e) => set("experience")(e.target.value)} className={inputClass()}>
                {EXPERIENCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field id="goal" label="Learning goal">
              <textarea
                id="goal"
                rows={2}
                maxLength={500}
                value={profile.goal}
                onChange={(e) => set("goal")(e.target.value)}
                placeholder="What do you want to achieve?"
                className={`${inputClass()} resize-none`}
              />
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="institute" label="Institute">
                <TextInput id="institute" autoComplete="organization" maxLength={150} placeholder="College or company" value={profile.institute} onValue={set("institute")} />
              </Field>
              <Field id="branch" label="Field of study">
                <TextInput id="branch" maxLength={150} placeholder="e.g. Physics" value={profile.branch} onValue={set("branch")} />
              </Field>
              <Field id="city" label="City">
                <TextInput id="city" autoComplete="address-level2" maxLength={100} placeholder="Your city" value={profile.city} onValue={set("city")} />
              </Field>
              <Field id="gender" label="Gender">
                <select id="gender" value={profile.gender} onChange={(e) => set("gender")(e.target.value)} className={inputClass()}>
                  {GENDER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field id="phone" label="Phone number" error={errors.phone}>
              <TextInput
                ref={phoneRef}
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                value={profile.phone}
                onValue={(value) => {
                  set("phone")(value);
                  clearError("phone");
                }}
                error={errors.phone}
              />
            </Field>
          </div>
        </details>

        <div>
          <label className={`flex cursor-pointer items-start gap-3 rounded-2xl p-4 transition ${errors.terms ? "bg-red-500/[.1]" : "bg-white/[.04] hover:bg-white/[.06]"}`}>
            <input
              ref={termsRef}
              id="terms"
              type="checkbox"
              checked={agree}
              onChange={(event) => {
                setAgree(event.target.checked);
                clearError("terms");
              }}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? "terms-error" : undefined}
              className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer rounded accent-blue-500"
            />
            <span className="text-xs leading-5 text-white/60">
              I am 18 or older. I agree to the{" "}
              <Link href="/terms" target="_blank" className="font-medium text-blue-300 hover:text-blue-200">
                Terms of Service
              </Link>{" "}
              and the{" "}
              <Link href="/guidelines" target="_blank" className="font-medium text-blue-300 hover:text-blue-200">
                Community Guidelines
              </Link>
              , and I consent to my data being used as described in the{" "}
              <Link href="/privacy" target="_blank" className="font-medium text-blue-300 hover:text-blue-200">
                Privacy Policy
              </Link>
              : to run my account, save and grade my learning, and answer me with AI (Google Gemini). I can withdraw this by deleting my
              account.
            </span>
          </label>
          {errors.terms && (
            <p id="terms-error" role="alert" className="mt-2 text-[13px] text-red-300">
              {errors.terms}
            </p>
          )}
        </div>

        {formError && (
          <Notice
            tone="error"
            action={
              formError.existing ? (
                <span className="flex flex-wrap gap-x-4 gap-y-1">
                  <Link href="/login" className="font-semibold text-white underline underline-offset-4">
                    Sign in
                  </Link>
                  <Link href="/forgot-password" className="font-semibold text-white underline underline-offset-4">
                    Reset password
                  </Link>
                </span>
              ) : null
            }
          >
            {formError.text}
          </Notice>
        )}

        <SubmitButton loading={loading} loadingText="Creating your account…">
          Create account
        </SubmitButton>
      </form>
    </>
  );
}

/* "Check your inbox" step after signing up, with a rate-limited resend. */
function CheckInbox({ email, onBack }: { email: string; onBack: () => void }) {
  // The first email was just sent.
  const [cooldown, startCooldown] = useCooldown(60);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [problem, setProblem] = useState("");

  async function resend() {
    setState("sending");
    setProblem("");
    try {
      const { error } = await createSupabaseBrowserClient().auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: emailLinkRedirect() },
      });
      if (error) {
        setState("idle");
        setProblem(emailSendErrorMessage(error));
        return;
      }
      setState("sent");
      startCooldown(60);
    } catch {
      setState("idle");
      setProblem(NETWORK_MESSAGE);
    }
  }

  return (
    <div className="text-center" role="status">
      <span className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-500/30 to-violet-500/30 text-blue-100">
        <MailCheck size={30} aria-hidden />
      </span>
      <h2 className="text-[28px] font-semibold tracking-[-0.03em]">Check your inbox</h2>
      <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-white/65">
        We sent a confirmation link to <span className="font-semibold text-white">{email}</span>. Open it on this device to activate your
        account. The link expires in 24 hours.
      </p>

      <div className="mt-8 space-y-3 rounded-2xl bg-white/[.04] p-5 text-left text-sm leading-6 text-white/60">
        <p className="font-medium text-white/85">Didn&apos;t get it?</p>
        <p>Check your spam or promotions folder, and make sure the address above is right.</p>
        <button
          type="button"
          onClick={() => void resend()}
          disabled={cooldown > 0 || state === "sending"}
          className="w-full rounded-xl bg-white/[.08] px-4 py-3 font-semibold text-white transition hover:bg-white/[.13] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state === "sending" ? "Sending…" : cooldown ? `Resend email in ${cooldown}s` : "Resend email"}
        </button>
        {state === "sent" && !problem && <p className="text-emerald-300">A new link is on its way. Only the newest link works.</p>}
        {problem && <p className="text-red-300">{problem}</p>}
      </div>

      <p className="mt-8 text-sm text-white/55">
        Wrong address?{" "}
        <button type="button" onClick={onBack} className={textLink}>
          Change email
        </button>
        <span className="mx-2 text-white/25">·</span>
        <Link href="/login" className={textLink}>
          Go to sign in
        </Link>
      </p>
    </div>
  );
}
