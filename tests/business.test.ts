import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";

import { paidBy, validWebhook, type PaymentLink } from "@/lib/billing";
import { isMeetingHost, sessionCalendar, sessionPhase } from "@/lib/live-classes";
import { lineItemOf, scoresUrl, targetOf, verifyIdToken, type LtiClaims } from "@/lib/lti";
import { toCsv } from "@/lib/safe-csv";
import { emailDomain } from "@/lib/sso";

const CLAIM = "https://purl.imsglobal.org/spec/lti/claim/";

describe("LTI launch tokens", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" };
  const now = 1_800_000_000;
  const expected = { issuer: "https://lms.example", clientId: "client", nonce: "n" };
  const good = {
    iss: expected.issuer, aud: "client", nonce: "n", sub: "s", iat: now, exp: now + 300,
    [`${CLAIM}version`]: "1.3.0", [`${CLAIM}message_type`]: "LtiResourceLinkRequest",
  };
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const make = (claims: object, header: object = { alg: "RS256", kid: "k1" }, key = privateKey) => {
    const text = `${part(header)}.${part(claims)}`;
    return `${text}.${sign("RSA-SHA256", Buffer.from(text), key).toString("base64url")}`;
  };
  const check = (token: string) => verifyIdToken(token, [jwk], expected, now);

  it("accepts a correct token", () => {
    expect(check(make(good)).sub).toBe("s");
    expect(check(make({ ...good, aud: ["client", "x"], azp: "client" })).sub).toBe("s");
  });

  it.each([
    ["issuer", { iss: "https://evil.example" }],
    ["audience", { aud: "other" }],
    ["several audiences without azp", { aud: ["client", "other"] }],
    ["azp", { azp: "other" }],
    ["nonce", { nonce: "old" }],
    ["expired", { exp: now - 3600 }],
    ["old", { iat: now - 3600 }],
    ["future", { iat: now + 3600 }],
    ["no sub", { sub: "" }],
    ["message type", { [`${CLAIM}message_type`]: "LtiDeepLinkingRequest" }],
  ])("refuses a wrong %s", (_name, change) => {
    expect(() => check(make({ ...good, ...change }))).toThrow();
  });

  it("refuses forged signatures and weak algorithms", () => {
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    expect(() => check(make(good, undefined, other))).toThrow("signature");
    expect(() => check(make(good, { alg: "none", kid: "k1" }))).toThrow("algorithm");
    expect(() => check(make(good, { alg: "HS256", kid: "k1" }))).toThrow("algorithm");
    expect(() => check(make(good, { alg: "RS256", kid: "k2" }))).toThrow("key");
    const [h, , s] = make(good).split(".");
    expect(() => check(`${h}.${part({ ...good, sub: "admin" })}.${s}`)).toThrow("signature");
  });

  it("only opens lessons and assessments of this site", () => {
    const target = (url: string) => targetOf({ sub: "s", [`${CLAIM}target_link_uri`]: url } as LtiClaims);
    const site = "https://quantumlearnai.vercel.app";
    expect(target(`${site}/learn/entanglement`)).toBe("/learn/entanglement");
    expect(target(`${site}/practice/assessment/x-1`)).toBe("/practice/assessment/x-1");
    for (const url of ["https://evil.example/learn/a", `${site}/admin`, `${site}/learn/../admin`, "nope"]) expect(target(url)).toBe("/dashboard");
  });

  it("builds score addresses", () => {
    expect(scoresUrl("https://lms.example/items/1?x=y")).toBe("https://lms.example/items/1/scores?x=y");
    const item = (lineitem: string, scope = ["https://purl.imsglobal.org/spec/lti-ags/scope/score"]) =>
      lineItemOf({ sub: "s", "https://purl.imsglobal.org/spec/lti-ags/claim/endpoint": { lineitem, scope } } as LtiClaims);
    expect(item("https://lms.example/1")).toBe("https://lms.example/1");
    expect(item("http://lms.example/1")).toBeNull();
    expect(item("https://127.0.0.1/1")).toBeNull();
    expect(item("https://lms.example/1", [])).toBeNull();
  });
});

describe("payments", () => {
  const order = { id: "o", link_id: "plink", amount_paise: 5000 };
  const link: PaymentLink = {
    id: "plink", short_url: "", status: "paid", amount: 5000, amount_paid: 5000, currency: "INR", reference_id: "o",
    payments: [{ payment_id: "pay", status: "captured", amount: 5000 }],
  };
  it("accepts only a full payment of this order", () => {
    expect(paidBy(link, order)).toBe("pay");
    for (const change of [{ status: "created" }, { amount_paid: 100 }, { amount: 100 }, { currency: "USD" }, { reference_id: "x" }, { id: "x" }, { payments: null }]) {
      expect(paidBy({ ...link, ...change }, order)).toBeNull();
    }
  });
  it("checks webhook signatures", () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "s";
    const signature = createHmac("sha256", "s").update("{}").digest("hex");
    expect([validWebhook("{}", signature), validWebhook("{ }", signature), validWebhook("{}", "x"), validWebhook("{}", null)]).toEqual([true, false, false, false]);
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    expect(validWebhook("{}", signature)).toBe(false);
  });
});

describe("live classes", () => {
  it("opens 15 minutes before and closes 30 minutes after", () => {
    const at = (minutes: number) => sessionPhase("2026-12-01T10:00:00Z", 60, Date.parse("2026-12-01T10:00:00Z") + minutes * 60_000);
    expect([at(-16), at(-15), at(0), at(90), at(91)]).toEqual(["upcoming", "open", "open", "open", "ended"]);
  });
  it("allows only real meeting hosts", () => {
    expect(["meet.google.com", "us02web.zoom.us", "zoom.us.evil.com", "evilzoom.us"].map(isMeetingHost)).toEqual([true, true, false, false]);
  });
  it("writes a calendar file that a title can't break", () => {
    const text = sessionCalendar({ id: "i", title: "A, b\nEND:VEVENT", starts_at: "2026-12-01T10:00:00Z", minutes: 30 }, "https://x.y");
    expect(text).toContain("DTEND:20261201T103000Z");
    expect(text.match(/^END:VEVENT/gm)).toHaveLength(1);
  });
});

it("makes CSV cells safe for spreadsheets", () => {
  expect(toCsv([["=1+1", 'a"b', "x,y", null, 5]])).toBe("\uFEFF'=1+1,\"a\"\"b\",\"x,y\",,5");
});

it("reads the domain of a college email", () => {
  expect([emailDomain(" A@Uni.ac.in "), emailDomain("a@b"), emailDomain("x")]).toEqual(["uni.ac.in", "", ""]);
});
