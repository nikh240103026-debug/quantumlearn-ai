"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      className="ql-no-print inline-flex items-center gap-2 rounded-xl bg-white/[.07] px-4 py-2.5 text-sm text-white/80 transition hover:bg-white/[.13]"
      onClick={() => window.print()}
    >
      <Printer size={15} /> Print or save as PDF
    </button>
  );
}
