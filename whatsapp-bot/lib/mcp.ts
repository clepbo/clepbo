// The custom connector that claude.ai talks to.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { config } from "./config.js";
import { cancelReminder, createReminder, listReminders, sendNow, updateReminder } from "./reminders.js";
import { formatLocal, toLocalString } from "./time.js";
import { checkMetaSetup, isWindowOpen } from "./whatsapp.js";

function ok(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function fail(error: unknown) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }],
  };
}

async function run(action: () => Promise<unknown>) {
  try {
    return ok(await action());
  } catch (error) {
    return fail(error);
  }
}

const recipient = z
  .string()
  .describe('Who receives it: "boss", "me" (the assistant), or an international number like +2348012345678');
const localTime = z
  .string()
  .describe("Local date and time in the bot's timezone (Africa/Lagos by default), formatted YYYY-MM-DD HH:mm");

export function createMcpServer(): McpServer {
  const server = new McpServer(
    { name: "whatsapp-reminders", version: "1.0.0" },
    {
      instructions: [
        "Sends WhatsApp messages and scheduled reminders from the assistant's bot number.",
        'Use "boss" for the boss and "me" for the assistant. Times are local to the bot\'s timezone.',
        "Call get_bot_status first if you need the current local time to work out relative times.",
        "Write reminder text as the boss should read it; the bot prefixes scheduled reminders with \"🔔 Reminder:\".",
      ].join(" "),
    },
  );

  server.registerTool(
    "get_bot_status",
    {
      title: "Bot status and current time",
      description:
        "Current local time and timezone, who 'boss' and 'me' are, and whether the boss's 24-hour WhatsApp window is open (free-form messages only reach her inside it unless a template is configured), and whether the connection to Meta works (with advice if not).",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    () =>
      run(async () => {
        const now = new Date();
        return {
          now: toLocalString(now, config.timezone),
          now_readable: formatLocal(now, config.timezone),
          timezone: config.timezone,
          boss: config.bossName,
          assistant: config.assistantName,
          boss_window_open: await isWindowOpen(config.bossNumber),
          reminder_template_configured: Boolean(config.reminderTemplate),
          meta_connection: await checkMetaSetup(),
        };
      }),
  );

  server.registerTool(
    "schedule_reminder",
    {
      title: "Schedule a WhatsApp reminder",
      description: "Schedule a WhatsApp reminder to be sent at a specific local time. Returns the reminder with its id.",
      inputSchema: { to: recipient, message: z.string().describe("The reminder text"), send_at: localTime },
    },
    ({ to, message, send_at }) => run(() => createReminder({ to, message, sendAtLocal: send_at, via: "claude" })),
  );

  server.registerTool(
    "send_whatsapp_message",
    {
      title: "Send a WhatsApp message now",
      description: "Send a WhatsApp message immediately, without the reminder prefix.",
      inputSchema: { to: recipient, message: z.string() },
      annotations: { openWorldHint: true },
    },
    ({ to, message }) => run(() => sendNow({ to, message, via: "claude" })),
  );

  server.registerTool(
    "list_reminders",
    {
      title: "List reminders",
      description: "List reminders: 'upcoming' (still to send), 'recent' (sent, delivered, read, failed or cancelled) or 'all'.",
      inputSchema: {
        filter: z.enum(["upcoming", "recent", "all"]).default("upcoming"),
        limit: z.number().int().min(1).max(100).default(20),
      },
      annotations: { readOnlyHint: true },
    },
    ({ filter, limit }) => run(() => listReminders(filter, limit)),
  );

  server.registerTool(
    "update_reminder",
    {
      title: "Change a reminder",
      description: "Change the time and/or text of a pending reminder.",
      inputSchema: {
        id: z.string(),
        send_at: localTime.optional(),
        message: z.string().optional(),
      },
    },
    ({ id, send_at, message }) => run(() => updateReminder(id, { sendAtLocal: send_at, message })),
  );

  server.registerTool(
    "cancel_reminder",
    {
      title: "Cancel a reminder",
      description: "Cancel a pending reminder by id.",
      inputSchema: { id: z.string() },
      annotations: { destructiveHint: true },
    },
    ({ id }) => run(() => cancelReminder(id)),
  );

  return server;
}
