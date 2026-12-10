import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/AuthShell";

import { TwoFactorForm } from "./TwoFactorForm";

export const metadata: Metadata = {
  title: "Two-factor sign-in",
  robots: { index: false },
};

export default function TwoFactorPage() {
  return (
    <AuthShell variant="account">
      <TwoFactorForm />
    </AuthShell>
  );
}
