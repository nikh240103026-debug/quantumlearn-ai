/*
 * Shapes shared by the admin Users API and pages. Client-safe: no server
 * imports here.
 */

export const USER_ROLES = ["student", "tutor", "researcher", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["active", "suspended", "unverified"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const USER_SORTS = ["created_at", "name", "last_sign_in_at"] as const;
export type UserSort = (typeof USER_SORTS)[number];

export const ROLE_HELP: Record<UserRole, string> = {
  student: "Can learn, practise and use the community.",
  tutor: "Can also run classes and review student work.",
  researcher: "Same access as a student, marked as a researcher.",
  admin: "Full access to this admin console and every user's data.",
};

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

export type DirectoryUser = {
  id: string;
  full_name: string | null;
  username: string | null;
  email: string | null;
  role: string;
  created_at: string | null;
  updated_at: string | null;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  suspended: boolean;
  status: UserStatus;
  institute: string | null;
  city: string | null;
};

export type DirectoryResponse = {
  users: DirectoryUser[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  // Role counts after search + status filters (so the tabs match the list).
  roleCounts: Record<UserRole | "all", number>;
  // Whole-platform numbers, unaffected by filters.
  stats: { total: number; admins: number; tutors: number; newLast7Days: number; suspended: number; unverified: number };
  truncated?: boolean;
};

/** "Name" for display: full name, then username, then email. */
export function displayName(user: { full_name?: string | null; username?: string | null; email?: string | null }): string {
  return user.full_name?.trim() || user.username?.trim() || user.email || "Unnamed user";
}
