import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "@/proxy";

describe("the old vercel.app address", () => {
  it("sends search engines and signed-out visitors to the site's own domain for good", async () => {
    const response = await proxy(new NextRequest("https://quantumlearnai.vercel.app/glossary/qubit?ref=x"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://www.quantumlearnai.app/glossary/qubit?ref=x");
  });

  it("leaves sign-in links, the apps, form posts and the new domain alone", async () => {
    const stays = [
      new NextRequest("https://quantumlearnai.vercel.app/auth/callback?code=abc"),
      new NextRequest("https://quantumlearnai.vercel.app/dashboard", { headers: { authorization: "Bearer token" } }),
      new NextRequest("https://quantumlearnai.vercel.app/settings", { method: "POST" }),
      new NextRequest("https://www.quantumlearnai.app/glossary"),
    ];
    for (const request of stays) expect((await proxy(request)).headers.get("location")).toBeNull();
  });
});
