import { withUser } from "@/lib/api-route";
import { loadAccount } from "@/lib/account/load";

export const dynamic = "force-dynamic";

// GET: everything the account centre shows about me.
export async function GET() {
  return withUser("ACCOUNT_OVERVIEW", (context) => loadAccount(context), {
    allowAnyAge: true,
    allowDuringMaintenance: true,
  });
}
