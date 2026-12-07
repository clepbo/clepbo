// Twilio delivery status callback: updates reminders to delivered / read / failed.
import { config } from "../lib/config.js";
import { sql, type Reminder } from "../lib/db.js";
import { alertAssistant } from "../lib/reminders.js";
import { verifyTwilioSignature } from "../lib/twilio.js";

const RANK: Record<string, number> = { sent: 1, delivered: 2, read: 3 };

const EXPLAIN: Record<string, string> = {
  "63016":
    "WhatsApp blocked it because the 24-hour window was closed (they have not messaged the bot in the last 24 hours). Set up an approved reminder template to fix this for good.",
  "63003": "The number is not on WhatsApp, or it is wrong.",
  "63015": "The sandbox only reaches people who have sent it the join code in the last 72 hours.",
};

export async function POST(request: Request): Promise<Response> {
  const params = new URLSearchParams(await request.text());
  if (!verifyTwilioSignature(`${config.publicBaseUrl}/api/twilio-status`, params, request.headers.get("x-twilio-signature"))) {
    return new Response("Invalid signature", { status: 403 });
  }
  const sid = params.get("MessageSid");
  const status = params.get("MessageStatus");
  if (!sid || !status) return new Response(null, { status: 204 });

  const db = sql();
  if (status === "failed" || status === "undelivered") {
    const code = params.get("ErrorCode") || "";
    const error = EXPLAIN[code] ?? `WhatsApp reported "${status}"${code ? ` (error ${code})` : ""}.`;
    const rows = (await db`UPDATE reminders SET status = 'failed', error = ${error}
      WHERE twilio_sid = ${sid} AND status <> 'failed' RETURNING *`) as Reminder[];
    if (rows.length) await alertAssistant(rows[0], error);
  } else if (status in RANK && status !== "sent") {
    // Callbacks can arrive out of order; only move forward (sent -> delivered -> read).
    const lower = Object.keys(RANK).filter((s) => RANK[s] < RANK[status]);
    await db`UPDATE reminders SET status = ${status} WHERE twilio_sid = ${sid} AND status = ANY(${lower})`;
  }
  return new Response(null, { status: 204 });
}
