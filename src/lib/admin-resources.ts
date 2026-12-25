/*
 * Registry of the admin resources served by /api/admin/resource/[resource].
 *
 * One definition per resource drives both sides: the API only lets an
 * admin search, filter, sort and write what is declared here (with
 * values checked against the listed options), and the admin pages build
 * their tables, filter tabs and edit forms from the same lists.
 *
 * Plain data on purpose: no server-only imports.
 */

export type FieldType = "text" | "textarea" | "enum" | "number" | "json";

export type ResourceField = {
  key: string;
  label: string;
  type: FieldType;
  options?: readonly string[];
  required?: boolean;
  max?: number;
  hint?: string;
};

/** A column holding another record's id, shown as that record's label. */
export type RefColumn = { column: string; table: string; label: string; href?: string };

export type ResourceAction = {
  key: string;
  label: string;
  /** Only offered when the row's status is one of these. */
  when?: readonly string[];
  tone?: "danger" | "primary";
  confirm?: string;
};

export type ResourceDef = {
  table: string;
  title: string;
  singular: string;
  description: string;
  /** Text columns searched with ilike. Never uuid/json columns. */
  searchColumns: readonly string[];
  statusColumn?: string;
  statuses?: readonly string[];
  /** Status tab shown first; "all" when omitted. */
  defaultStatus?: string;
  sortable: readonly string[];
  defaultSort: { key: string; dir: "asc" | "desc" };
  /** uuid columns pointing at profiles, resolved to names. */
  userColumns?: readonly string[];
  refs?: readonly RefColumn[];
  create?: readonly ResourceField[];
  update?: readonly ResourceField[];
  actions?: readonly ResourceAction[];
  deletable?: boolean;
  /** Columns too large or sensitive to send in list responses. */
  omitFromList?: readonly string[];
};

export const AUDIENCES = ["all", "students", "tutors", "admins"] as const;

