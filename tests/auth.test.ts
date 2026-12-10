import { describe, expect, it } from "vitest";

import {
  emailProblem,
  passwordProblem,
  passwordStrength,
  passwordUpdateErrorMessage,
  signInErrorMessage,
  signUpErrorMessage,
  emailSendErrorMessage,
} from "@/lib/auth-errors";

describe("auth form rules", () => {
  it("checks email addresses", () => {
    expect(emailProblem("")).toBe("Enter your email address.");
    expect(emailProblem("nope")).toBe("Enter a valid email address.");
    expect(emailProblem("  Ada@Example.com ")).toBeNull();
  });

  it("checks passwords against every rule", () => {
    expect(passwordProblem("")).toBe("Create a password.");
    expect(passwordProblem("Short1")).toMatch(/8 characters/);
    expect(passwordProblem("alllowercase1")).toMatch(/uppercase/);
    expect(passwordProblem("ALLUPPERCASE1")).toMatch(/lowercase/);
    expect(passwordProblem("NoNumbersHere")).toMatch(/number/);
    expect(passwordProblem("Abcdefg1")).toBeNull();
    expect(passwordProblem("A1" + "a".repeat(80))).toMatch(/at most 72/);
  });

  it("rates password strength", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("abc").score).toBe(1);
    expect(passwordStrength("Abcdefg1").score).toBe(3);
    expect(passwordStrength("Abcdefg1!").score).toBe(4);
    expect(passwordStrength("Password1234").score).toBe(1);
  });
});

describe("auth error messages", () => {
  it("never reveals which sign-in field was wrong", () => {
    expect(signInErrorMessage({ code: "invalid_credentials", status: 400 })).toBe(
      "That email and password don't match. Check them and try again.",
    );
  });

  it("explains unconfirmed, suspended and rate-limited sign-ins", () => {
    expect(signInErrorMessage({ code: "email_not_confirmed" })).toMatch(/confirm your email/);
    expect(signInErrorMessage({ code: "user_banned" })).toMatch(/suspended/);
    expect(signInErrorMessage({ status: 429, message: "Request rate limit reached" })).toMatch(/Too many attempts/);
    expect(signInErrorMessage({ status: 503 })).toMatch(/having trouble/);
  });

  it("maps sign-up errors to learner-friendly text", () => {
    expect(signUpErrorMessage({ code: "user_already_exists" })).toMatch(/already exists/);
    expect(signUpErrorMessage({ message: "User already registered" })).toMatch(/already exists/);
    expect(signUpErrorMessage({ code: "weak_password" })).toMatch(/stronger password/);
    expect(signUpErrorMessage({ code: "over_email_send_rate_limit", status: 429 })).toMatch(/several emails/);
    expect(signUpErrorMessage({ code: "signup_disabled" })).toMatch(/paused/);
    expect(signUpErrorMessage({ message: "Something odd" })).toBe("We couldn't create your account. Please try again.");
  });

  it("maps email-sending and password-change errors", () => {
    expect(emailSendErrorMessage({ status: 429 })).toMatch(/several emails/);
    expect(passwordUpdateErrorMessage({ code: "same_password" })).toMatch(/haven't used/);
    expect(passwordUpdateErrorMessage({ code: "insufficient_aal" })).toMatch(/two-factor/);
  });
});
