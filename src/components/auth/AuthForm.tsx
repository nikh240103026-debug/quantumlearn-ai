"use client";

import { useState, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { AlertCircle, CheckCircle2, Circle, Eye, EyeOff, Info, Loader2 } from "lucide-react";

import { PASSWORD_RULES, passwordStrength } from "@/lib/auth-errors";

/* Building blocks for the sign-in pages. Borderless: fill, spacing, focus ring. */

export function AuthHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <header className="mb-8">
      <span className="mb-6 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 text-lg font-bold shadow-lg shadow-blue-900/40 lg:hidden">
        Q
      </span>
      <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.03em]">{title}</h2>
      {subtitle && <p className="mt-2 text-sm leading-6 text-white/60">{subtitle}</p>}
    </header>
  );
}

export function Field({
  id,
  label,
  error,
  hint,
  aside,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-white/85">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-2 flex items-start gap-1.5 text-[13px] leading-5 text-red-300">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-2 text-[13px] leading-5 text-white/45">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const inputClass = (invalid?: boolean) =>
  `block w-full rounded-xl px-4 py-3 text-[15px] text-white outline-none transition placeholder:text-white/35 focus:ring-2 disabled:opacity-60 [&>option]:bg-[#11151f] ${
    invalid ? "bg-red-500/[.12] focus:ring-red-400/60" : "bg-white/[.07] hover:bg-white/[.09] focus:bg-white/[.1] focus:ring-blue-500/70"
  }`;

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  id: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  hasHint?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function TextInput({ id, value, onValue, error, hasHint, className = "", ...rest }: InputProps) {
  return (
    <input
      id={id}
      name={id}
      value={value}
      onChange={(event) => onValue(event.target.value)}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : hasHint ? `${id}-hint` : undefined}
      className={`${inputClass(Boolean(error))} ${className}`}
      {...rest}
    />
  );
}

export function PasswordInput(props: InputProps) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  return (
    <>
      <div className="relative">
        <TextInput
          {...props}
          type={visible ? "text" : "password"}
          className="pr-12"
          autoCapitalize="none"
          spellCheck={false}
          onKeyUp={(event) => setCapsLock(event.getModifierState?.("CapsLock") ?? false)}
          onBlur={() => setCapsLock(false)}
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/[.08] hover:text-white"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {capsLock && <p className="mt-2 text-[13px] text-amber-300">Caps Lock is on.</p>}
    </>
  );
}

/** Strength bar plus the rule checklist, shown while choosing a password. */
export function PasswordChecklist({ password }: { password: string }) {
  const strength = passwordStrength(password);
  const colors = ["bg-white/10", "bg-red-400", "bg-amber-400", "bg-blue-400", "bg-emerald-400"];

  return (
    <div className="mt-3" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden>
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={`h-1.5 rounded-full transition-colors duration-300 ${strength.score >= step ? colors[strength.score] : "bg-white/10"}`}
            />
          ))}
        </div>
        <span className="w-14 text-right text-xs font-medium text-white/60">{strength.label}</span>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.test(password);
          return (
            <li key={rule.id} className={`flex items-center gap-1.5 text-xs transition-colors ${ok ? "text-emerald-300" : "text-white/45"}`}>
              {ok ? <CheckCircle2 size={13} aria-hidden /> : <Circle size={13} aria-hidden />}
              <span>
                {rule.label}
                <span className="sr-only">{ok ? " (done)" : " (missing)"}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Notice({
  tone,
  children,
  action,
}: {
  tone: "error" | "success" | "info";
  children: ReactNode;
  action?: ReactNode;
}) {
  const styles = {
    error: "bg-red-500/[.12] text-red-100",
    success: "bg-emerald-500/[.12] text-emerald-100",
    info: "bg-blue-500/[.12] text-blue-100",
  }[tone];
  const Icon = tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;

  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-3 rounded-xl p-4 text-sm leading-6 ${styles}`}>
      <Icon size={18} className="mt-0.5 shrink-0 opacity-80" aria-hidden />
      <div className="min-w-0 flex-1">
        {children}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

export function SubmitButton({
  loading,
  disabled,
  children,
  loadingText,
}: {
  loading: boolean;
  disabled?: boolean;
  children: ReactNode;
  loadingText: string;
}) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      aria-busy={loading}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-[15px] font-semibold text-white shadow-lg shadow-blue-950/40 transition hover:bg-blue-500 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading && <Loader2 size={18} className="animate-spin" aria-hidden />}
      {loading ? loadingText : children}
    </button>
  );
}

export function OrDivider({ label = "or continue with" }: { label?: string }) {
  return (
    <p className="my-6 text-center text-xs uppercase tracking-[0.18em] text-white/35" aria-hidden>
      {label}
    </p>
  );
}

export const textLink = "font-semibold text-blue-300 underline-offset-4 transition hover:text-blue-200 hover:underline";
