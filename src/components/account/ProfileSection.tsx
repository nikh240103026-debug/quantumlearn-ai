"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Trash2, Upload, X } from "lucide-react";

import { callApi } from "@/components/ui/useApi";
import type { AccountProfile } from "@/lib/account/types";
import { MIN_AGE } from "@/lib/age";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

import { RoleRequest } from "./RoleRequest";
import { initialsOf, useAccount } from "./context";
import { Card, Field, inputClass, primaryButton, quietButton, useToast } from "./ui";

const USERNAME = /^[a-z0-9_]{3,24}$/;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_BYTES = 2 * 1024 * 1024;

type Availability = { state: "idle" | "checking" | "free" | "taken" | "invalid"; note?: string };

export function ProfileSection() {
  const { account, update, go } = useAccount();
  const toast = useToast();
  const saved = account.profile;

  const [form, setForm] = useState<AccountProfile>(saved);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<keyof AccountProfile, string>>>({});
  const [availability, setAvailability] = useState<Availability>({ state: "idle" });

  const set = (key: keyof AccountProfile) => (value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setProblems((current) => ({ ...current, [key]: undefined }));
  };

  const dirty = useMemo(
    () => (Object.keys(form) as Array<keyof AccountProfile>).some((key) => key !== "avatar_url" && form[key] !== saved[key]),
    [form, saved],
  );

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Check a new username while it is being typed.
  const username = form.username.trim().toLowerCase();
  useEffect(() => {
    if (!username || username === saved.username.toLowerCase()) return;
    if (!USERNAME.test(username)) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setAvailability({ state: "checking" });
      callApi<{ available: boolean; reason?: string }>(`/api/account/username?u=${encodeURIComponent(username)}`)
        .then((result) => active && setAvailability(result.available ? { state: "free" } : { state: "taken", note: result.reason }))
        .catch(() => active && setAvailability({ state: "idle" }));
    }, 400);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [username, saved.username]);

  const usernameChanged = Boolean(username) && username !== saved.username.toLowerCase();
  const usernameNote: Availability = !usernameChanged
    ? { state: "idle" }
    : !USERNAME.test(username)
      ? { state: "invalid", note: "Use 3 to 24 letters, numbers or underscores." }
      : availability;

  function validate(): boolean {
    const found: typeof problems = {};
    if (!form.full_name.trim()) found.full_name = "Enter your name.";
    if (form.full_name.length > 80) found.full_name = "Use 80 characters or fewer.";
    if (username && !USERNAME.test(username)) found.username = "Use 3 to 24 letters, numbers or underscores.";
    if (usernameNote.state === "taken") found.username = usernameNote.note ?? "That username is taken.";
    if (form.age && (!Number.isInteger(Number(form.age)) || Number(form.age) < MIN_AGE || Number(form.age) > 120)) {
      found.age = `Enter an age from ${MIN_AGE} to 120.`;
    }
    if (form.phone && !/^[+()\d\s-]{6,20}$/.test(form.phone.trim())) found.phone = "Enter a phone number, digits only.";
    setProblems(found);
    return Object.keys(found).length === 0;
  }

  async function save() {
    if (!validate()) return;
    setSaving(true);
    try {
      // Send only what changed, so an untouched field can never be overwritten.
      const changes: Record<string, string> = {};
      for (const key of Object.keys(form) as Array<keyof AccountProfile>) {
        if (key === "avatar_url" || key === "role" || form[key] === saved[key]) continue;
        changes[key] = key === "username" ? username : form[key];
      }
      await callApi("/api/account/profile", "PATCH", changes);
      const next = { ...form, username };
      setForm(next);
      update((current) => ({ ...current, profile: { ...next, avatar_url: current.profile.avatar_url } }));
      setAvailability({ state: "idle" });
      toast.success("Profile saved.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save your profile.";
      if (/username/i.test(message)) setProblems((current) => ({ ...current, username: message }));
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function setPhoto(url: string | null) {
    await callApi("/api/account/profile", "PATCH", { avatar_url: url });
    setForm((current) => ({ ...current, avatar_url: url ?? "" }));
    update((current) => ({ ...current, profile: { ...current.profile, avatar_url: url ?? "" } }));
  }

  async function upload(file: File) {
    if (!PHOTO_TYPES.includes(file.type)) return toast.error("Choose a JPG, PNG or WEBP image.");
    if (file.size > PHOTO_BYTES) return toast.error("Photos must be 2 MB or smaller.");

    setUploading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${account.user.id}/avatar-${Date.now()}.${extension}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw new Error("The photo couldn't be uploaded. Please try again.");
      await setPhoto(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
      toast.success("Photo updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The photo couldn't be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto() {
    setUploading(true);
    try {
      await setPhoto(null);
      toast.success("Photo removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The photo couldn't be removed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <Card title="Photo" description="Shown next to your name on community posts and class lists.">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-600 text-2xl font-semibold text-white">
            {form.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.avatar_url} alt="Your photo" className="h-full w-full object-cover" />
            ) : (
              initialsOf(form.full_name, account.user.email)
            )}
          </span>
          <div>
            <div className="flex flex-wrap gap-2">
              <label className={`${primaryButton} cursor-pointer ${uploading ? "pointer-events-none opacity-45" : ""}`}>
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                {uploading ? "Working…" : form.avatar_url ? "Change photo" : "Upload a photo"}
                <input
                  type="file"
                  accept={PHOTO_TYPES.join(",")}
                  className="sr-only"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void upload(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              {form.avatar_url && (
                <button type="button" className={quietButton} disabled={uploading} onClick={() => void removePhoto()}>
                  <Trash2 size={15} />
                  Remove
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-white/45">JPG, PNG or WEBP, up to 2 MB. Saved straight away.</p>
          </div>
        </div>
      </Card>

      <Card title="About you" description="Your name and username appear wherever you post. Everything else follows your privacy settings.">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Full name" error={problems.full_name}>
            {(props) => <input {...props} className={inputClass} value={form.full_name} onChange={(event) => set("full_name")(event.target.value)} autoComplete="name" maxLength={80} />}
          </Field>
          <Field
            label="Username"
            error={problems.username ?? (usernameNote.state === "taken" || usernameNote.state === "invalid" ? usernameNote.note : undefined)}
            hint={
              usernameNote.state === "checking" ? (
                "Checking…"
              ) : usernameNote.state === "free" ? (
                <span className="inline-flex items-center gap-1 text-emerald-300"><Check size={12} strokeWidth={3} />Available</span>
              ) : (
                "Letters, numbers and underscores."
              )
            }
          >
            {(props) => (
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-white/40">@</span>
                <input {...props} className={`${inputClass} pl-8`} value={form.username} onChange={(event) => set("username")(event.target.value.replace(/\s/g, ""))} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={24} placeholder="quantum_learner" />
              </div>
            )}
          </Field>
          <Field label="Email" hint={<>Change it in <button type="button" className="font-semibold text-blue-300 hover:text-blue-200" onClick={() => go("security", "email")}>Sign-in &amp; security</button>.</>}>
            {(props) => <input {...props} className={`${inputClass} opacity-60`} value={account.user.email} readOnly />}
          </Field>
          <Field label="Phone" hint="Optional. Never shown to other learners." error={problems.phone}>
            {(props) => <input {...props} className={inputClass} type="tel" value={form.phone} onChange={(event) => set("phone")(event.target.value)} autoComplete="tel" maxLength={20} />}
          </Field>
          <Field label="Age" error={problems.age}>
            {(props) => <input {...props} className={inputClass} type="number" inputMode="numeric" min={MIN_AGE} max={120} value={form.age} onChange={(event) => set("age")(event.target.value)} />}
          </Field>
          <Field label="Gender">
            {(props) => (
              <select {...props} className={inputClass} value={form.gender} onChange={(event) => set("gender")(event.target.value)}>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="non_binary">Non-binary</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            )}
          </Field>
          <Field label="City">
            {(props) => <input {...props} className={inputClass} value={form.city} onChange={(event) => set("city")(event.target.value)} autoComplete="address-level2" maxLength={80} />}
          </Field>
        </div>
      </Card>

      <Card title="Learning and study" description="Helps us suggest where to start, and tells teachers who you are.">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Institution">
            {(props) => <input {...props} className={inputClass} value={form.institute} onChange={(event) => set("institute")(event.target.value)} autoComplete="organization" maxLength={120} />}
          </Field>
          <Field label="Field of study">
            {(props) => <input {...props} className={inputClass} value={form.branch} onChange={(event) => set("branch")(event.target.value)} maxLength={120} />}
          </Field>
          <Field label="Level">
            {(props) => (
              <select {...props} className={inputClass} value={form.learning_level} onChange={(event) => set("learning_level")(event.target.value)}>
                <option value="beginner">Beginner</option>
                <option value="basic">Basic</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            )}
          </Field>
          <Field label="Learning goal">
            {(props) => <input {...props} className={inputClass} value={form.learning_goal} onChange={(event) => set("learning_goal")(event.target.value)} maxLength={160} placeholder="For example: build a VQE from scratch" />}
          </Field>
          <div className="md:col-span-2">
            <Field label="Bio" hint={`${form.bio.length}/500`}>
              {(props) => <textarea {...props} className={`${inputClass} resize-y leading-6`} rows={4} maxLength={500} value={form.bio} onChange={(event) => set("bio")(event.target.value)} placeholder="A line or two about you and what you want to learn." />}
            </Field>
          </div>
        </div>
      </Card>

      <Card title="Your role" description="New accounts are student accounts. Teaching or research? Tap what you are and ask; a person approves it.">
        <RoleRequest />
      </Card>

      {/* Save bar */}
      <div className={`sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5 transition-colors ${dirty ? "bg-[#1a2030] shadow-[0_18px_50px_-12px_rgba(0,0,0,0.7)]" : "bg-white/[.04]"}`}>
        <p className="text-sm text-white/60" role="status">{dirty ? "You have unsaved changes." : "Everything is saved."}</p>
        <div className="flex gap-2">
          <button type="button" className={quietButton} disabled={!dirty || saving} onClick={() => { setForm(saved); setProblems({}); setAvailability({ state: "idle" }); }}>
            <X size={15} />
            Discard
          </button>
          <button type="button" className={primaryButton} disabled={!dirty || saving || usernameNote.state === "checking"} onClick={() => void save()}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </>
  );
}
