import { redirect } from "next/navigation";

// "Practice questions" and "Question bank" were two pages over the same table.
export default function Page() {
  redirect("/admin/question-bank");
}
