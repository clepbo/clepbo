// Understands the assistant's WhatsApp messages ("remind her at 4 to sign the contract")
// and turns them into reminder actions.
import { generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import { config } from "./config.js";
import { sql } from "./db.js";
import { cancelReminder, createReminder, listReminders, sendNow, updateReminder } from "./reminders.js";
import { formatLocal, toLocalString } from "./time.js";

const HISTORY_WINDOW = "6 hours";
const HISTORY_LIMIT = 12;

function safe<T>(run: () => Promise<T>) {
  return run().catch((error: unknown) => ({ error: error instanceof Error ? error.message : String(error) }));
}

export const agentTools = {
  schedule_reminder: tool({
    description: "Schedule a WhatsApp reminder to be sent at a specific local time.",
    inputSchema: z.object({
      to: z.string().describe(`"boss", "me", or an international phone number such as +2348012345678`),
      message: z.string().describe("The reminder text as the recipient should read it"),
      send_at: z.string().describe("Local time in the bot's timezone, formatted YYYY-MM-DD HH:mm"),
    }),
    execute: ({ to, message, send_at }) =>
      safe(() => createReminder({ to, message, sendAtLocal: send_at, via: "whatsapp" })),
  }),
  send_message_now: tool({
    description: "Send a WhatsApp message immediately.",
    inputSchema: z.object({
      to: z.string().describe(`"boss", "me", or an international phone number`),
      message: z.string(),
    }),
    execute: ({ to, message }) => safe(() => sendNow({ to, message, via: "whatsapp" })),
  }),
  list_reminders: tool({
    description: "List reminders. 'upcoming' are still to be sent; 'recent' are sent, failed or cancelled.",
    inputSchema: z.object({ filter: z.enum(["upcoming", "recent", "all"]).default("upcoming") }),
    execute: ({ filter }) => safe(() => listReminders(filter, 15)),
  }),
  cancel_reminder: tool({
    description: "Cancel a pending reminder by its id. List reminders first to find the id.",
    inputSchema: z.object({ id: z.string() }),
    execute: ({ id }) => safe(() => cancelReminder(id)),
  }),
  update_reminder: tool({
    description: "Change the time and/or text of a pending reminder.",
    inputSchema: z.object({
      id: z.string(),
      send_at: z.string().optional().describe("New local time, YYYY-MM-DD HH:mm"),
      message: z.string().optional(),
    }),
    execute: ({ id, send_at, message }) => safe(() => updateReminder(id, { sendAtLocal: send_at, message })),
  }),
};

function systemPrompt(): string {
  const now = new Date();
  return [
    `You are a WhatsApp reminder bot run by ${config.assistantName}, a personal assistant to ${config.bossName}.`,
    `Only ${config.assistantName} talks to you. You schedule and send WhatsApp reminders to ${config.bossName} ("boss") or to ${config.assistantName} ("me").`,
    `The current time is ${formatLocal(now, config.timezone)} (${toLocalString(now, config.timezone)}) in ${config.timezone}. All times are in that timezone unless the message says otherwise.`,
    `When a request is unambiguous, act on it straight away with the tools; do not ask for confirmation.`,
    `Resolve relative times ("in 2 hours", "tomorrow at 9", "Friday morning") yourself; "morning" without a time means 08:00.`,
    `If a request is genuinely ambiguous (no time at all, or unclear recipient), ask one short question instead.`,
    `Write the reminder text the way ${config.bossName} should read it: short, polite, in the second person, without "Reminder:" (the bot adds that).`,
    `"Her", "him" and "the boss" mean ${config.bossName}.`,
    `Reply in WhatsApp style: brief, plain text, *bold* allowed, no markdown headings or tables. Confirm what was scheduled with its day and time. Never show reminder ids unless asked; refer to reminders by their time and text.`,
  ].join("\n");
}

export async function handleAssistantMessage(text: string): Promise<string> {
  const db = sql();
  const history = (await db`SELECT role, content FROM chat_log
    WHERE created_at > now() - ${HISTORY_WINDOW}::interval
    ORDER BY id DESC LIMIT ${HISTORY_LIMIT}`) as { role: "user" | "assistant"; content: string }[];
  history.reverse();

  const result = await generateText({
    model: config.model,
    system: systemPrompt(),
    messages: [...history, { role: "user", content: text }],
    tools: agentTools,
    stopWhen: isStepCount(6),
  });

  const reply = result.text.trim() || "Done.";
  await db`INSERT INTO chat_log (role, content) VALUES ('user', ${text}), ('assistant', ${reply})`;
  await db`DELETE FROM chat_log WHERE created_at < now() - interval '7 days'`;
  return reply;
}
