// Talks to Meta's WhatsApp Cloud API directly (no middleman).
import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { sql } from "./db.js";

const WINDOW_MS = 24 * 60 * 60 * 1000;
const WINDOW_MARGIN_MS = 5 * 60 * 1000;

/** Plain-language explanations for Meta error codes people actually hit. */
export const META_ERRORS: Record<number, string> = {
  131047:
    "WhatsApp blocked it because the 24-hour window was closed (they have not messaged the bot in the last 24 hours). Set META_REMINDER_TEMPLATE to an approved template to fix this for good.",
  131030:
    "Meta's test number only sends to numbers added under 'To' in the WhatsApp API Setup page. Add this number there first.",
  131026: "The message could not be delivered: the number may not be on WhatsApp, or they have not accepted WhatsApp's latest terms.",
  131049: "Meta held the message back to protect the recipient's experience. Try again later.",
  131056: "Too many messages to the same person in a short time. Try again in a minute.",
  132000: "The reminder template's variables do not match the template. Check META_REMINDER_TEMPLATE.",
  132001: "The reminder template does not exist or is not approved yet in this language. Check META_REMINDER_TEMPLATE and META_TEMPLATE_LANGUAGE.",
  190: "Meta rejected the access token (expired or wrong). Create a permanent System User token and update META_ACCESS_TOKEN.",
  100: "Meta rejected the request settings. Check META_PHONE_NUMBER_ID.",
  133010: "The bot's phone number is not registered with the WhatsApp Cloud API yet.",
};

export function explainMetaError(code: number | undefined, fallback: string): string {
  return (code !== undefined && META_ERRORS[code]) || fallback;
}

export class WhatsAppError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
  ) {
    super(message);
  }
  /** Client errors (other than rate limits) fail the same way if retried. */
  get permanent() {
    const rateLimited = this.status === 429 || this.code === 131056 || this.code === 130429 || this.code === 80007;
    return this.status >= 400 && this.status < 500 && !rateLimited;
  }
}

export interface SendResult {
  id: string;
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

/** Template variables cannot contain newlines, tabs or more than four spaces in a row. */
function templateSafe(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 1000);
}

/** Sends a WhatsApp message, using the reminder template when the 24-hour window is closed. */
export async function sendWhatsApp(to: string, body: string, templateText = body): Promise<SendResult> {
  const recipient = to.replace(/^\+/, "");
  let payload: Record<string, unknown>;
  let usedTemplate = false;

  if (config.reminderTemplate && !(await isWindowOpen(to))) {
    usedTemplate = true;
    payload = {
      messaging_product: "whatsapp",
      to: recipient,
      type: "template",
      template: {
        name: config.reminderTemplate,
        language: { code: config.templateLanguage },
        components: [{ type: "body", parameters: [{ type: "text", text: templateSafe(templateText) }] }],
      },
    };
  } else {
    payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "text",
      text: { body: body.slice(0, 4096), preview_url: false },
    };
  }

  const response = await fetch(
    `https://graph.facebook.com/${config.graphVersion}/${config.metaPhoneNumberId}/messages`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${config.metaAccessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const data = (await response.json().catch(() => ({}))) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number; error_data?: { details?: string } };
  };
  const id = data.messages?.[0]?.id;
  if (!response.ok || !id) {
    const code = data.error?.code;
    const raw = data.error?.error_data?.details || data.error?.message || response.statusText;
    const hint = code !== undefined ? META_ERRORS[code] : undefined;
    throw new WhatsAppError(
      `WhatsApp refused the message: ${raw}${code ? ` (code ${code})` : ""}${hint ? `. ${hint}` : ""}`,
      response.status,
      code,
    );
  }
  return { id, usedTemplate };
}

/** Checks Meta's X-Hub-Signature-256 header: "sha256=" + HMAC-SHA256 of the raw body with the app secret. */
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret = config.metaAppSecret): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(header.slice("sha256=".length));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Asks Meta about the configured phone number, to confirm the ID and token work together. */
export async function checkMetaSetup(): Promise<Record<string, unknown>> {
  try {
    const response = await fetch(
      `https://graph.facebook.com/${config.graphVersion}/${config.metaPhoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status`,
      { headers: { Authorization: `Bearer ${config.metaAccessToken}` } },
    );
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & {
      error?: { message?: string; code?: number };
    };
    if (!response.ok || data.error) {
      const code = data.error?.code;
      const advice =
        code === 190
          ? "The access token is expired or wrong. Make a new one (ideally a permanent System User token) and update META_ACCESS_TOKEN."
          : code === 100
            ? "Meta cannot find that Phone number ID with this token. On WhatsApp → API Setup, copy the value labelled 'Phone number ID' (not the 'WhatsApp Business Account ID'). If it is right, the token's System User needs the WhatsApp account assigned with full control, and the token needs whatsapp_business_messaging."
            : undefined;
      return { ok: false, meta_error: data.error?.message ?? response.statusText, code, ...(advice ? { advice } : {}) };
    }
    if (!data.display_phone_number) {
      return {
        ok: false,
        advice:
          "META_PHONE_NUMBER_ID points to something that is not a WhatsApp phone number (probably the App ID or the WhatsApp Business Account ID). On WhatsApp → API Setup, copy the value labelled 'Phone number ID', just under the 'From' number.",
      };
    }
    return { ok: true, bot_number: data.display_phone_number, display_name: data.verified_name, quality: data.quality_rating };
  } catch (error) {
    return { ok: false, meta_error: error instanceof Error ? error.message : String(error) };
  }
}
