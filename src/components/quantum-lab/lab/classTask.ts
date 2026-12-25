import { callApi } from "@/components/ui/useApi";
import type { LearnerTask } from "@/lib/quantum/class-tasks";
import type { Challenge, ChallengeResult } from "@/lib/quantum/challenges";
import type { CircuitDocument } from "@/lib/quantum/types";
import { signInPath } from "@/lib/return-to";

const url = (id: string) => `/api/classes/tasks/${encodeURIComponent(id)}`;

/** A task from a class, ready for challenge mode. Null: gone to sign in first. */
export async function openClassTask(id: string): Promise<{ className: string; challenge: Challenge } | null> {
  const response = await fetch(url(id), { cache: "no-store" }).catch(() => null);
  if (response?.status === 401) {
    window.location.assign(signInPath(`/quantum-lab?task=${id}`));
    return null;
  }
  const data = (await response?.json().catch(() => null)) as { className: string; task: LearnerTask; error?: string } | null;
  if (!response?.ok || !data) throw new Error(data?.error || "Couldn't open this task. Please try again.");
  return {
    className: data.className,
    // The answer stays on the server, which does the checking.
    challenge: { ...data.task, solution: data.task.solution ?? [], check: { kind: "state", reference: [] } },
  };
}

export async function checkClassTask(id: string, document: CircuitDocument): Promise<ChallengeResult & { explanation?: string }> {
  const { result, explanation } = await callApi<{ result: ChallengeResult; explanation?: string }>(url(id), "POST", { document });
  return { ...result, explanation };
}
