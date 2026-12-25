/*
 * Admin console navigation. Plain data so both the server layout (for
 * attention counts) and the client shell (for rendering) can use it.
 */

export type AdminIcon =
  | "Activity" | "Award" | "BarChart3" | "Bell" | "BookOpen" | "Bot" | "Bug" | "CircleHelp"
  | "ClipboardList" | "CreditCard" | "FileQuestion" | "FileText" | "Flag" | "FlaskConical"
  | "FolderOpen" | "GraduationCap" | "History" | "LayoutDashboard" | "LifeBuoy" | "Megaphone"
  | "MessageSquare" | "Network" | "PlayCircle" | "Settings" | "ShieldAlert" | "Star" | "Target"
  | "UserCheck" | "Users" | "Building2";

/** Keys of the "needs attention" counters the layout computes. */
export type AttentionKey = "roleRequests" | "feedback" | "support" | "reports" | "communityReports" | "questionReports" | "errors" | "commentReports";

export type AdminNavItem = {
  label: string;
  href: string;
  icon: AdminIcon;
  attention?: AttentionKey;
  keywords?: string;
};

export type AdminNavGroup = { label: string; items: AdminNavItem[] };

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/admin", icon: "LayoutDashboard", keywords: "home overview kpi" },
      { label: "Analytics", href: "/admin/analytics", icon: "BarChart3", keywords: "growth signups activity trends" },
      { label: "Audit log", href: "/admin/audit-log", icon: "History", keywords: "history changes who" },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Users", href: "/admin/users", icon: "Users", keywords: "accounts learners roles suspend" },
      { label: "Role requests", href: "/admin/role-requests", icon: "Award", attention: "roleRequests", keywords: "professor teacher tutor researcher approve" },
      { label: "Enrollments", href: "/admin/enrollments", icon: "UserCheck", keywords: "students courses" },
      { label: "Colleges", href: "/admin/organizations", icon: "Building2", keywords: "organizations seats lti lms" },
      { label: "Support", href: "/admin/support", icon: "LifeBuoy", attention: "support", keywords: "tickets help" },
    ],
  },
  {
    label: "Content",
    items: [
      { label: "Courses", href: "/admin/courses", icon: "GraduationCap" },
      { label: "Chapters", href: "/admin/chapters", icon: "Network" },
      { label: "Lessons", href: "/admin/lessons", icon: "BookOpen" },
      { label: "Resources", href: "/admin/resources", icon: "FolderOpen", keywords: "files pdf downloads" },
      { label: "Masterclass", href: "/admin/masterclass", icon: "PlayCircle", attention: "commentReports", keywords: "videos comments" },
      { label: "Question bank", href: "/admin/question-bank", icon: "FileQuestion", keywords: "practice questions mcq" },
      { label: "Lesson sources", href: "/admin/content-trust", icon: "ClipboardList", keywords: "editorial citations corrections" },
      { label: "Certificates", href: "/admin/certificates", icon: "Award", keywords: "revoke verify" },
    ],
  },
  {
    label: "Trust & safety",
    items: [
      { label: "Feedback", href: "/admin/feedback", icon: "MessageSquare", attention: "feedback", keywords: "bugs ideas" },
      { label: "Question reports", href: "/admin/question-reports", icon: "Target", attention: "questionReports", keywords: "practice wrong answer" },
      { label: "Community reports", href: "/admin/community-reports", icon: "Flag", attention: "communityReports", keywords: "spam harassment" },
      { label: "Community questions", href: "/admin/user-questions", icon: "CircleHelp", keywords: "forum moderation hide" },
      { label: "Course reviews", href: "/admin/reviews", icon: "Star", keywords: "ratings hide" },
      { label: "Content reports", href: "/admin/reports", icon: "ShieldAlert", attention: "reports" },
    ],
  },
  {
    label: "Engagement",
    items: [
      { label: "Announcements", href: "/admin/announcements", icon: "Megaphone", keywords: "broadcast news" },
      { label: "Notifications", href: "/admin/notifications", icon: "Bell", keywords: "push send" },
      { label: "AI Tutor", href: "/admin/ai-tutor", icon: "Bot", keywords: "conversations gemini chat" },
      { label: "Tutor accuracy", href: "/admin/tutor-accuracy", icon: "Bot", keywords: "evaluation quality" },
      { label: "Quantum Lab", href: "/admin/quantum-lab", icon: "FlaskConical", keywords: "circuits simulator runs" },
    ],
  },
  {
    label: "Business",
    items: [{ label: "Payments", href: "/admin/payments", icon: "CreditCard", keywords: "orders razorpay refunds products" }],
  },
  {
    label: "System",
    items: [
      { label: "System health", href: "/admin/system-health", icon: "Activity", keywords: "status uptime database env" },
      { label: "Errors", href: "/admin/errors", icon: "Bug", attention: "errors", keywords: "exceptions crashes monitoring" },
      { label: "Settings", href: "/admin/settings", icon: "Settings", keywords: "maintenance switches flags" },
    ],
  },
];

export function findNavItem(pathname: string): { group: AdminNavGroup; item: AdminNavItem } | null {
  let best: { group: AdminNavGroup; item: AdminNavItem } | null = null;
  for (const group of ADMIN_NAV) {
    for (const item of group.items) {
      const match = item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(item.href + "/");
      if (match && (!best || item.href.length > best.item.href.length)) best = { group, item };
    }
  }
  return best;
}
