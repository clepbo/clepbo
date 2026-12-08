import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { getGoals, isGoalsDoc, saveGoals } from "@/lib/goals";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAuthed())) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  return NextResponse.json(await getGoals());
}

export async function PUT(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!isGoalsDoc(body)) return NextResponse.json({ error: "That isn't a goals document." }, { status: 400 });
  try {
    return NextResponse.json(await saveGoals(body));
  } catch (err) {
    console.error("goals save failed:", err);
    return NextResponse.json({ error: "Saving failed. Check BLOB_READ_WRITE_TOKEN is set on this deployment." }, { status: 500 });
  }
}
