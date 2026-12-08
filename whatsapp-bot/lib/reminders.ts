import { send } from "@vercel/queue";
import { config, normalizePhone } from "./config.js";
import { sql, type Reminder } from "./db.js";
import { formatLocal, parseLocal, toLocalString } from "./time.js";
import { sendWhatsApp, WhatsAppError } from "./whatsapp.js";

export const REMINDER_TOPIC = "reminders";

const DAY_S = 24 * 60 * 60;
/** Queue messages live at most 7 days; reminders further out are enqueued later by the sweep. */
const MAX_QUEUE_DELAY_S = 6 * DAY_S;

export interface Recipient {
  phone: string;
  label: string;
}

/** "boss", "me", a name from the config, or an international number. */
export function resolveRecipient(to: string): Recipient {
  const key = to.trim().toLowerCase();
  if (["boss", "her", "him", config.bossName.toLowerCase()].includes(key)) {
    return { phone: config.bossNumber, label: config.bossName };
  }
  if (["me", "myself", "assistant", config.assistantName.toLowerCase()].includes(key)) {
    return { phone: config.assistantNumber, label: config.assistantName };
  }
  const phone = normalizePhone(to);
  if (phone === config.bossNumber) return { phone, label: config.bossName };
  if (phone === config.assistantNumber) return { phone, label: config.assistantName };
  return { phone, label: phone };
}

export function describe(reminder: Reminder) {
  return {
    id: reminder.id,
    to: reminder.recipient_label,
    message: reminder.message,
    send_at: toLocalString(new Date(reminder.send_at), config.timezone),
    send_at_readable: formatLocal(new Date(reminder.send_at), config.timezone),
    status: reminder.status,
    ...(reminder.error ? { error: reminder.error } : {}),
  };
}

async function enqueue(reminder: Reminder): Promise<void> {
  const delaySeconds = Math.max(0, Math.ceil((new Date(reminder.send_at).getTime() - Date.now()) / 1000));
  if (delaySeconds > MAX_QUEUE_DELAY_S) return;
  try {
    await send(
      REMINDER_TOPIC,
      { id: reminder.id },
      {
        delaySeconds,
        retentionSeconds: Math.min(7 * DAY_S, delaySeconds + DAY_S),
        idempotencyKey: `${reminder.id}:${new Date(reminder.send_at).getTime()}`,
      },
    );
    await sql()`UPDATE reminders SET enqueued_at = now() WHERE id = ${reminder.id}`;
  } catch (error) {
    // The sweep picks up anything that was not enqueued, so creation still succeeds.
    console.error("Could not enqueue reminder", reminder.id, error);
  }
}

export async function createReminder(input: {
  to: string;
  message: string;
  sendAtLocal: string;
  via: string;
}) {
  const recipient = resolveRecipient(input.to);
  const message = input.message.trim();
  if (!message) throw new Error("The reminder message is empty");
  const sendAt = parseLocal(input.sendAtLocal, config.timezone);
  if (sendAt.getTime() < Date.now() - 2 * 60 * 1000) {
    throw new Error(
      `${formatLocal(sendAt, config.timezone)} is already in the past (it is now ${formatLocal(new Date(), config.timezone)} in ${config.timezone})`,
    );
  }
  const rows = (await sql()`
    INSERT INTO reminders (recipient, recipient_label, message, send_at, created_via)
    VALUES (${recipient.phone}, ${recipient.label}, ${message}, ${sendAt.toISOString()}, ${input.via})
    RETURNING *`) as Reminder[];
  const reminder = rows[0];
  if (sendAt.getTime() <= Date.now() + 30_000) {
    await dispatch(reminder.id);
  } else {
    await enqueue(reminder);
  }
  return describe((await getReminder(reminder.id))!);
}

/** Sends a message right away, keeping a record of it alongside reminders. */
export async function sendNow(input: { to: string; message: string; via: string }) {
  const recipient = resolveRecipient(input.to);
  const message = input.message.trim();
  if (!message) throw new Error("The message is empty");
  const rows = (await sql()`
    INSERT INTO reminders (recipient, recipient_label, message, send_at, created_via, status)
    VALUES (${recipient.phone}, ${recipient.label}, ${message}, now(), ${input.via}, 'sending')
    RETURNING *`) as Reminder[];
  return describe(await deliver(rows[0], false));
}

export async function getReminder(id: string): Promise<Reminder | undefined> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
  const rows = (await sql()`SELECT * FROM reminders WHERE id = ${id}`) as Reminder[];
  return rows[0];
}

export async function listReminders(filter: "upcoming" | "recent" | "all" = "upcoming", limit = 20) {
  const capped = Math.min(Math.max(limit, 1), 100);
  let rows: Reminder[];
  if (filter === "upcoming") {
    rows = (await sql()`SELECT * FROM reminders WHERE status IN ('pending','sending')
      ORDER BY send_at ASC LIMIT ${capped}`) as Reminder[];
  } else if (filter === "recent") {
    rows = (await sql()`SELECT * FROM reminders WHERE status NOT IN ('pending','sending')
      ORDER BY send_at DESC LIMIT ${capped}`) as Reminder[];
  } else {
    rows = (await sql()`SELECT * FROM reminders ORDER BY send_at DESC LIMIT ${capped}`) as Reminder[];
  }
  return rows.map(describe);
}

