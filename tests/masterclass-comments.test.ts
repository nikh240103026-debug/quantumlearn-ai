import { describe, expect, it } from "vitest";

import { initials, timeAgo, toThreads, type LectureComment } from "@/lib/masterclass-comments";

const comment = (id: string, extra: Partial<LectureComment> = {}): LectureComment => ({
  id,
  parentId: null,
  t: null,
  kind: "comment",
  body: id,
  name: "Asha Rao",
  team: false,
  mine: false,
  resolved: false,
  hidden: false,
  reported: false,
  createdAt: "2026-11-30T10:00:00Z",
  ...extra,
});

describe("masterclass comments", () => {
  it("orders threads by video time, untimed last and newest first, with replies oldest first", () => {
    const threads = toThreads([
      comment("late", { t: 300 }),
      comment("untimed-old", { createdAt: "2026-11-29T10:00:00Z" }),
      comment("early", { t: 30 }),
      comment("untimed-new", { createdAt: "2026-11-30T12:00:00Z" }),
      comment("r2", { parentId: "early", createdAt: "2026-11-30T11:00:00Z" }),
      comment("r1", { parentId: "early", createdAt: "2026-11-30T10:30:00Z" }),
      comment("orphan", { parentId: "gone" }),
    ]);
    expect(threads.map((thread) => thread.id)).toEqual(["early", "late", "untimed-new", "untimed-old"]);
    expect(threads[0].replies.map((reply) => reply.id)).toEqual(["r1", "r2"]);
    expect(threads.flatMap((thread) => thread.replies).some((reply) => reply.id === "orphan")).toBe(false);
  });

  it("keeps the same time in the order they were written", () => {
    const threads = toThreads([comment("b", { t: 60, createdAt: "2026-11-30T11:00:00Z" }), comment("a", { t: 60 })]);
    expect(threads.map((thread) => thread.id)).toEqual(["a", "b"]);
  });

  it("says how long ago, then the date", () => {
    const now = Date.parse("2026-11-30T12:00:00Z");
    expect(timeAgo("2026-11-30T11:59:30Z", now)).toBe("just now");
    expect(timeAgo("2026-11-30T11:55:00Z", now)).toBe("5 min ago");
    expect(timeAgo("2026-11-30T09:00:00Z", now)).toBe("3 h ago");
    expect(timeAgo("2026-11-28T12:00:00Z", now)).toBe("2 d ago");
    expect(timeAgo("2026-10-01T12:00:00Z", now)).toMatch(/2026/);
  });

  it("makes avatar letters", () => {
    expect(initials("Asha Rao")).toBe("AR");
    expect(initials("  priya ")).toBe("P");
    expect(initials("")).toBe("?");
  });
});
