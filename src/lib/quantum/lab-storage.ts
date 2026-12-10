import "server-only";

import { ApiFailure } from "@/lib/api-route";
import { parseDocument } from "@/lib/quantum/circuit";

export const LAB_STORAGE_MISSING = {
  error: "Saving to your account isn't set up yet. Use Download instead.",
  unavailable: true,
};

const MAX_DOCUMENT_BYTES = 200_000;

/** Validate an untrusted circuit document from a request body. */
export function readCircuitDocument(raw: unknown) {
  if (JSON.stringify(raw ?? null).length > MAX_DOCUMENT_BYTES) {
    throw new ApiFailure("This circuit is too large to save.", 413);
  }

  try {
    return parseDocument(raw);
  } catch (error) {
    throw new ApiFailure(error instanceof Error ? error.message : "Invalid circuit.", 400);
  }
}
