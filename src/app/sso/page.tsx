import { notFound } from "next/navigation";

import { AuthShell } from "@/components/auth/AuthShell";
import { SSO_ENABLED } from "@/lib/sso";

import { SsoForm } from "./SsoForm";

export const metadata = { title: "College sign-in", robots: { index: false } };

export default function SsoPage() {
  if (!SSO_ENABLED) notFound();
  return (
    <AuthShell variant="signin">
      <SsoForm />
    </AuthShell>
  );
}
