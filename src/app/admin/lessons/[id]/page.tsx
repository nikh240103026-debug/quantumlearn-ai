import { redirect } from "next/navigation";

// Old detail/edit links open the editor on the list page.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/admin/lessons?edit=${encodeURIComponent(id)}`);
}
