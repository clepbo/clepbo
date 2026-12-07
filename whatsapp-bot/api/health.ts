// Quick check that the bot is deployed and configured. Shows no secrets.
const NEEDED = [
  "DATABASE_URL",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_WHATSAPP_FROM",
  "BOSS_WHATSAPP",
  "ASSISTANT_WHATSAPP",
  "MCP_KEY",
  "PUBLIC_BASE_URL",
];

export function GET(): Response {
  const missing = NEEDED.filter((name) => !process.env[name]);
  return Response.json({
    ok: missing.length === 0,
    missing,
    timezone: process.env.BOT_TIMEZONE || "Africa/Lagos",
    reminder_template: Boolean(process.env.TWILIO_REMINDER_TEMPLATE_SID),
  });
}
