import { describe, expect, it } from "vitest";

import { afterSignInPath, safeReturnPath, signInPath } from "@/lib/return-to";

describe("return to the page after sign-in", () => {
  it("keeps same-site paths, with query and hash", () => {
    expect(safeReturnPath("/coding")).toBe("/coding");
    expect(safeReturnPath("/learn/qubits?tab=quiz#q2")).toBe("/learn/qubits?tab=quiz#q2");
    expect(safeReturnPath("/")).toBe("/");
  });

  it("refuses anything that could leave the site", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\evil.example",
      "\\evil.example",
      "javascript:alert(1)",
      "coding",
      "/%0d%0aSet-Cookie:x",
      "/\nfoo",
      "",
      null,
      undefined,
      ["/coding"],
      "/" + "a".repeat(1200),
    ]) {
      const result = safeReturnPath(bad);
      if (result !== null) expect(result.startsWith("/") && !result.startsWith("//")).toBe(true);
      if (typeof bad !== "string" || !bad.startsWith("/") || bad.startsWith("//") || bad.includes("\\") || bad.includes("\n") || bad.length > 1000)
        expect(result).toBeNull();
    }
  });

  it("never returns to a sign-in page", () => {
    for (const page of ["/login", "/login?next=/x", "/signup", "/two-factor", "/auth/callback", "/auth/continue?next=/a", "/age-check", "/welcome", "/reset-password", "/sso"]) {
      expect(safeReturnPath(page)).toBeNull();
    }
    expect(safeReturnPath("/loginhelp")).toBe("/loginhelp");
  });

  it("goes through /auth/continue, or the dashboard when there's no page", () => {
    expect(afterSignInPath("/coding/challenges")).toBe("/auth/continue?next=%2Fcoding%2Fchallenges");
    expect(afterSignInPath("/")).toBe("/dashboard");
    expect(afterSignInPath("/dashboard")).toBe("/dashboard");
    expect(afterSignInPath(null)).toBe("/dashboard");
    expect(afterSignInPath("https://evil.example")).toBe("/dashboard");
  });

  it("builds login links", () => {
    expect(signInPath("/notes")).toBe("/login?next=%2Fnotes");
    expect(signInPath("/")).toBe("/login");
    expect(signInPath("/login")).toBe("/login");
  });
});
