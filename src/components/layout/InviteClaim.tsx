"use client";

import { useEffect } from "react";

import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

const KEY = "ql-invite-code";
const CODE = /^[A-Z0-9]{8}$/;

/** Remembers ?ref=CODE at signup and reports it after the first sign-in. */
export function InviteClaim() {
  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get("ref")?.toUpperCase() ?? "";
      if (window.location.pathname === "/signup" && CODE.test(code)) window.localStorage.setItem(KEY, code);

      const saved = window.localStorage.getItem(KEY);
      if (!saved) return;

      void createSupabaseBrowserClient()
        .auth.getSession()
        .then(({ data }) => {
          if (!data.session) return;
          return fetch("/api/invite", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: saved }),
          }).then((response) => {
            // Keep it only if the server had a problem.
            if (response.status < 500 && response.status !== 429) window.localStorage.removeItem(KEY);
          });
        })
        .catch(() => undefined);
    } catch {
      // Storage is blocked: invitations just don't work.
    }
  }, []);

  return null;
}
