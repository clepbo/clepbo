import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { getGoals } from "@/lib/goals";
import Tracker from "./Tracker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Goals", robots: { index: false, follow: false } };

export default async function GoalsPage() {
  if (!(await isAuthed())) redirect("/admin/login?next=/goals");
  return <Tracker initial={await getGoals()} />;
}