export async function cancelReminder(id: string) {
  const rows = (await sql()`UPDATE reminders SET status = 'cancelled'
    WHERE id = ${id} AND status = 'pending' RETURNING *`) as Reminder[];
  if (!rows.length) {
    const existing = await getReminder(id);
    if (!existing) throw new Error(`No reminder with id ${id}`);
    throw new Error(`That reminder is already ${existing.status}, so it cannot be cancelled`);
  }
  return describe(rows[0]);
}

export async function updateReminder(id: string, changes: { sendAtLocal?: string; message?: string }) {
  const existing = await getReminder(id);
  if (!existing) throw new Error(`No reminder with id ${id}`);
  if (existing.status !== "pending") throw new Error(`That reminder is already ${existing.status}`);
  const sendAt = changes.sendAtLocal ? parseLocal(changes.sendAtLocal, config.timezone) : new Date(existing.send_at);
  if (changes.sendAtLocal && sendAt.getTime() < Date.now() - 2 * 60 * 1000) {
    throw new Error(`${formatLocal(sendAt, config.timezone)} is already in the past`);
  }
  const message = changes.message?.trim() || existing.message;
  const rows = (await sql()`UPDATE reminders
    SET send_at = ${sendAt.toISOString()}, message = ${message}, enqueued_at = NULL
    WHERE id = ${id} AND status = 'pending' RETURNING *`) as Reminder[];
  if (!rows.length) throw new Error("That reminder changed while updating it; list reminders and try again");
  // A queue message for the old time may still arrive; dispatch ignores it because the time no longer matches.
  if (sendAt.getTime() <= Date.now() + 30_000) await dispatch(id);
  else await enqueue(rows[0]);
  return describe((await getReminder(id))!);
}

/**
 * Sends a reminder if it is still pending and due. Safe to call more than once:
 * only the call that moves it from pending to sending delivers it.
 */
export async function dispatch(id: string): Promise<void> {
  const claimed = (await sql()`UPDATE reminders SET status = 'sending'
    WHERE id = ${id} AND status = 'pending' AND send_at <= now() + interval '60 seconds'
    RETURNING *`) as Reminder[];
  if (!claimed.length) return;
  await deliver(claimed[0], true);
}

async function deliver(reminder: Reminder, isReminder: boolean): Promise<Reminder> {
  const body = isReminder ? `🔔 Reminder: ${reminder.message}` : reminder.message;
  try {
    const result = await sendWhatsApp(reminder.recipient, body, reminder.message);
    const rows = (await sql()`UPDATE reminders
      SET status = 'sent', sent_at = now(), wa_message_id = ${result.id}, error = NULL
      WHERE id = ${reminder.id} RETURNING *`) as Reminder[];
    return rows[0];
  } catch (error) {
    const permanent = !(error instanceof WhatsAppError) || error.permanent;
    const text = error instanceof Error ? error.message : String(error);
    if (!permanent && isReminder) {
      // Put it back so the queue retry (or the sweep) can try again.
      await sql()`UPDATE reminders SET status = 'pending', error = ${text} WHERE id = ${reminder.id}`;
      throw error;
    }
    const rows = (await sql()`UPDATE reminders SET status = 'failed', error = ${text}
      WHERE id = ${reminder.id} RETURNING *`) as Reminder[];
    if (isReminder) await alertAssistant(rows[0], text);
    if (!isReminder) throw error;
    return rows[0];
  }
}

/** Tells the assistant on WhatsApp that something went wrong with a reminder. */
export async function alertAssistant(reminder: Reminder, problem: string): Promise<void> {
  if (reminder.recipient === config.assistantNumber) return;
  try {
    await sendWhatsApp(
      config.assistantNumber,
      `⚠️ The reminder to ${reminder.recipient_label} was not delivered.\n\n"${reminder.message}"\n\n${problem}`,
    );
  } catch (error) {
    console.error("Could not alert the assistant", error);
  }
}

/**
 * Safety net run by the schedule: un-sticks interrupted sends, enqueues reminders
 * that have come within the queue's range, and sends anything overdue.
 */
export async function sweep() {
  const db = sql();
  await db`DELETE FROM inbound_seen WHERE at < now() - interval '7 days'`;
  await db`UPDATE reminders SET status = 'pending'
    WHERE status = 'sending' AND send_at < now() - interval '10 minutes' AND wa_message_id IS NULL`;

  const toEnqueue = (await db`SELECT * FROM reminders
    WHERE status = 'pending' AND enqueued_at IS NULL
      AND send_at > now() + interval '60 seconds'
      AND send_at <= now() + ${`${MAX_QUEUE_DELAY_S} seconds`}::interval
    ORDER BY send_at LIMIT 200`) as Reminder[];
  for (const reminder of toEnqueue) await enqueue(reminder);

  const overdue = (await db`SELECT id FROM reminders
    WHERE status = 'pending' AND send_at <= now() + interval '60 seconds'
    ORDER BY send_at LIMIT 50`) as { id: string }[];
  for (const { id } of overdue) {
    await dispatch(id).catch((error) => console.error("Sweep dispatch failed", id, error));
  }
  return { enqueued: toEnqueue.length, dispatched: overdue.length };
}
