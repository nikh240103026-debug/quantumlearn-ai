import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { HELP_CATEGORIES, HELP_GUIDES, guidesIn, helpGuide } from "@/data/help";

const APP = join(__dirname, "../src/app");

describe("help guides", () => {
  it("have unique, URL-safe addresses", () => {
    const slugs = HELP_GUIDES.map((guide) => guide.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(helpGuide("change-password")?.category).toBe("account");
    expect(helpGuide("nope")).toBeUndefined();
  });

  it("each answer a question with real steps", () => {
    for (const guide of HELP_GUIDES) {
      expect(guide.title.length, guide.slug).toBeGreaterThan(15);
      expect(guide.title.length, guide.slug).toBeLessThanOrEqual(90);
      // Search results cut descriptions off at about this length.
      expect(guide.summary.length, guide.slug).toBeLessThanOrEqual(260);
      expect(guide.steps.length, guide.slug).toBeGreaterThanOrEqual(3);
      for (const step of guide.steps) expect(step.trim().length, guide.slug).toBeGreaterThan(10);
      expect(new Set(guide.steps).size, guide.slug).toBe(guide.steps.length);
    }
  });

  it("belong to a listed topic, and every topic has a guide", () => {
    const ids = HELP_CATEGORIES.map((category) => category.id);
    for (const guide of HELP_GUIDES) expect(ids, guide.slug).toContain(guide.category);
    for (const id of ids) expect(guidesIn(id).length, id).toBeGreaterThan(0);
  });

  it("only link to pages that exist", () => {
    for (const guide of HELP_GUIDES) {
      for (const link of guide.links ?? []) {
        expect(link.href, guide.slug).toMatch(/^\/[a-z0-9/#-]*$/);
        const path = link.href.split("#")[0];
        const exists = path === "/" || existsSync(join(APP, path, "page.tsx")) || existsSync(join(APP, path, "route.ts"));
        expect(exists, `${guide.slug} links to ${link.href}`).toBe(true);
      }
    }
  });

  it("point at account sections that exist", () => {
    const sections = ["profile", "security", "devices", "notifications", "learning", "ai", "billing", "privacy", "data"];
    const anchors = HELP_GUIDES.flatMap((guide) => guide.links ?? [])
      .filter((link) => link.href.startsWith("/settings#"))
      .map((link) => link.href.split("#")[1]);
    expect(anchors.length).toBeGreaterThan(8);
    for (const anchor of anchors) expect(sections).toContain(anchor);
  });
});
