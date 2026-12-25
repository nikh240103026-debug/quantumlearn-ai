/**
 * What people can ask to be. The account still has one of the platform's
 * roles; an admin picks it when approving the request.
 */
export const DESIGNATIONS = [
  "Professor",
  "Faculty member",
  "Teacher",
  "Tutor",
  "Researcher",
  "Student",
] as const;

export const OTHER = "Other";
export const MAX_DESIGNATION = 60;

/** The designation to store, or null if it isn't one. */
export function cleanDesignation(choice: unknown, other?: unknown): string | null {
  if (typeof choice !== "string") return null;
  if ((DESIGNATIONS as readonly string[]).includes(choice)) return choice;
  if (choice !== OTHER || typeof other !== "string") return null;
  const text = other.replace(/\s+/g, " ").trim();
  return text && text.length <= MAX_DESIGNATION ? text : null;
}

export const ROLE_NAMES: Record<string, string> = {
  student: "Student",
  tutor: "Teacher",
  researcher: "Researcher",
  admin: "Administrator",
};
