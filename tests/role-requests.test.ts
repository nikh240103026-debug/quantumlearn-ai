import { describe, expect, it, vi } from "vitest";

import { ADMIN_ALERT_KINDS, adminAlertHtml } from "@/lib/admin-alerts";
import { ADMIN_RESOURCES } from "@/lib/admin-resources";
import { ROLE_CHOICES, roleChoice } from "@/lib/designations";
import { decideRole, ROLE_DECISIONS } from "@/lib/role-requests";

describe("role requests", () => {
  it("offers exactly what an admin can approve, under the same names", () => {
    const approve = ADMIN_RESOURCES.roleRequests.actions.filter((action) => action.key.startsWith("approve_"));
    expect(ROLE_CHOICES.map(({ role, name }) => `approve_${role}: Approve as ${name}`).sort()).toEqual(approve.map(({ key, label }) => `${key}: ${label}`).sort());
    for (const name of ["admin", "Administrator", "Professor", "", undefined]) expect(roleChoice(name)).toBeNull();
  });

  it("has a decision for every button in the admin app, and none makes an admin", () => {
    expect(ADMIN_RESOURCES.roleRequests.actions.map((action) => action.key).sort()).toEqual(Object.keys(ROLE_DECISIONS).sort());
    expect(Object.values(ROLE_DECISIONS)).not.toContain("admin");
  });

  const dbWith = (role: string | null) => {
    const update = vi.fn(() => ({ eq: async () => ({ error: null }) }));
    const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: role ? { role } : null, error: null }) }) }), update }) };
    return { db: db as unknown as Parameters<typeof decideRole>[0], update };
  };
  const request = { user_id: "u", designation: "Tutor" };

  it("changes the role when approved, and not when declined", async () => {
    const yes = dbWith("student");
    expect(await decideRole(yes.db, request, "tutor")).toMatchObject({ status: "approved", granted_role: "tutor", previousRole: "student" });
    expect(yes.update).toHaveBeenCalledWith(expect.objectContaining({ role: "tutor" }));
    const no = dbWith("student");
    expect(await decideRole(no.db, request, null)).toMatchObject({ status: "declined", granted_role: null });
    expect(no.update).not.toHaveBeenCalled();
  });

  it("never demotes an administrator", async () => {
    const { db, update } = dbWith("admin");
    expect(await decideRole(db, request, "tutor")).toHaveProperty("problem");
    expect(update).not.toHaveBeenCalled();
  });
});

describe("admin alerts", () => {
  it("covers new people and role requests", () => {
    expect(Object.keys(ADMIN_ALERT_KINDS)).toEqual(expect.arrayContaining(["signups", "roles", "support", "feedback", "reports", "errors", "payments"]));
  });

  it("escapes what people wrote in the email", () => {
    const html = adminAlertHtml({ title: "<b>Hi</b>", body: "<script>x</script>", from: "a@b.c<img>" });
    expect(html).not.toMatch(/<script>|<img>|<b>/);
    expect(html).toContain("From: a@b.c");
  });
});
