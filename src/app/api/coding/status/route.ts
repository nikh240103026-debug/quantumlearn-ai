import { withUser } from "@/lib/api-route";
import { getRunnerStatus } from "@/lib/coding-engine-server";

export const dynamic = "force-dynamic";

/*
 * Is the Python engine awake, and can it run code? Pages that have a Run
 * button call this when they open: asking also wakes the sleeping engine,
 * so it is usually ready by the first run.
 */
export function GET() {
  return withUser("coding status", () => getRunnerStatus(), {
    allowDuringMaintenance: true,
    allowAnyAge: true,
    allowSingleFactor: true,
  });
}
