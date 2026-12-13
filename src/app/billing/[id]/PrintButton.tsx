"use client";

import { secondary } from "@/components/ui/Plain";

export function PrintButton() {
  return <button type="button" className={`${secondary} print:hidden`} onClick={() => window.print()}>Print</button>;
}
