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
  /** Permanent System User access token from Meta Business Settings. */
  get metaAccessToken() {
    return required("META_ACCESS_TOKEN");
  },
  /** "Phone number ID" from WhatsApp → API Setup (not the phone number itself). */
  get metaPhoneNumberId() {
    return required("META_PHONE_NUMBER_ID");
  },
  /** App secret (App settings → Basic); used to check that webhooks really come from Meta. */
  get metaAppSecret() {
    return required("META_APP_SECRET");
  },
  /** Any secret string; Meta sends it back once when you register the webhook. */
  get metaVerifyToken() {
    return required("META_VERIFY_TOKEN");
  },
  get graphVersion() {
    return process.env.META_GRAPH_VERSION || "v24.0";
  },
  /** Optional approved Utility template name with one body variable {{1}} for the reminder text. */
  get reminderTemplate() {
    return process.env.META_REMINDER_TEMPLATE || "";
  },
  get templateLanguage() {
    return process.env.META_TEMPLATE_LANGUAGE || "en";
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
