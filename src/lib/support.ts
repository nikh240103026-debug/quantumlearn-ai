export const SUPPORT_CATEGORIES = [
  ["account", "Account"],
  ["learning", "Lessons and practice"],
  ["payment", "Payment or refund"],
  ["certificate", "Certificate"],
  ["technical", "Something is broken"],
  ["grievance", "Complaint"],
  ["privacy", "Privacy request"],
  ["other", "Something else"],
] as const;

export const SUPPORT_STATUS: Record<string, string> = { open: "Waiting for us", answered: "Answered", closed: "Closed" };
