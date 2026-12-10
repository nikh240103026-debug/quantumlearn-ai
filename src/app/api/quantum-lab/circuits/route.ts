import { NextResponse } from "next/server";

import { ApiFailure, readBody, textField, withUser } from "@/lib/api-route";
import { isMissingTableError } from "@/lib/supabase-errors";
import { LAB_STORAGE_MISSING, readCircuitDocument } from "@/lib/quantum/lab-storage";

export const dynamic = "force-dynamic";

/** List the signed-in user's saved circuits (metadata only). */
export async function GET() {
  return withUser("lab-circuits-list", async ({ supabase, user }) => {
    const { data, error } = await supabase
      .from("quantum_lab_circuits")
      .select("id, name, description, qubits, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(200);

    if (error) {
      if (isMissingTableError(error)) return NextResponse.json(LAB_STORAGE_MISSING, { status: 503 });
      throw error;
    }

    return { circuits: data ?? [] };
  }, { allowDuringMaintenance: true });
}

/** Save a new circuit: { name, description?, document }. */
export async function POST(request: Request) {
  return withUser("lab-circuits-create", async ({ supabase, user }) => {
    const body = await readBody(request);
    const name = textField(body.name, "Name", 120);
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : null;
    const document = readCircuitDocument(body.document);

    const { data, error } = await supabase
      .from("quantum_lab_circuits")
      .insert({ user_id: user.id, name, description, qubits: document.qubits, document: { ...document, name } })
      .select("id, name, description, qubits, updated_at")
      .single();

    if (error) {
      if (isMissingTableError(error)) return NextResponse.json(LAB_STORAGE_MISSING, { status: 503 });
      if (typeof error.message === "string" && error.message.includes("up to 200 circuits")) {
        throw new ApiFailure(error.message, 409);
      }
      throw error;
    }

    return NextResponse.json({ circuit: data }, { status: 201 });
  });
}
