import { describe, expect, it } from "vitest";

import { canSeeQuestion } from "@/lib/community-visibility";
import { maintenanceBlocks } from "@/lib/maintenance";
import { isSettingKey, SETTING_INFO, SETTING_KEYS } from "@/lib/platform-settings";

describe("maintenance mode", () => {
  it("pauses everyone but admins while on", () => {
    expect(maintenanceBlocks(true, "student")).toBe(true);
    expect(maintenanceBlocks(true, "tutor")).toBe(true);
    expect(maintenanceBlocks(true, undefined)).toBe(true);
    expect(maintenanceBlocks(true, "admin")).toBe(false);
  });

  it("pauses nobody while off", () => {
    expect(maintenanceBlocks(false, "student")).toBe(false);
    expect(maintenanceBlocks(false, null)).toBe(false);
  });
});

describe("platform settings keys", () => {
  it("accepts only the enforced switches", () => {
    expect(isSettingKey("maintenanceMode")).toBe(true);
    expect(isSettingKey("requireEmailVerification")).toBe(false);
    expect(isSettingKey(42)).toBe(false);
    for (const key of SETTING_KEYS) expect(SETTING_INFO[key].label).toBeTruthy();
  });
});

describe("hidden community questions", () => {
  const hidden = { status: "hidden", user_id: "author" };

  it("are visible to their author and admins only", () => {
    expect(canSeeQuestion(hidden, "author", "student")).toBe(true);
    expect(canSeeQuestion(hidden, "someone", "admin")).toBe(true);
    expect(canSeeQuestion(hidden, "someone", "student")).toBe(false);
    expect(canSeeQuestion(hidden, "someone", "tutor")).toBe(false);
  });

  it("leave other questions visible", () => {
    expect(canSeeQuestion({ status: "unanswered", user_id: "author" }, "someone", "student")).toBe(true);
    expect(canSeeQuestion({ status: "answered", user_id: "author" }, "someone", null)).toBe(true);
  });
});
