// All settings come from environment variables set on the Vercel project.

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const config = {
  get timezone() {
    return process.env.BOT_TIMEZONE || "Africa/Lagos";
  },
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get twilioAccountSid() {
    return required("TWILIO_ACCOUNT_SID");
  },
  get twilioAuthToken() {
    return required("TWILIO_AUTH_TOKEN");
  },
  /** The bot's WhatsApp number in E.164, e.g. +14155238886 (the Twilio sandbox). */
  get twilioFrom() {
    return normalizePhone(required("TWILIO_WHATSAPP_FROM"));
  },
  /** Optional approved template (Content SID, HX...) with one variable {{1}} for the reminder text. */
  get reminderTemplateSid() {
    return process.env.TWILIO_REMINDER_TEMPLATE_SID || "";
  },
  get bossNumber() {
    return normalizePhone(required("BOSS_WHATSAPP"));
  },
  get bossName() {
    return process.env.BOSS_NAME || "Boss";
  },
  /** The assistant's own WhatsApp number: the only number allowed to give the bot commands. */
  get assistantNumber() {
    return normalizePhone(required("ASSISTANT_WHATSAPP"));
  },
  get assistantName() {
    return process.env.ASSISTANT_NAME || "Assistant";
  },
  /** Secret that protects the claude.ai connector URL. */
  get mcpKey() {
    return required("MCP_KEY");
  },
  /** Public base URL of this deployment, exactly as configured in Twilio, e.g. https://my-bot.vercel.app */
  get publicBaseUrl() {
    return required("PUBLIC_BASE_URL").replace(/\/+$/, "");
  },
  get model() {
    return process.env.BOT_MODEL || "anthropic/claude-haiku-5.5";
  },
};

/**
 * Normalises a phone number to E.164. Local numbers with a leading 0 (e.g. Nigerian "0803 123 4567")
 * get the default country code (DEFAULT_COUNTRY_CODE, 234 unless set).
 */
export function normalizePhone(input: string): string {
  const trimmed = input.trim().replace(/^whatsapp:/i, "");
  let digits = trimmed.replace(/[^\d]/g, "");
  if (trimmed.startsWith("00")) digits = digits.slice(2);
  else if (!trimmed.startsWith("+") && digits.startsWith("0")) {
    digits = (process.env.DEFAULT_COUNTRY_CODE || "234") + digits.slice(1);
  }
  if (digits.length < 8 || digits.length > 15) {
    throw new Error(`"${input}" is not a valid international phone number (use the +country code format)`);
  }
  return `+${digits}`;
}
