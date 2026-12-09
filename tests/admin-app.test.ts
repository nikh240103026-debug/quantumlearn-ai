import { afterEach, describe, expect, it, vi } from "vitest";

import { adminWebEnabled } from "@/lib/admin-attention";
import { messageEmailHtml } from "@/lib/admin-messaging";

describe("admin messages", () => {
  it("escapes everything the admin typed", () => {
    const html = messageEmailHtml({
      subject: "<script>alert(1)</script>",
      body: 'Hello <b>there</b>\n\n"quoted" & more',
      link: 'https://example.com/?a=1&b="2"',
      name: "<img src=x>",
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>there");
    expect(html).not.toContain("<img src=x>");
    expect(html).toContain("&#60;script&#62;");
    expect(html).toContain('href="https://example.com/?a=1&#38;b=&#34;2&#34;"');
  });

  it("keeps paragraphs and line breaks", () => {
    const html = messageEmailHtml({ subject: "Hi", body: "one\ntwo\n\nthree", link: null, name: null });
    expect(html).toContain("one<br>two");
    expect(html.match(/<p style="margin:0 0 14px;line-height:1.6">/g)).toHaveLength(2);
    expect(html).not.toContain("Open in QuantumLearn");
  });

  it("greets by first name", () => {
    expect(messageEmailHtml({ subject: "s", body: "b", link: null, name: "Asha Rao" })).toContain("Hi Asha,");
  });
});

describe("web admin console switch", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off in production unless ADMIN_WEB_ENABLED=true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_WEB_ENABLED", "");
    expect(adminWebEnabled()).toBe(false);
    vi.stubEnv("ADMIN_WEB_ENABLED", "true");
    expect(adminWebEnabled()).toBe(true);
  });

  it("is always on in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_WEB_ENABLED", "");
    expect(adminWebEnabled()).toBe(true);
  });
});
