export type DashboardNotificationType =
  | "question_answered"
  | "comment_reply"
  | "achievement"
  | "course_completion"
  | "practice_result"
  | "new_challenge"
  | "system"
  | "security";

export interface DashboardNotification {
  id: string;
  title: string;
  message: string;
  type: DashboardNotificationType;
  read: boolean;
  createdAt: string;
  href: string | null;
}

export interface DashboardSavedContent {
  id: string;
  title: string;
  description: string | null;
  href: string;
  type: "resource" | "lesson";
  savedAt: string;
}

// A circuit saved in Quantum Lab (quantum_lab_circuits).
export interface DashboardLabCircuit {
  id: string;
  name: string;
  description: string | null;
  qubits: number;
  updatedAt: string;
}
