import { notFound } from "next/navigation";

import { PlainPage } from "@/components/ui/Plain";
import { SSO_ENABLED } from "@/lib/sso";

import { SsoForm } from "./SsoForm";

export const metadata = { title: "College sign-in", robots: { index: false } };

export default function SsoPage() {
  if (!SSO_ENABLED) notFound();
  return (
    <PlainPage title="College sign-in" intro="Use the login your college or company gave you.">
      <SsoForm />
    </PlainPage>
  );
}
