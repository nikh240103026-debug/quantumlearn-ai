import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";

import { paymentFor, validWebhook, type RazorpayPayment } from "@/lib/billing";
import { accessText, couponProblem, normalizeCode, price, priceWith, receiptNumber, rupees } from "@/lib/billing-format";
import { isMeetingHost, sessionCalendar, sessionPhase } from "@/lib/live-classes";
import { lineItemOf, scoresUrl, targetOf, verifyIdToken, type LtiClaims } from "@/lib/lti";
import { toCsv } from "@/lib/safe-csv";
import { site as siteConfig } from "@/lib/site";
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
    // The site's own address, whatever its domain is.
    const site = siteConfig.url;
    expect(target(`${site}/learn/entanglement`)).toBe("/learn/entanglement");
    // Colleges set up with the older address still work.
    expect(target("https://quantumlearnai.vercel.app/learn/entanglement")).toBe("/learn/entanglement");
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
  const order = { rzp_order_id: "order_1", amount_paise: 5000 };
  const captured: RazorpayPayment = { id: "pay", order_id: "order_1", status: "captured", amount: 5000, currency: "INR", method: "upi" };

  it("accepts only a full payment of this order", () => {
    expect(paymentFor([captured], order)?.id).toBe("pay");
    for (const change of [{ status: "failed" }, { status: "created" }, { amount: 100 }, { currency: "USD" }, { order_id: "order_2" }]) {
      expect(paymentFor([{ ...captured, ...change }], order)).toBeNull();
    }
    expect(paymentFor([captured], { ...order, rzp_order_id: null })).toBeNull();
    expect(paymentFor(null, order)).toBeNull();
  });

  it("prefers a captured payment, and takes an authorized one to capture", () => {
    const authorized = { ...captured, id: "auth", status: "authorized" };
    const failed = { ...captured, id: "fail", status: "failed" };
    expect(paymentFor([failed, authorized, captured], order)?.id).toBe("pay");
    expect(paymentFor([failed, authorized], order)?.id).toBe("auth");
  });

  it("checks webhook signatures", () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "s";
    const signature = createHmac("sha256", "s").update("{}").digest("hex");
    expect([validWebhook("{}", signature), validWebhook("{ }", signature), validWebhook("{}", "x"), validWebhook("{}", null)]).toEqual([true, false, false, false]);
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    expect(validWebhook("{}", signature)).toBe(false);
  });
});

describe("coupons", () => {
  const coupon = { code: "WELCOME20", percent_off: 20, amount_off_paise: null, product_id: null, ends_at: null, active: true };

  it("takes percent off in whole rupees", () => {
    expect(priceWith(19900, coupon)).toEqual({ discount: 3900, total: 16000 });
    expect(priceWith(19900, { percent_off: 15, amount_off_paise: null })).toEqual({ discount: 2900, total: 17000 });
    expect(priceWith(19900, null)).toEqual({ discount: 0, total: 19900 });
  });

  it("takes rupees off, never more than the price", () => {
    expect(priceWith(19900, { percent_off: null, amount_off_paise: 5000 })).toEqual({ discount: 5000, total: 14900 });
    expect(priceWith(19900, { percent_off: null, amount_off_paise: 50000 })).toEqual({ discount: 19900, total: 0 });
  });

  it("makes it free rather than leave less than Razorpay's one rupee", () => {
    expect(priceWith(19900, { percent_off: 100, amount_off_paise: null })).toEqual({ discount: 19900, total: 0 });
    expect(priceWith(19900, { percent_off: null, amount_off_paise: 19850 })).toEqual({ discount: 19900, total: 0 });
    expect(priceWith(19900, { percent_off: null, amount_off_paise: 19800 })).toEqual({ discount: 19800, total: 100 });
  });

  it("reads codes the way people type them", () => {
    expect(normalizeCode(" welcome 20 ")).toBe("WELCOME20");
    expect(normalizeCode("diwali-2026")).toBe("DIWALI-2026");
    for (const bad of ["", "ab", "-START", "x".repeat(25), "50%OFF", "<b>", 42, null]) expect(normalizeCode(bad)).toBeNull();
  });

  it("says why a code can't be used", () => {
    const now = new Date("2026-12-17T10:00:00Z");
    expect(couponProblem(coupon, "p1", now)).toBeNull();
    expect(couponProblem(null, "p1", now)).toBe("invalid");
    expect(couponProblem({ ...coupon, active: false }, "p1", now)).toBe("invalid");
    expect(couponProblem({ ...coupon, product_id: "p2" }, "p1", now)).toBe("other_product");
    expect(couponProblem({ ...coupon, product_id: "p1" }, "p1", now)).toBeNull();
    expect(couponProblem({ ...coupon, ends_at: "2026-12-17T09:59:59Z" }, "p1", now)).toBe("ended");
    expect(couponProblem({ ...coupon, ends_at: "2026-12-18T00:00:00Z" }, "p1", now)).toBeNull();
  });

  it("formats prices and receipts", () => {
    expect(price(19900)).toBe("₹199");
    expect(price(19950)).toBe("₹199.50");
    expect(rupees(19900)).toBe("₹199.00");
    expect(receiptNumber({ id: "abcdef12-0000", receipt_no: 42, paid_at: "2026-12-17T10:00:00Z" })).toBe("QL-2026-000042");
    expect(receiptNumber({ id: "abcdef12-0000", receipt_no: null })).toBe("ABCDEF12");
    expect([accessText(null), accessText(30), accessText(365), accessText(730)]).toEqual(["Yours to keep", "30 days of access", "1 year of access", "2 years of access"]);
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
