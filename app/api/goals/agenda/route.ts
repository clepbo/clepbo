import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { getGoals } from "@/lib/goals";
import { agenda, agendaText, lagosToday } from "@/lib/goals-shared";

export const dynamic = "force-dynamic";

/* The day's agenda as text or JSON. Signed-in only.
   ?date=YYYY-MM-DD   another day (default: today in Lagos)
   ?format=json       structured output (default: plain text) */

export async function GET(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const url = new URL(req.url);
  const asked = url.searchParams.get("date");
  const day = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : lagosToday();
  const a = agenda(await getGoals(), day);
  const site = process.env.SITE_URL ?? "https://israeloni.vercel.app";
  if (url.searchParams.get("format") === "json") return NextResponse.json({ ...a, text: agendaText(a, site) });
  return new NextResponse(agendaText(a, site), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
