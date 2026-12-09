import { withUser } from "@/lib/api-route";
import { getProgressReport } from "@/lib/progress-report";

export const dynamic = "force-dynamic";

export async function GET() {
  return withUser("PROGRESS_REPORT", getProgressReport, { allowDuringMaintenance: true });
}
