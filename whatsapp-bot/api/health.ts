// Quick check that the bot is deployed and configured. Shows no secrets.
const NEEDED = [
  "DATABASE_URL",
  "META_ACCESS_TOKEN",
  "META_PHONE_NUMBER_ID",
  "META_APP_SECRET",
  "META_VERIFY_TOKEN",
  "BOSS_WHATSAPP",
  "ASSISTANT_WHATSAPP",
  "MCP_KEY",
];

export function GET(): Response {
  const missing = NEEDED.filter((name) => !process.env[name]);
  return Response.json({
    ok: missing.length === 0,
    missing,
    timezone: process.env.BOT_TIMEZONE || "Africa/Lagos",
    reminder_template: process.env.META_REMINDER_TEMPLATE || null,
  });
}
