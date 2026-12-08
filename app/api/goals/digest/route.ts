import { NextResponse } from "next/server";
import { put, list } from "@vercel/blob";
import { isAuthed } from "@/lib/auth";
import { getContentFresh } from "@/lib/content";
import { getGoals } from "@/lib/goals";
import { agenda, agendaText, fmt, lagosToday } from "@/lib/goals-shared";
import { sendToOwner } from "@/lib/mail";

export const dynamic = "force-dynamic";

/* The daily agenda email.

   Vercel runs this every morning (the `goals-daily-email` schedule in
   vercel.json). It emails the day's agenda to the site owner — only
   if something is due, in progress, overdue or it's payday.

   Who can trigger it:
   - Vercel's scheduler. If CRON_SECRET is set, the request must carry it.
   - You, signed in, with ?force=1 (the "Email me today's agenda" button).

   What keeps it safe without a secret: it only ever writes to your own
   address, sends at most once per Lagos day, and returns nothing about
   the agenda itself. */

const site = () => process.env.SITE_URL ?? "https://israeloni.vercel.app";

async function alreadySent(day: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return false;
  const { blobs } = await list({ prefix: `goals/digest/${day}`, limit: 1 });
  return blobs.length > 0;
}

async function markSent(day: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return;
  await put(`goals/digest/${day}.txt`, "sent", { access: "public", contentType: "text/plain", addRandomSuffix: true });
}

async function run(req: Request) {
  const url = new URL(req.url);
  const force = url.searchParams.get("force") === "1";
  const signedIn = await isAuthed();
  const secret = process.env.CRON_SECRET;
  if (force && !signedIn) return NextResponse.json({ error: "Sign in to send a test." }, { status: 401 });
  if (!signedIn && secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }

  const day = lagosToday();
  const a = agenda(await getGoals(), day);
  if (!force) {
    if (a.empty) return NextResponse.json({ sent: false, reason: "nothing scheduled" });
    if (await alreadySent(day)) return NextResponse.json({ sent: false, reason: "already sent today" });
  }
  try {
    const count = a.due.length + a.active.length + a.overdue.length;
    const subject = a.empty ? `Goals: nothing scheduled for ${fmt(day, true)}`
      : `Goals for ${fmt(day, true)}: ${a.due.length ? `${a.due.length} due` : `${count} to work on`}${a.overdue.length ? `, ${a.overdue.length} overdue` : ""}${a.savings.length ? ", payday savings" : ""}`;
    const { to, via } = await sendToOwner(await getContentFresh(), subject, agendaText(a, site()), site());
    if (!force) await markSent(day);
    return NextResponse.json({ sent: true, via, ...(signedIn ? { to } : {}) });
  } catch (err) {
    console.error("goals digest failed:", err);
    return NextResponse.json({ sent: false, error: err instanceof Error ? err.message : "Sending failed." }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
