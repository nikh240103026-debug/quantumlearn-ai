import { NextResponse } from "next/server";

import { ApiFailure, idField, readBody, textField, withUser } from "@/lib/api-route";
import { isMissingTableError } from "@/lib/supabase-errors";
import { LAB_STORAGE_MISSING, readCircuitDocument } from "@/lib/quantum/lab-storage";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  return withUser("lab-circuit-get", async ({ supabase, user }) => {
    const id = idField((await params).id);
    const { data, error } = await supabase
      .from("quantum_lab_circuits")
      .select("id, name, description, qubits, document, updated_at")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) return NextResponse.json(LAB_STORAGE_MISSING, { status: 503 });
      throw error;
    }
    if (!data) throw new ApiFailure("Not found.", 404);

    return { circuit: data };
  }, { allowDuringMaintenance: true });
}

/** Overwrite a saved circuit: { name?, description?, document? }. */
export async function PUT(request: Request, { params }: Params) {
  return withUser("lab-circuit-update", async ({ supabase, user }) => {
    const id = idField((await params).id);
    const body = await readBody(request);
    const update: Record<string, unknown> = {};

    if (body.name !== undefined) update.name = textField(body.name, "Name", 120);
    if (body.description !== undefined) {
      update.description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : null;
    }
    if (body.document !== undefined) {
      const document = readCircuitDocument(body.document);
      update.document = document;
      update.qubits = document.qubits;
    }
    if (Object.keys(update).length === 0) throw new ApiFailure("Nothing to update.", 400);

    const { data, error } = await supabase
      .from("quantum_lab_circuits")
      .update(update)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id, name, description, qubits, updated_at")
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) return NextResponse.json(LAB_STORAGE_MISSING, { status: 503 });
      throw error;
    }
    if (!data) throw new ApiFailure("Not found.", 404);

    return { circuit: data };
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return withUser("lab-circuit-delete", async ({ supabase, user }) => {
    const id = idField((await params).id);
    const { error, count } = await supabase
      .from("quantum_lab_circuits")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      if (isMissingTableError(error)) return NextResponse.json(LAB_STORAGE_MISSING, { status: 503 });
      throw error;
    }
    if (!count) throw new ApiFailure("Not found.", 404);

    return { ok: true };
  });
}
