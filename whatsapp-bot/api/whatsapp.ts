// Meta WhatsApp webhook: https://<bot>/api/whatsapp
// GET  = one-time verification when you register the webhook in the Meta app.
// POST = incoming messages and delivery receipts.
import { timingSafeEqual } from "node:crypto";
import { waitUntil } from "@vercel/functions";
import { config, normalizePhone } from "../lib/config.js";
import { handleAssistantMessage } from "../lib/agent.js";
import { sql, type Reminder } from "../lib/db.js";
import { alertAssistant } from "../lib/reminders.js";
import { explainMetaError, recordInbound, sendWhatsApp, verifyMetaSignature } from "../lib/whatsapp.js";

interface InboundMessage {
  from: string;
  id: string;
  type: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
}

interface StatusUpdate {
  id: string;
  status: "sent" | "delivered" | "read" | "failed" | string;
  errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[];
}

interface WebhookBody {
  entry?: { changes?: { value?: { messages?: InboundMessage[]; statuses?: StatusUpdate[] } }[] }[];
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function GET(request: Request): Response {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") || "";
  const challenge = url.searchParams.get("hub.challenge") || "";
  if (mode === "subscribe" && same(token, config.metaVerifyToken)) {
    return new Response(challenge, { headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();
  if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"))) {
    console.warn(
      request.headers.get("x-hub-signature-256")
        ? "Rejected a webhook whose signature does not match META_APP_SECRET. If this repeats, META_APP_SECRET is probably wrong (App settings → Basic → App secret)."
        : "Rejected a webhook with no signature.",
    );
    return new Response("Invalid signature", { status: 403 });
  }
  const body = JSON.parse(raw) as WebhookBody;
  console.log("webhook", JSON.stringify(body.entry?.map((e) => e.changes?.map((c) => ({
    messages: c.value?.messages?.length ?? 0,
    statuses: c.value?.statuses?.map((st) => `${st.status}${st.errors?.[0]?.code ? `:${st.errors[0].code}` : ""}`),
  })))));
  const work: Promise<unknown>[] = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const message of change.value?.messages ?? []) work.push(handleMessage(message));
      for (const status of change.value?.statuses ?? []) work.push(handleStatus(status));
    }
  }
  // Answer Meta at once (it retries slow webhooks) and finish the work afterwards.
  waitUntil(Promise.allSettled(work).then((results) => {
    for (const r of results) if (r.status === "rejected") console.error("Webhook work failed", r.reason);
  }));
  return new Response("OK");
}

function messageText(message: InboundMessage): string {
  return (
    message.text?.body ||
    message.button?.text ||
    message.interactive?.button_reply?.title ||
    message.interactive?.list_reply?.title ||
    ""
  ).trim();
}

async function handleMessage(message: InboundMessage) {
  // Meta can deliver the same webhook more than once; act on each message only once.
  const fresh = (await sql()`INSERT INTO inbound_seen (id) VALUES (${message.id}) ON CONFLICT DO NOTHING RETURNING id`) as { id: string }[];
  if (!fresh.length) return;

  const from = normalizePhone(message.from);
  const text = messageText(message);
  // Any message opens that person's 24-hour window for free-form messages.
  await recordInbound(from);

  if (from === config.assistantNumber) {
    let reply: string;
    try {
      reply = text
        ? await handleAssistantMessage(text)
        : "I can only read text messages for now. Tell me what to remind and when.";
    } catch (error) {
      console.error("Assistant message failed", error);
      reply = "Sorry, something went wrong on my side, and nothing was scheduled. Please try again in a minute.";
    }
    await sendWhatsApp(config.assistantNumber, reply);
  } else if (from === config.bossNumber) {
    const forwarded = text || `(sent ${message.type === "unsupported" ? "a message" : `a ${message.type}`})`;
    await sendWhatsApp(config.assistantNumber, `💬 ${config.bossName} replied to the bot:\n\n${forwarded}`);
  }
  // Anyone else is ignored.
}

const RANK: Record<string, number> = { sent: 1, delivered: 2, read: 3 };

async function handleStatus(status: StatusUpdate) {
  const db = sql();
  if (status.status === "failed") {
    const err = status.errors?.[0];
    const error = explainMetaError(
      err?.code,
      `WhatsApp reported the message as failed${err?.code ? ` (error ${err.code}: ${err.error_data?.details || err.title || err.message})` : ""}.`,
    );
    const rows = (await db`UPDATE reminders SET status = 'failed', error = ${error}
      WHERE wa_message_id = ${status.id} AND status <> 'failed' RETURNING *`) as Reminder[];
    if (rows.length) await alertAssistant(rows[0], error);
  } else if (status.status in RANK && status.status !== "sent") {
    // Receipts can arrive out of order; only move forward (sent -> delivered -> read).
    const lower = Object.keys(RANK).filter((s) => RANK[s] < RANK[status.status]);
    await db`UPDATE reminders SET status = ${status.status} WHERE wa_message_id = ${status.id} AND status = ANY(${lower})`;
  }
}
