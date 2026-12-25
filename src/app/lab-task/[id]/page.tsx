import { redirect } from "next/navigation";

export const metadata = { robots: { index: false } };

/**
 * The address of a class's lab task. It has its own path because the phone app
 * opens its own Lab for /quantum-lab links, and sends paths it doesn't know here.
 */
export default async function LabTaskPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/quantum-lab?task=${encodeURIComponent((await params).id)}`);
}
