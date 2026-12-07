import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { sql } from "./db.js";

const WINDOW_MS = 24 * 60 * 60 * 1000;
const WINDOW_MARGIN_MS = 5 * 60 * 1000;

export class TwilioError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
  ) {
    super(message);
  }
  /** 4xx errors other than rate limits will fail the same way if retried. */
  get permanent() {
    return this.status >= 400 && this.status < 500 && this.status !== 429;
  }
}

const HINTS: Record<number, string> = {
  21654:
    "WhatsApp's 24-hour window with this person is closed, so only an approved template can reach them. They need to send any message to the bot first (on the sandbox, the join code), or set TWILIO_REMINDER_TEMPLATE_SID",
  63015: "On the Twilio sandbox, the recipient must first send the join code to the sandbox number",
  21211: "The phone number is not valid",
  20003: "Twilio rejected the Account SID or Auth Token; check them in Vercel",
};

export interface SendResult {
  sid: string;
  usedTemplate: boolean;
}

/**
 * WhatsApp only allows free-form messages within 24 hours of the person's last message.
 * Outside that window a pre-approved template is required.
 */
export async function isWindowOpen(phone: string): Promise<boolean> {
  const rows = (await sql()`SELECT last_inbound_at FROM contacts_seen WHERE phone = ${phone}`) as {
    last_inbound_at: Date;
  }[];
  if (!rows.length) return false;
  return Date.now() - new Date(rows[0].last_inbound_at).getTime() < WINDOW_MS - WINDOW_MARGIN_MS;
}

export async function recordInbound(phone: string): Promise<void> {
  await sql()`INSERT INTO contacts_seen (phone, last_inbound_at) VALUES (${phone}, now())
    ON CONFLICT (phone) DO UPDATE SET last_inbound_at = now()`;
}

/** Sends a WhatsApp message, falling back to the reminder template when the 24-hour window is closed. */
export async function sendWhatsApp(to: string, body: string, templateText = body): Promise<SendResult> {
  const params = new URLSearchParams({
    From: `whatsapp:${config.twilioFrom}`,
    To: `whatsapp:${to}`,
    StatusCallback: `${config.publicBaseUrl}/api/twilio-status`,
  });

  let usedTemplate = false;
  if (config.reminderTemplateSid && !(await isWindowOpen(to))) {
    params.set("ContentSid", config.reminderTemplateSid);
    // WhatsApp template variables cannot contain newlines or tabs.
    params.set("ContentVariables", JSON.stringify({ 1: templateText.replace(/\s+/g, " ").trim().slice(0, 1000) }));
    usedTemplate = true;
  } else {
    params.set("Body", body.slice(0, 1600));
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${config.twilioAccountSid}/Messages.json`;
  const auth = Buffer.from(`${config.twilioAccountSid}:${config.twilioAuthToken}`).toString("base64");
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  const data = (await response.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
  if (!response.ok || !data.sid) {
    const hint = data.code ? HINTS[data.code] : undefined;
    throw new TwilioError(
      `Twilio refused the message: ${data.message ?? response.statusText}${data.code ? ` (code ${data.code})` : ""}${hint ? `. ${hint}` : ""}`,
      response.status,
      data.code,
    );
  }
  return { sid: data.sid, usedTemplate };
}

/** Checks the X-Twilio-Signature header (HMAC-SHA1 of the URL and the sorted POST parameters). */
export function verifyTwilioSignature(
  url: string,
  params: URLSearchParams,
  signature: string | null,
  authToken = config.twilioAuthToken,
): boolean {
  if (!signature) return false;
  const keys = [...new Set(params.keys())].sort();
  let data = url;
  for (const key of keys) for (const value of params.getAll(key)) data += key + value;
  const expected = createHmac("sha1", authToken).update(data, "utf8").digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function emptyTwiml(): Response {
  return new Response("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Response></Response>", {
    headers: { "Content-Type": "text/xml" },
  });
}