export const ADMIN_RESOURCES = {
  roleRequests: {
    table: "role_requests",
    title: "Role requests",
    singular: "role request",
    description: "People asking to be a Tutor (professors, faculty and teachers), Researcher or Student. Check who they are, then approve or decline. They are told either way.",
    searchColumns: ["title", "designation", "organisation"],
    statusColumn: "status",
    statuses: ["pending", "approved", "declined"],
    defaultStatus: "pending",
    sortable: ["created_at", "updated_at", "designation", "status"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["user_id", "decided_by"],
    update: [{ key: "admin_notes", label: "Internal notes", type: "textarea", max: 4000, hint: "Only admins see these." }],
    actions: [
      { key: "approve_tutor", label: "Approve as Tutor", when: ["pending"], tone: "primary", confirm: "For professors, faculty and teachers. They can create classes and see their learners' names and progress." },
      { key: "approve_researcher", label: "Approve as Researcher", when: ["pending"], confirm: "They become a Researcher. Researchers can't create classes." },
      { key: "approve_student", label: "Approve as Student", when: ["pending"], confirm: "They become a Student. Classes they teach stay, but they can't create new ones." },
      { key: "decline", label: "Decline", when: ["pending"], tone: "danger", confirm: "Their role stays as it is, and they are told it wasn't approved." },
    ],
  },
  feedback: {
    table: "feedback",
    title: "Feedback",
    singular: "feedback item",
    description: "Bug reports and ideas sent from the feedback form. Triage each one, add internal notes, and close it when handled.",
    searchColumns: ["description", "page", "trying_to_do", "feedback_type"],
    statusColumn: "status",
    statuses: ["open", "in_progress", "resolved", "closed"],
    defaultStatus: "open",
    sortable: ["created_at", "updated_at", "feedback_type", "status"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["user_id"],
    update: [
      { key: "status", label: "Status", type: "enum", options: ["open", "in_progress", "resolved", "closed"], required: true },
      { key: "admin_notes", label: "Internal notes", type: "textarea", max: 4000, hint: "Only admins see these." },
    ],
    deletable: true,
  },
  reports: {
    table: "reports",
    title: "Content reports",
    singular: "report",
    description: "Reports filed against content and accounts. Record a decision so the reporter's issue is closed out.",
    searchColumns: ["reason", "description", "target_type"],
    statusColumn: "status",
    statuses: ["open", "reviewing", "resolved", "dismissed"],
    defaultStatus: "open",
    sortable: ["created_at", "status", "target_type"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["reporter_id", "resolved_by"],
    update: [
      { key: "status", label: "Decision", type: "enum", options: ["open", "reviewing", "resolved", "dismissed"], required: true },
      { key: "admin_notes", label: "Internal notes", type: "textarea", max: 4000 },
    ],
  },
  communityReports: {
    table: "community_reports",
    title: "Community reports",
    singular: "report",
    description: "Learners' reports on community questions and answers. Hide the question from Community questions if it breaks the rules, then mark the report reviewed.",
    searchColumns: ["reason", "details"],
    statusColumn: "status",
    statuses: ["pending", "reviewed", "dismissed"],
    defaultStatus: "pending",
    sortable: ["created_at", "reason", "status"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["reporter_id"],
    refs: [{ column: "question_id", table: "community_questions", label: "title", href: "/questions/" }],
    update: [{ key: "status", label: "Status", type: "enum", options: ["pending", "reviewed", "dismissed"], required: true }],
  },
  userQuestions: {
    table: "community_questions",
    title: "Community questions",
    singular: "question",
    description: "Questions posted in the community. Hidden questions disappear from the community for everyone except their author.",
    searchColumns: ["title", "description", "topic"],
    statusColumn: "status",
    statuses: ["unanswered", "answered", "hidden"],
    sortable: ["created_at", "updated_at", "view_count", "status"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["user_id"],
    omitFromList: ["circuit_data", "code"],
    update: [
      { key: "status", label: "Visibility", type: "enum", options: ["unanswered", "answered", "hidden"], required: true, hint: "Hidden removes it from the community." },
      { key: "admin_notes", label: "Internal notes", type: "textarea", max: 4000 },
    ],
    deletable: true,
  },
  questionReports: {
    table: "practice_question_reports",
    title: "Question reports",
    singular: "report",
    description: "Learners flagged these practice questions as wrong or unclear. Open the question in the Question bank to fix it, then mark the report fixed.",
    searchColumns: ["reason", "description", "page_url"],
    statusColumn: "status",
    statuses: ["open", "reviewed", "fixed", "dismissed"],
    defaultStatus: "open",
    sortable: ["created_at", "reason", "status"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["user_id"],
    refs: [{ column: "question_id", table: "practice_questions", label: "question" }],
    update: [
      { key: "status", label: "Status", type: "enum", options: ["open", "reviewed", "fixed", "dismissed"], required: true },
      { key: "admin_notes", label: "Internal notes", type: "textarea", max: 4000 },
    ],
  },
  announcements: {
    table: "admin_announcements",
    title: "Announcements",
    singular: "announcement",
    description: "Write an announcement, then send it: it lands in every chosen user's notifications (and phone, if they allow it).",
    searchColumns: ["title", "body"],
    statusColumn: "status",
    statuses: ["draft", "sent", "archived"],
    sortable: ["created_at", "published_at", "status"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["created_by"],
    create: [
      { key: "title", label: "Title", type: "text", required: true, max: 140 },
      { key: "body", label: "Message", type: "textarea", required: true, max: 2000 },
      { key: "audience", label: "Audience", type: "enum", options: AUDIENCES, required: true },
    ],
    update: [
      { key: "title", label: "Title", type: "text", required: true, max: 140 },
      { key: "body", label: "Message", type: "textarea", required: true, max: 2000 },
      { key: "audience", label: "Audience", type: "enum", options: AUDIENCES, required: true },
    ],
    actions: [
      { key: "send", label: "Send now", when: ["draft"], tone: "primary", confirm: "Send this announcement now? Everyone in the audience gets a notification. This can't be undone." },
      { key: "archive", label: "Archive", when: ["draft", "sent"] },
    ],
    deletable: true,
  },
  notifications: {
    table: "admin_notification_jobs",
    title: "Notifications",
    singular: "notification",
    description: "One-off notifications to a group of users. Draft, check, then send.",
    searchColumns: ["title", "message"],
    statusColumn: "status",
    statuses: ["draft", "sent", "failed", "cancelled"],
    sortable: ["created_at", "completed_at", "status", "sent_count"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["created_by"],
    create: [
      { key: "title", label: "Title", type: "text", required: true, max: 140 },
      { key: "message", label: "Message", type: "textarea", required: true, max: 1000 },
      { key: "type", label: "Type", type: "enum", options: ["announcement", "challenge", "achievement", "security"], required: true },
      { key: "audience", label: "Audience", type: "enum", options: AUDIENCES, required: true },
    ],
    update: [
      { key: "title", label: "Title", type: "text", required: true, max: 140 },
      { key: "message", label: "Message", type: "textarea", required: true, max: 1000 },
      { key: "type", label: "Type", type: "enum", options: ["announcement", "challenge", "achievement", "security"], required: true },
      { key: "audience", label: "Audience", type: "enum", options: AUDIENCES, required: true },
    ],
    actions: [
      { key: "send", label: "Send now", when: ["draft", "failed"], tone: "primary", confirm: "Send this notification now? Everyone in the audience gets it. This can't be undone." },
      { key: "cancel", label: "Cancel", when: ["draft"] },
    ],
    deletable: true,
  },
  certificates: {
    table: "certificates",
    title: "Certificates",
    singular: "certificate",
    description: "Certificates learners have earned. Correct the printed name, or revoke one: the public verify page then shows it as revoked.",
    searchColumns: ["certificate_number", "recipient_name", "title"],
    statusColumn: "status",
    statuses: ["issued", "revoked"],
    sortable: ["issued_at", "created_at", "status", "score"],
    defaultSort: { key: "issued_at", dir: "desc" },
    userColumns: ["user_id", "revoked_by"],
    update: [
      { key: "recipient_name", label: "Name printed on certificate", type: "text", required: true, max: 120 },
      { key: "title", label: "Title", type: "text", required: true, max: 200 },
    ],
    actions: [
      { key: "revoke", label: "Revoke", when: ["issued"], tone: "danger", confirm: "Revoke this certificate? Its verify page will show it as revoked." },
      { key: "reinstate", label: "Reinstate", when: ["revoked"] },
    ],
  },
  questionBank: {
    table: "practice_questions",
    title: "Question bank",
    singular: "question",
    description: "Every practice question. Fix wording, options or the answer key here; drafts are hidden from learners.",
    searchColumns: ["question", "topic", "chapter_title", "difficulty"],
    statusColumn: "status",
    statuses: ["published", "draft"],
    sortable: ["chapter_number", "created_at", "updated_at", "difficulty"],
    defaultSort: { key: "chapter_number", dir: "asc" },
    update: [
      { key: "question", label: "Question", type: "textarea", required: true, max: 4000 },
      { key: "options", label: "Options (JSON list)", type: "json", required: true, hint: 'For example ["first", "second", "third", "fourth"].' },
      { key: "correct_answer", label: "Correct option (0 = first)", type: "number", required: true },
      { key: "explanation", label: "Explanation", type: "textarea", max: 4000 },
      { key: "difficulty", label: "Difficulty", type: "enum", options: ["easy", "medium", "difficult"], required: true },
      { key: "topic", label: "Topic", type: "text", max: 200 },
      { key: "status", label: "Status", type: "enum", options: ["published", "draft"], required: true },
    ],
  },
  quantumLab: {
    table: "quantum_lab_activity",
    title: "Quantum Lab activity",
    singular: "run",
    description: "Circuit runs from the web and phone lab. Read-only.",
    searchColumns: ["activity_type", "backend", "source_page", "status"],
    statusColumn: "status",
    statuses: ["completed", "failed"],
    sortable: ["created_at", "qubits", "gate_count", "circuit_depth", "shots"],
    defaultSort: { key: "created_at", dir: "desc" },
    userColumns: ["user_id"],
    omitFromList: ["circuit", "gates", "metadata", "measurement_result"],
  },
  aiTutor: {
    table: "ai_conversations",
    title: "AI Tutor conversations",
    singular: "conversation",
    description: "Conversation records (titles and context only; message text stays private). Read-only.",
    searchColumns: ["title", "context_type"],
    sortable: ["created_at", "updated_at"],
    defaultSort: { key: "updated_at", dir: "desc" },
    userColumns: ["user_id"],
    omitFromList: ["context"],
  },
} as const satisfies Record<string, ResourceDef>;

export type ResourceKey = keyof typeof ADMIN_RESOURCES;

export function getResource(key: string): ResourceDef | null {
  return Object.prototype.hasOwnProperty.call(ADMIN_RESOURCES, key) ? (ADMIN_RESOURCES as Record<string, ResourceDef>)[key] : null;
}

/**
 * Checks a write against the declared fields. Returns the clean payload,
 * or an error message for the admin. Unknown keys are ignored, never
 * written.
 */
export function validateFields(
  fields: readonly ResourceField[],
  input: Record<string, unknown>,
  { partial }: { partial: boolean },
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (!(f.key in input)) {
      if (!partial && f.required) return { ok: false, error: `${f.label} is required.` };
      continue;
    }
    let v = input[f.key];
    if (f.type === "text" || f.type === "textarea" || f.type === "enum") {
      if (v === null || v === undefined) v = "";
      if (typeof v !== "string") return { ok: false, error: `${f.label} must be text.` };
      v = f.type === "textarea" ? v.trim() : v.trim().replace(/\s+/g, " ");
      const s = v as string;
      if (f.required && !s) return { ok: false, error: `${f.label} is required.` };
      if (f.max && s.length > f.max) return { ok: false, error: `${f.label} can be at most ${f.max} characters.` };
      if (f.type === "enum" && s && !f.options?.includes(s)) return { ok: false, error: `${f.label} must be one of: ${f.options?.join(", ")}.` };
      out[f.key] = s || null;
    } else if (f.type === "number") {
      const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
      if (!Number.isFinite(n)) {
        if (f.required) return { ok: false, error: `${f.label} must be a number.` };
        out[f.key] = null;
      } else out[f.key] = n;
    } else if (f.type === "json") {
      let parsed = v;
      if (typeof v === "string") {
        try { parsed = JSON.parse(v); } catch { return { ok: false, error: `${f.label} isn't valid JSON.` }; }
      }
      if (f.required && (parsed === null || parsed === undefined)) return { ok: false, error: `${f.label} is required.` };
      out[f.key] = parsed;
    }
  }
  return { ok: true, value: out };
}
