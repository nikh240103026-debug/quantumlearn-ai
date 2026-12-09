import { describe, expect, it } from "vitest";

import { ADMIN_RESOURCES, getResource, validateFields, type ResourceDef } from "@/lib/admin-resources";

const all = Object.entries(ADMIN_RESOURCES) as [string, ResourceDef][];

describe("admin resource registry", () => {
  it("only knows declared resources", () => {
    expect(getResource("feedback")?.table).toBe("feedback");
    expect(getResource("constructor")).toBeNull();
    expect(getResource("__proto__")).toBeNull();
    expect(getResource("profiles")).toBeNull();
  });

  it("never lets an admin write ownership or id columns", () => {
    const forbidden = ["id", "user_id", "created_by", "reporter_id", "created_at", "admin_user_id", "verification_token", "certificate_number"];
    for (const [key, def] of all) {
      for (const f of [...(def.create ?? []), ...(def.update ?? [])]) {
        expect(forbidden, `${key}.${f.key}`).not.toContain(f.key);
      }
    }
  });

  it("sorts and filters only on sane columns", () => {
    for (const [key, def] of all) {
      expect(def.sortable, key).toContain(def.defaultSort.key);
      if (def.defaultStatus) expect(def.statuses, key).toContain(def.defaultStatus);
      for (const c of def.searchColumns) expect(c, key).not.toMatch(/(^id$|_id$)/);
      if (def.statusColumn) expect(def.statuses?.length, key).toBeGreaterThan(0);
    }
  });

  it("drops unknown keys and checks enums, lengths and required fields", () => {
    const fields = ADMIN_RESOURCES.feedback.update;
    expect(validateFields(fields, { status: "resolved", user_id: "x", role: "admin" }, { partial: true })).toEqual({ ok: true, value: { status: "resolved" } });
    expect(validateFields(fields, { status: "deleted" }, { partial: true }).ok).toBe(false);
    expect(validateFields(fields, { status: "" }, { partial: true }).ok).toBe(false);
    expect(validateFields(fields, { admin_notes: "x".repeat(4001) }, { partial: true }).ok).toBe(false);
    expect(validateFields(fields, { admin_notes: "  note  " }, { partial: true })).toEqual({ ok: true, value: { admin_notes: "note" } });
    expect(validateFields(ADMIN_RESOURCES.announcements.create, { title: "Hi" }, { partial: false }).ok).toBe(false);
  });

  it("parses numbers and JSON for question edits", () => {
    const fields = ADMIN_RESOURCES.questionBank.update;
    expect(validateFields(fields, { correct_answer: "2", options: '["a","b","c"]' }, { partial: true })).toEqual({ ok: true, value: { correct_answer: 2, options: ["a", "b", "c"] } });
    expect(validateFields(fields, { correct_answer: "two" }, { partial: true }).ok).toBe(false);
    expect(validateFields(fields, { options: "[oops" }, { partial: true }).ok).toBe(false);
  });

  it("rejects non-text values for text fields", () => {
    expect(validateFields(ADMIN_RESOURCES.certificates.update, { recipient_name: { $ne: 1 } }, { partial: true }).ok).toBe(false);
  });
});
