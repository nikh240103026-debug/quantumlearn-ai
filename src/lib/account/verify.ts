import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";

import { ApiFailure, limitRate, type ApiContext } from "@/lib/api-route";

/** False for accounts that only sign in through Google or single sign-on. */
export function hasPassword(user: User): boolean {
  // A Google account that later set a password has no email identity, so the
  // password route marks it (app_metadata can only be written by the server).
  if (user.app_metadata?.has_password === true) return true;
  // Accounts whose identities aren't listed are treated as password accounts.
  return !user.identities?.length || user.identities.some((identity) => identity.provider === "email");
}

/**
 * Confirms the person knows the account's password before a sensitive
 * change, so an unattended browser or a borrowed session isn't enough.
 *
 * Signs in with a throwaway client: the browser's own session (and its
 * two-factor level) is left untouched.
 */
export async function confirmPassword(context: ApiContext, password: unknown): Promise<void> {
  const { user } = context;
  if (!hasPassword(user)) return;

  if (typeof password !== "string" || !password) throw new ApiFailure("Enter your current password.", 400);
  if (!user.email) throw new ApiFailure("We couldn't verify your account. Please sign in again.", 409);

  // Slows down guessing from a stolen session.
  await limitRate(context, "password_confirm", 10, 900);

  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword({ email: user.email, password });
  if (error) throw new ApiFailure("Your current password isn't right.", 403);

  // The check signed in; end that sign-in so it doesn't linger in "Your devices".
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
}
